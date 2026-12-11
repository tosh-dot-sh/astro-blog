import type { APIRoute } from 'astro';
import { SITE_URL, localizedPath, getDefaultDescription } from '../lib/seo-utils';
import { getSitePosts } from '../lib/site-posts';

export const prerender = true;

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 元記事（主に日本語）の版を1件ずつ配信する */
export const GET: APIRoute = () => {
  const items = getSitePosts().map(post => {
    const link = SITE_URL + localizedPath(`/blog/${post.slug}`, post.sourceLocale);
    return [
      '    <item>',
      `      <title>${escapeXml(post.title)}</title>`,
      `      <link>${escapeXml(link)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
      `      <description>${escapeXml(post.description)}</description>`,
      ...(post.pubDate ? [`      <pubDate>${new Date(post.pubDate).toUTCString()}</pubDate>`] : []),
      '    </item>',
    ].join('\n');
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>tosh.sh</title>
    <link>${SITE_URL}/</link>
    <description>${escapeXml(getDefaultDescription('ja'))}</description>
    <language>ja</language>
${items.join('\n')}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
