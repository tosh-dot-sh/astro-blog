/**
 * 記事のシリーズ定義。記事の front matter に `series: <id>`（必要なら `seriesOrder: 1`）を書くと、
 * シリーズの目次ページ（/series/<id>、/ja/series/<id>）と、記事内のシリーズ案内に載る。
 */
export interface SeriesDef {
  id: string;
  title: { ja: string; en: string };
  description: { ja: string; en: string };
}

export const SERIES: SeriesDef[] = [
  {
    id: 'same-word-different-meaning',
    title: {
      ja: '同じ言葉、別の意味',
      en: 'Same Word, Different Meaning',
    },
    description: {
      ja: '「整合性」「可用性」のように、同じ言葉なのに文脈によって指すものが違う技術用語を、前提の違いから整理するシリーズです。',
      en: 'A series that untangles technical terms such as "consistency" and "availability" that mean different things in different contexts, starting from their assumptions.',
    },
  },
];

export function getSeries(id: string | undefined): SeriesDef | undefined {
  return id ? SERIES.find((s) => s.id === id) : undefined;
}
