/**
 * API ルート（/api/chat, /api/send-email）の共通の守り。
 *
 * - IP ごとの回数制限：Workers AI やメール送信を大量に呼ばれて料金や送信枠を使い切られないようにする。
 * - 所有者への通知：AI の呼び出しが失敗したとき、気づけるようにメールで知らせる（同じ内容は1時間に1回まで）。
 *
 * カウントには Cloudflare の Cache API（caches.default）を使う。データセンターごとの概算で、
 * 厳密な上限ではないが、外部の保存先やバインディングを追加せずに乱用を抑えられる。
 * Cache API が使えない環境（ローカル開発など）では制限をかけない。
 */

type CacheLike = {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
};

function getCache(): CacheLike | null {
  const c = (globalThis as unknown as { caches?: { default?: CacheLike } }).caches;
  return c?.default ?? null;
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

/**
 * 回数制限。windowSec 秒あたり limit 回を超えたら false を返す。
 * scope は用途ごとの名前（例: "chat-minute"）。
 */
export async function withinRateLimit(
  scope: string,
  id: string,
  limit: number,
  windowSec: number,
): Promise<boolean> {
  const cache = getCache();
  if (!cache) return true;

  const windowIndex = Math.floor(Date.now() / 1000 / windowSec);
  const key = new Request(
    `https://rate-limit.internal/${encodeURIComponent(scope)}/${encodeURIComponent(id)}/${windowIndex}`,
  );

  try {
    const hit = await cache.match(key);
    const count = hit ? Number(await hit.text()) || 0 : 0;
    if (count >= limit) return false;
    await cache.put(
      key,
      new Response(String(count + 1), {
        headers: { 'Cache-Control': `max-age=${windowSec}` },
      }),
    );
    return true;
  } catch {
    // カウントに失敗しても本来の処理は止めない
    return true;
  }
}

export function tooManyRequests(message: string, retryAfterSec: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status: 429,
    headers: { 'Content-Type': 'application/json', 'Retry-After': String(retryAfterSec) },
  });
}

/** メール本文に埋め込む文字列の無害化 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type OwnerEnv = { RESEND_API_KEY?: string; CONTACT_EMAIL?: string };

/**
 * サイトの所有者にメールで知らせる。同じ dedupeKey の通知は1時間に1回まで。
 * 利用者の入力（チャットの内容など）は本文に含めないこと。
 */
export async function notifyOwner(
  env: OwnerEnv | undefined,
  dedupeKey: string,
  subject: string,
  text: string,
): Promise<void> {
  const apiKey = env?.RESEND_API_KEY;
  if (!apiKey) return;
  if (!(await withinRateLimit('owner-alert', dedupeKey, 1, 3600))) return;

  const to = env?.CONTACT_EMAIL || 'contact@tosh-dot-sh.dev';
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'tosh.sh Monitor <monitor@notification.tosh-dot-sh.dev>',
        to: [to],
        subject,
        text,
      }),
    });
  } catch (e) {
    console.error('notifyOwner failed:', e);
  }
}
