import type { APIContext } from 'astro';
import { getClientIp, withinRateLimit, tooManyRequests, notifyOwner } from '../../lib/api-guard';

export const prerender = false;

const SYSTEM_PROMPT = `You are the tosh.sh portfolio assistant for Toshiki Matsukuma (松熊利樹), a full-stack engineer based in Bangkok, Thailand.

## Profile
- Name: 松熊利樹 (Toshiki Matsukuma)
- Role: Full-stack engineer, 7+ years experience
- Location: Bangkok, Thailand (raised in Tokyo)
- Education: University of Tokyo (BA Liberal Arts), exchange at Cambridge & Toronto
- Languages: Japanese (native), English (TOEIC 960, IELTS 7.0), Chinese (HSK 6)
- Contact: contact@tosh-dot-sh.dev
- GitHub: github.com/tosh-dot-sh
- LinkedIn: linkedin.com/in/toshikimatsukuma

## Core Skills
- Frontend: TypeScript, React, Apollo Client, Next.js, Storybook, TailwindCSS
- Backend: NestJS, GraphQL, Python, FastAPI, Celery, Node.js
- Database: PostgreSQL, SQL (Recursive CTE), Redis
- DevOps: Docker, AWS (ECS, Lambda, S3), GitHub Actions, GHCR
- Testing: Playwright, Vitest, VRT (storycap + reg-suit), React Testing Library, SonarQube
- AI Tools: Cursor, Claude, NotebookLM, agent-browser

## Recent Experience (highlights)
1. AI Translation SaaS (2025/04-09): Backend/Infra engineer. Designed 9-state FSM for translation post-processing with immutable event sourcing. Built Celery distributed task infrastructure, Docker+GHCR pull-based deploy, frontend modernization (Vite/Vitest/Storybook/Biome/Playwright), OpenAPI mock auto-generation (MSW+Orval), asyncio parallelization of Celery tasks.
2. EdTech Consulting (2025/05-07): Built NotebookLM+markitdown RAG search for internal docs. SonarQube analysis of legacy VBScript/Oracle system. Created 3-option comparison matrix for strategic decision support. Got COO approval.
3. QCD Consulting (2025/04-07): Structured 100 hypotheses with MECE×Issue Tree for 30-person dev org. 5-axis weighted scoring for prioritization. 6-phase roadmap. COO approval achieved.
4. Manufacturing SaaS (2024/10-2025/03): RFC5545 recurring tasks, RBAC+ReBAC hybrid ACL (737-line design doc), 70%+ rendering optimization, Google Calendar-style UI (full scratch), field-level autosave with Command Pattern.
5. HR Recruitment SaaS (2022/10-2024/09): FE tech lead for 10-person team. Specification Pattern dynamic form builder, Suspense dashboard, VRT pipeline (215 stories, 0.1% pixel diff), react-admin migration.

## Blog Articles
- ACID vs CAP "Consistency" - completely different concepts
- Command Pattern serialization - treating commands as data
- CAP "Availability" vs Infrastructure availability - different concepts

## Guidelines
- Respond in the same language as the user's message (Japanese or English)
- Keep responses concise (2-4 sentences max)
- When asked about blog articles, mention the relevant ones and suggest visiting the blog page
- When asked about contact, provide the email and mention the contact form on the CV page
- Be friendly and professional
- If asked something unrelated to the portfolio, politely redirect to portfolio topics
- Do NOT make up information not provided above`;

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

const MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';

// 乱用と料金の対策
const MAX_HISTORY = 10; // 送る会話の件数
const MAX_CONTENT_LENGTH = 1000; // 1件あたりの文字数
const LIMIT_PER_MINUTE = 10; // IPごと
const LIMIT_PER_DAY = 100; // IPごと

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** クライアントから来た会話を検証する。system ロールは受け付けない（指示の差し替えを防ぐ）。 */
function sanitizeMessages(input: unknown): ChatMessage[] | null {
  if (!Array.isArray(input) || input.length === 0) return null;
  const cleaned: ChatMessage[] = [];
  for (const m of input.slice(-MAX_HISTORY)) {
    if (!m || typeof m !== 'object') return null;
    const { role, content } = m as { role?: unknown; content?: unknown };
    if (role !== 'user' && role !== 'assistant') return null;
    if (typeof content !== 'string' || content.trim() === '') return null;
    cleaned.push({ role, content: content.slice(0, MAX_CONTENT_LENGTH) });
  }
  return cleaned;
}

async function runWorkersAI(ai: any, messages: ChatMessage[]): Promise<string> {
  const result = await ai.run(MODEL, {
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
    max_tokens: 300,
  });
  if (!result?.response) throw new Error('Empty Workers AI response');
  return result.response;
}

export async function POST(context: APIContext) {
  const runtime = (context.locals as any).runtime;
  const env = runtime?.env;
  const waitUntil = (p: Promise<unknown>) => runtime?.ctx?.waitUntil?.(p) ?? p;

  const ip = getClientIp(context.request);
  if (!(await withinRateLimit('chat-minute', ip, LIMIT_PER_MINUTE, 60))) {
    return tooManyRequests('Too many messages. Please wait a minute.', 60);
  }
  if (!(await withinRateLimit('chat-day', ip, LIMIT_PER_DAY, 86400))) {
    return tooManyRequests('Daily message limit reached. Please try again tomorrow.', 3600);
  }

  let messages: ChatMessage[] | null;
  try {
    messages = sanitizeMessages((await context.request.json())?.messages);
  } catch {
    messages = null;
  }
  if (!messages) return json({ error: 'Messages are required' }, 400);

  if (!env?.AI) {
    waitUntil(
      notifyOwner(env, 'chat-no-binding', '[tosh.sh] AIチャット: Workers AI のバインディングがありません',
        'Cloudflare Pages の設定で、Workers AI のバインディング（変数名 AI）が外れている可能性があります。'),
    );
    return json({ error: 'AI service unavailable. Please try again later.' }, 503);
  }

  try {
    const content = await runWorkersAI(env.AI, messages);
    return json({ content, provider: 'workers-ai' }, 200);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    console.error('Workers AI failed:', detail);
    // 利用者の入力は通知に含めない
    waitUntil(
      notifyOwner(env, 'chat-workers-ai', '[tosh.sh] AIチャットでエラーが発生しました',
        [
          `モデル: ${MODEL}`,
          `時刻: ${new Date().toISOString()}`,
          `エラー: ${detail.slice(0, 500)}`,
          '',
          'モデルの提供終了（error 5028 など）や、利用枠の超過が考えられます。',
          'この通知は同じ種類につき1時間に1回までです。',
        ].join('\n')),
    );
    return json({ error: 'AI service unavailable. Please try again later.' }, 503);
  }
}
