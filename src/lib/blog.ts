/**
 * Filter out draft posts in production.
 * Draft posts (frontmatter.draft === true) are only visible in development.
 */
export function filterDrafts<T extends { frontmatter?: Record<string, unknown> }>(posts: T[]): T[] {
  if (import.meta.env.DEV) return posts;
  return posts.filter(p => !p.frontmatter?.draft);
}

// 下書き（draft: true）の元記事 slug の一覧。
// メタデータ JSON や翻訳ファイルから生成されるページでも、元記事が下書きなら公開しないために使う。
const sourceModules = import.meta.glob<{ frontmatter?: Record<string, unknown> }>(
  '../content/blog/*.md',
  { eager: true },
);
const draftSlugs = new Set(
  Object.entries(sourceModules)
    .filter(([, mod]) => mod.frontmatter?.draft)
    .map(([file, mod]) => (mod.frontmatter?.slug as string) || file.split('/').pop()!.replace(/\.md$/, '')),
);

/** 翻訳ファイル名（slug.en.md）やコレクションの id からも元記事の slug を取り出す */
function baseSlug(slugOrPath: string): string {
  return slugOrPath.split('/').pop()!.replace(/\.md$/, '').replace(/\.[a-z]{2}(-[A-Za-z]+)?$/, '');
}

/** 元記事が下書きでなければ true（開発環境では常に true） */
export function isPublishedSlug(slugOrPath: string): boolean {
  if (import.meta.env.DEV) return true;
  return !draftSlugs.has(baseSlug(slugOrPath));
}

/** getCollection('blog', isPublishedEntry) 用 */
export function isPublishedEntry(entry: { slug?: string; id?: string; data?: { draft?: boolean } }): boolean {
  if (import.meta.env.DEV) return true;
  if (entry.data?.draft) return false;
  return isPublishedSlug(entry.id ?? entry.slug ?? '');
}
