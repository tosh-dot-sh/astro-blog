/**
 * SEO最適化ユーティリティ
 */
import { supportedLocales, defaultLocale } from '../i18n/utils';

export const SITE_URL = (import.meta.env.PUBLIC_SITE_URL || 'https://blog.tosh-dot-sh.dev').replace(/\/$/, '');
const SITE_NAME = 'tosh.sh';
const AUTHOR_NAME = 'Toshiki Matsukuma';

/** ロケールごとのサイト説明（ページ固有の説明が無いときに使う） */
const DEFAULT_DESCRIPTIONS: Record<string, string> = {
	en: 'Tech blog by Toshiki Matsukuma, a full-stack engineer: software design, distributed systems, TypeScript, React and more.',
	ja: 'フルスタックエンジニア松熊利樹の技術ブログ。ソフトウェア設計、分散システム、TypeScript、Reactなどについて書いています。',
};

/** og:locale 用の地域付きロケール */
const OG_LOCALES: Record<string, string> = {
	en: 'en_US',
	ja: 'ja_JP',
	zh: 'zh_CN',
	th: 'th_TH',
	de: 'de_DE',
	fr: 'fr_FR',
	es: 'es_ES',
};

export function getOgLocale(locale: string): string {
	return OG_LOCALES[locale] ?? 'en_US';
}

export function getDefaultDescription(locale: string): string {
	return DEFAULT_DESCRIPTIONS[locale] ?? DEFAULT_DESCRIPTIONS.en;
}

/**
 * メタディスクリプションを生成
 * 説明が空のときは「タイトル - 」ではなく、ロケールの既定の説明を使う
 */
export function generateMetaDescription(
	title: string,
	description: string,
	locale: string = defaultLocale,
	maxLength: number = 160
): string {
	const text = description?.trim() ? description.trim() : getDefaultDescription(locale);
	if (text.length <= maxLength) return text;
	return `${text.substring(0, maxLength - 1)}…`;
}

/** パスの末尾スラッシュをサイトの実URLに合わせる（拡張子付きのファイルは除く） */
function withTrailingSlash(pathname: string): string {
	if (pathname === '' ) return '/';
	if (pathname.endsWith('/')) return pathname;
	if (/\.[a-z0-9]+$/i.test(pathname)) return pathname;
	return `${pathname}/`;
}

/** ロケール付きのパスを組み立てる（既定ロケールは接頭辞なし） */
export function localizedPath(pathWithoutLocale: string, locale: string): string {
	const base = withTrailingSlash(pathWithoutLocale.startsWith('/') ? pathWithoutLocale : `/${pathWithoutLocale}`);
	return locale === defaultLocale ? base : `/${locale}${base === '/' ? '/' : base}`;
}

/**
 * hreflangタグを生成（多言語対応）
 * pathWithoutLocale: ロケール接頭辞を除いたパス（例: /blog/foo）
 * locales: そのページが実在するロケール
 */
export function generateHreflangTags(
	pathWithoutLocale: string,
	locales: readonly string[] = supportedLocales
): Array<{ rel: string; hreflang: string; href: string }> {
	if (locales.length < 2) return [];
	const tags = locales.map(locale => ({
		rel: 'alternate',
		hreflang: locale,
		href: `${SITE_URL}${localizedPath(pathWithoutLocale, locale)}`,
	}));
	const fallback = locales.includes(defaultLocale) ? defaultLocale : locales[0];
	tags.push({
		rel: 'alternate',
		hreflang: 'x-default',
		href: `${SITE_URL}${localizedPath(pathWithoutLocale, fallback)}`,
	});
	return tags;
}

/**
 * 正規URL（canonical URL）を生成
 * サイトは /blog/ のように末尾スラッシュ付きで配信されるため、それに合わせる
 */
export function generateCanonicalUrl(pathname: string): string {
	return `${SITE_URL}${withTrailingSlash(pathname)}`;
}

/**
 * サイト名を取得
 */
export function getSiteName(): string {
	return SITE_NAME;
}

/** サイト全体の構造化データ（WebSite + Person） */
export function generateWebsiteStructuredData(locale: string): object {
	return {
		'@context': 'https://schema.org',
		'@type': 'WebSite',
		name: SITE_NAME,
		url: `${SITE_URL}/`,
		inLanguage: locale,
		description: getDefaultDescription(locale),
		author: {
			'@type': 'Person',
			name: AUTHOR_NAME,
			url: `${SITE_URL}/about/`,
			sameAs: ['https://github.com/tosh-dot-sh'],
		},
	};
}

/**
 * 記事の構造化データ（JSON-LD）を生成
 */
export function generateStructuredData(
	title: string,
	description: string,
	author: string,
	pubDate: string,
	updatedDate?: string,
	url?: string,
	locale?: string
): object {
	return {
		'@context': 'https://schema.org',
		'@type': 'BlogPosting',
		headline: title,
		description,
		...(url ? { url, mainEntityOfPage: { '@type': 'WebPage', '@id': url } } : {}),
		...(locale ? { inLanguage: locale } : {}),
		author: {
			'@type': 'Person',
			name: author === SITE_NAME ? AUTHOR_NAME : author,
			url: `${SITE_URL}/about/`,
		},
		datePublished: pubDate,
		dateModified: updatedDate || pubDate,
		publisher: {
			'@type': 'Person',
			name: AUTHOR_NAME,
			url: `${SITE_URL}/`,
		},
	};
}
