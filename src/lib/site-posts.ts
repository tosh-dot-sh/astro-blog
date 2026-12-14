/**
 * サイトマップ・RSS・hreflang 用に、公開中の記事とその言語版を一覧する
 */
import { defaultLocale } from '../i18n/utils';

type MdModule = { frontmatter?: Record<string, any>; file?: string };

const sourceModules = import.meta.glob<MdModule>('../content/blog/*.md', { eager: true });
const translationModules = import.meta.glob<MdModule>('../content/blog/translations/*.md', { eager: true });
const metadataModules = import.meta.glob<{ default: { sourceLocale?: string } }>('../data/blog-metadata/*.json', { eager: true });

export interface SitePost {
  slug: string;
  title: string;
  description: string;
  pubDate: string;
  updatedDate: string;
  /** 実際にページがある言語（元記事 + 翻訳） */
  locales: string[];
  /** 言語ごとのタイトルと説明 */
  localized: Record<string, { title: string; description: string }>;
  sourceLocale: string;
  /** 所属するシリーズの ID（src/data/series.ts）。front matter の series */
  series?: string;
  /** シリーズ内の並び順。front matter の seriesOrder（無ければ公開日順） */
  seriesOrder?: number;
}

function fileName(p: string): string {
  return p.split('/').pop() ?? '';
}

function toIsoDate(value: unknown): string {
  if (!value) return '';
  const d = new Date(value as string);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

export function getSitePosts(): SitePost[] {
  const posts: SitePost[] = [];
  for (const [path, mod] of Object.entries(sourceModules)) {
    const fm = mod.frontmatter ?? {};
    if (fm.draft) continue;
    const slug: string = fm.slug ?? fileName(path).replace(/\.md$/, '');
    const meta = Object.entries(metadataModules).find(([p]) => fileName(p) === `${slug}.json`)?.[1]?.default;
    const sourceLocale = meta?.sourceLocale ?? 'ja';
    const localized: SitePost['localized'] = {
      [sourceLocale]: { title: fm.title ?? slug, description: fm.description ?? '' },
    };
    const translated: string[] = [];
    for (const [tPath, tMod] of Object.entries(translationModules)) {
      const name = fileName(tPath);
      if (!name.startsWith(`${slug}.`)) continue;
      const locale = name.slice(slug.length + 1).replace(/\.md$/, '');
      if (tMod.frontmatter?.draft) continue;
      translated.push(locale);
      localized[locale] = {
        title: tMod.frontmatter?.title ?? fm.title ?? slug,
        description: tMod.frontmatter?.description ?? fm.description ?? '',
      };
    }
    const locales = Array.from(new Set([sourceLocale, ...translated]));
    const pubDate = toIsoDate(fm.pubDate ?? fm.date);
    posts.push({
      slug,
      title: fm.title ?? slug,
      description: fm.description ?? '',
      pubDate,
      updatedDate: toIsoDate(fm.updatedDate) || pubDate,
      locales,
      localized,
      sourceLocale,
      series: typeof fm.series === 'string' ? fm.series : undefined,
      seriesOrder: typeof fm.seriesOrder === 'number' ? fm.seriesOrder : undefined,
    });
  }
  return posts.sort((a, b) => b.pubDate.localeCompare(a.pubDate));
}

/** 記事が実在する言語（hreflang 用）。既定ロケール（en）の版があれば先頭に */
export function getPostLocales(slug: string): string[] {
  const post = getSitePosts().find(p => p.slug === slug);
  if (!post) return [defaultLocale];
  return [...post.locales].sort((a, b) => (a === defaultLocale ? -1 : b === defaultLocale ? 1 : 0));
}
