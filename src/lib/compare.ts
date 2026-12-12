/**
 * 表示順のための文字列比較。
 *
 * `a.localeCompare(b)` は実行環境の言語設定（サーバーは英語、閲覧者のブラウザは日本語など）で
 * 並び順が変わるため、サーバーで描画した HTML とブラウザでの描画が食い違い、
 * React の hydration エラー（#418 / #423 / #425）の原因になる。
 * ここでは環境に依存しない固定ロケールで比較する。
 */
const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

export function compareText(a: string, b: string): number {
  const byCollator = collator.compare(a, b);
  if (byCollator !== 0) return byCollator;
  // 照合順序で同順位のときも順序を一意にする
  return a < b ? -1 : a > b ? 1 : 0;
}
