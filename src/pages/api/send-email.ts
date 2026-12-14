import type { APIContext } from 'astro';
import { Resend } from 'resend';
import { escapeHtml, getClientIp, tooManyRequests, withinRateLimit } from '../../lib/api-guard';

export const prerender = false;

// 乱用と送信枠の対策
const LIMITS = { name: 100, email: 254, subject: 200, message: 5000 } as const;
const LIMIT_PER_10_MIN = 3; // IPごと
const LIMIT_PER_DAY = 10; // IPごと

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export async function POST(context: APIContext) {
  try {
    const ip = getClientIp(context.request);
    if (!(await withinRateLimit('contact-10min', ip, LIMIT_PER_10_MIN, 600))) {
      return tooManyRequests('送信回数が多すぎます。10分ほどしてから再度お試しください。', 600);
    }
    if (!(await withinRateLimit('contact-day', ip, LIMIT_PER_DAY, 86400))) {
      return tooManyRequests('本日の送信回数の上限に達しました。明日以降に再度お試しください。', 3600);
    }

    const body = await context.request.json();
    const name = asText(body?.name);
    const email = asText(body?.email);
    const subject = asText(body?.subject);
    const message = asText(body?.message);

    // 隠し項目が埋まっていたら自動投稿とみなし、送信せずに成功を返す（ボットに気づかせない）
    if (asText(body?.website)) {
      return json({ success: true, message: 'メールを送信しました。ありがとうございます！' }, 200);
    }

    // バリデーション
    if (!name || !email || !message) {
      return json({ success: false, error: '名前、メールアドレス、メッセージは必須です。' }, 400);
    }
    if (
      name.length > LIMITS.name ||
      email.length > LIMITS.email ||
      subject.length > LIMITS.subject ||
      message.length > LIMITS.message
    ) {
      return json({ success: false, error: '入力が長すぎます。内容を短くしてお試しください。' }, 400);
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return json({ success: false, error: '有効なメールアドレスを入力してください。' }, 400);
    }

    // Get env vars from Cloudflare runtime
    const runtime = (context.locals as any).runtime;
    const resendApiKey = runtime?.env?.RESEND_API_KEY || import.meta.env.RESEND_API_KEY;
    const toEmail = runtime?.env?.CONTACT_EMAIL || import.meta.env.CONTACT_EMAIL || 'contact@tosh-dot-sh.dev';

    if (!resendApiKey) {
      console.error('RESEND_API_KEY not configured');
      return json({ success: false, error: 'Email service not configured.' }, 500);
    }

    const resend = new Resend(resendApiKey);
    // メール本文に埋め込む値は無害化する（HTMLとして解釈させない）
    const h = { name: escapeHtml(name), email: escapeHtml(email), subject: escapeHtml(subject), message: escapeHtml(message) };
    // 件名に改行が入るとヘッダーが崩れるので取り除く
    const mailSubject = (subject || `お問い合わせ: ${name}様より`).replace(/[\r\n]+/g, ' ');

    const { error } = await resend.emails.send({
      from: 'tosh.sh Contact <contact@notification.tosh-dot-sh.dev>',
      to: [toEmail],
      replyTo: email,
      subject: mailSubject,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333; border-bottom: 2px solid #4F46E5; padding-bottom: 10px;">
            新しいお問い合わせ
          </h2>
          <div style="background-color: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>名前:</strong> ${h.name}</p>
            <p><strong>メールアドレス:</strong> ${h.email}</p>
            ${subject ? `<p><strong>件名:</strong> ${h.subject}</p>` : ''}
          </div>
          <div style="margin: 20px 0;">
            <h3 style="color: #333;">メッセージ:</h3>
            <p style="white-space: pre-wrap; line-height: 1.6;">${h.message}</p>
          </div>
          <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e5e7eb; color: #6b7280; font-size: 12px;">
            <p>このメールはポートフォリオサイトのお問い合わせフォームから送信されました。</p>
          </div>
        </div>
      `,
      text: `
新しいお問い合わせ

名前: ${name}
メールアドレス: ${email}
${subject ? `件名: ${subject}` : ''}

メッセージ:
${message}
      `,
    });

    if (error) {
      console.error('Resend error:', error);
      return json({ success: false, error: 'メールの送信に失敗しました。しばらくしてから再度お試しください。' }, 500);
    }

    return json({ success: true, message: 'メールを送信しました。ありがとうございます！' }, 200);
  } catch (error) {
    console.error('Email sending error:', error);
    return json({ success: false, error: 'サーバーエラーが発生しました。' }, 500);
  }
}
