import { getSitePosts, type SitePost } from './site-posts';
import { getSeries } from '../data/series';

/** シリーズに属する公開中の記事を、seriesOrder → 公開日の順で返す */
export function getSeriesPosts(seriesId: string): SitePost[] {
  return getSitePosts()
    .filter((p) => p.series === seriesId)
    .sort((a, b) => {
      const ao = a.seriesOrder ?? Number.MAX_SAFE_INTEGER;
      const bo = b.seriesOrder ?? Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;
      return a.pubDate.localeCompare(b.pubDate);
    });
}

export function getPostSeries(slug: string) {
  const post = getSitePosts().find((p) => p.slug === slug);
  const series = getSeries(post?.series);
  if (!series) return undefined;
  return { series, posts: getSeriesPosts(series.id) };
}
