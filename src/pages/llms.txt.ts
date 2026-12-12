import type { APIRoute } from 'astro';
import { SITE_URL, localizedPath } from '../lib/seo-utils';
import { getSitePosts } from '../lib/site-posts';

export const prerender = true;

/** AI アシスタント向けのサイト案内（https://llmstxt.org/ の形式） */
export const GET: APIRoute = () => {
  const posts = getSitePosts();
  const lines = [
    '# tosh.sh',
    '',
    '> Tech blog by Toshiki Matsukuma, a full-stack engineer based in Bangkok. Articles cover software design, distributed systems, TypeScript and React. Most articles are written in Japanese with an English translation.',
    '',
    '## Articles',
    '',
    ...posts.flatMap(post =>
      post.locales.map(locale =>
        `- [${post.localized[locale].title}](${SITE_URL}${localizedPath(`/blog/${post.slug}`, locale)}) (${locale}): ${post.localized[locale].description}`
      )
    ),
    '',
    '## About',
    '',
    `- [About](${SITE_URL}/about/): Background and skills`,
    `- [CV](${SITE_URL}/cv/): Work history`,
    `- [Portfolio](${SITE_URL}/portfolio/): Projects`,
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
