import type { APIRoute } from 'astro';
import { supportedLocales, defaultLocale } from '../i18n/utils';
import { SITE_URL, localizedPath } from '../lib/seo-utils';
import { getSitePosts } from '../lib/site-posts';
import { SERIES } from '../data/series';
import { getSeriesPosts } from '../lib/series';

export const prerender = true;

/** 全ロケールで用意されている固定ページ */
const STATIC_PAGES = ['/', '/blog', '/about', '/cv', '/portfolio', '/skills', '/graph', '/privacy'];

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function urlEntry(path: string, locales: readonly string[], lastmod?: string): string {
  const alternates = locales.length > 1
    ? [
        ...locales.map(l => `    <xhtml:link rel="alternate" hreflang="${l}" href="${escapeXml(SITE_URL + localizedPath(path, l))}"/>`),
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(SITE_URL + localizedPath(path, locales.includes(defaultLocale) ? defaultLocale : locales[0]))}"/>`,
      ]
    : [];
  return locales
    .map(locale => [
      '  <url>',
      `    <loc>${escapeXml(SITE_URL + localizedPath(path, locale))}</loc>`,
      ...(lastmod ? [`    <lastmod>${lastmod.slice(0, 10)}</lastmod>`] : []),
      ...alternates,
      '  </url>',
    ].join('\n'))
    .join('\n');
}

export const GET: APIRoute = () => {
  const entries = [
    ...STATIC_PAGES.map(path => urlEntry(path, supportedLocales)),
    ...getSitePosts().map(post => urlEntry(`/blog/${post.slug}`, post.locales, post.updatedDate)),
    // シリーズの目次ページ（記事がある言語だけ）
    ...SERIES.map(series => {
      const posts = getSeriesPosts(series.id);
      const locales = supportedLocales.filter(l => posts.some(p => p.locales.includes(l)));
      return locales.length ? urlEntry(`/series/${series.id}/`, locales) : '';
    }).filter(Boolean),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
