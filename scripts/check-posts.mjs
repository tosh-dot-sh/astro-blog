#!/usr/bin/env node
/**
 * 公開前の記事チェック（npm run check:posts / ビルド前に自動実行 / GitHub Actions）。
 *
 * エラー（ビルドを止める）：
 *   - front matter の必須項目が無い（title, description, pubDate または date, author, category）
 *   - 伏せるべき語（業務委託の取引先名・人名など）が本文や front matter に含まれている
 *     伏せ語のリストはリポジトリに入れない。次のどちらかで渡す：
 *       ・環境変数 BLOG_DENYLIST（カンマ区切り）… 下書き作成時に、Claude のプロジェクトのドキュメント
 *         claude/blog-denylist.md（週次タスクが自動で更新）から渡す。GitHub Actions の Secret でもよい
 *       ・リポジトリ直下の .blog-denylist（1行1語、# で始まる行は無視、.gitignore 済み）
 * 警告（ビルドは止めない）：
 *   - 書き方のルール（.claude/commands/tech-blog-editor.md）で禁止している表現
 *   - 「〇〇さん」のような人名らしき表記（業務委託の記事で消し忘れがないか確認する）
 *
 * 下書き（draft: true）の記事は、伏せ語だけ検査する（下書きもリポジトリでは公開されるため）。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIRS = ['src/content/blog', 'src/content/blog/translations'];

const REQUIRED = ['title', 'description', 'author', 'category'];

// 書き方のルールで禁止している表現（警告）
const DISCOURAGED = [
  { pattern: /土俵/, hint: '「前提となる環境」「議論の対象」など具体的な言葉に' },
  { pattern: /世界観/, hint: '具体的な言葉に' },
  { pattern: /の魔法/, hint: '装飾的な比喩は使わない' },
  { pattern: /の深淵/, hint: '装飾的な比喩は使わない' },
  { pattern: /ご存知でしょうか/, hint: '問いかけで始めない' },
  { pattern: /解像度が上がり/, hint: '教える感じの締めにしない。事実の提示で終える' },
  { pattern: /を意識するだけで/, hint: '教える感じの締めにしない' },
  { pattern: /いかがでしたか/, hint: '定型の締めは使わない' },
  { pattern: /と言えるでしょう/, hint: '言い切る' },
];

function loadDenylist() {
  const words = new Set();
  for (const w of (process.env.BLOG_DENYLIST ?? '').split(',')) {
    if (w.trim()) words.add(w.trim());
  }
  const file = path.join(ROOT, '.blog-denylist');
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const w = line.trim();
      if (w && !w.startsWith('#')) words.add(w);
    }
  }
  return [...words];
}

function parseFrontMatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return { fm: null, body: text };
  const fm = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (kv) fm[kv[1]] = kv[2].replace(/^['"]|['"]$/g, '').trim();
  }
  return { fm, body: text.slice(m[0].length) };
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

const denylist = loadDenylist();
const errors = [];
const warnings = [];

for (const dir of DIRS) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) continue;
  for (const name of fs.readdirSync(abs)) {
    if (!name.endsWith('.md')) continue;
    const rel = path.join(dir, name);
    const text = fs.readFileSync(path.join(abs, name), 'utf8');
    const { fm, body } = parseFrontMatter(text);
    const isDraft = fm?.draft === 'true';

    // 伏せ語（下書きも含めて検査）
    for (const word of denylist) {
      let idx = text.indexOf(word);
      while (idx !== -1) {
        errors.push(`${rel}:${lineOf(text, idx)} 伏せるべき語が含まれています（${'*'.repeat(Math.min(word.length, 6))}）`);
        idx = text.indexOf(word, idx + word.length);
      }
    }
    if (isDraft) continue;

    // front matter
    if (!fm) {
      errors.push(`${rel}: front matter がありません`);
      continue;
    }
    for (const key of REQUIRED) {
      if (!fm[key]) errors.push(`${rel}: front matter に ${key} がありません`);
    }
    if (!fm.pubDate && !fm.date) errors.push(`${rel}: front matter に pubDate（または date）がありません`);

    // 書き方（日本語の元記事だけ）
    if (!/\.[a-z]{2}\.md$/.test(name)) {
      for (const { pattern, hint } of DISCOURAGED) {
        const m = body.match(pattern);
        if (m) warnings.push(`${rel}:${lineOf(text, text.indexOf(m[0]))} 「${m[0]}」… ${hint}`);
      }
      const san = body.match(/[一-龯ぁ-んァ-ヶ]{1,4}さん/g);
      if (san) warnings.push(`${rel}: 人名らしき表記があります（${[...new Set(san)].slice(0, 5).join('、')}）。業務委託の記事なら伏せてください`);
    }
  }
}

for (const w of warnings) console.warn(`⚠ ${w}`);
for (const e of errors) console.error(`✖ ${e}`);
console.log(
  `check-posts: エラー ${errors.length} 件、警告 ${warnings.length} 件（伏せ語 ${denylist.length} 語で検査）`,
);
if (errors.length > 0) process.exit(1);
