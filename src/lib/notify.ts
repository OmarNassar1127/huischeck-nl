// Optional "report ready" push over Telegram. Entirely env-gated and dormant
// until TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID are set — with neither, every
// function here is a no-op, so the pipeline behaves exactly as before.
//
// Never throws into the pipeline: a failed notification must not fail research.

import type { PropertyRecord, Verdict } from "@/lib/types";

const PUBLIC_URL = (
  process.env.HUISCHECK_PUBLIC_URL?.trim() || "http://localhost:3000"
).replace(/\/$/, "");

function config(): { token: string; chatId: string } | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) return null;
  return { token, chatId };
}

/** True when a Telegram push would actually be sent (both creds present). */
export function notifyEnabled(): boolean {
  return config() !== null;
}

async function sendMessage(text: string): Promise<void> {
  const cfg = config();
  if (!cfg) return;
  try {
    await fetch(`https://api.telegram.org/bot${cfg.token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: cfg.chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });
  } catch {
    // Notification is best-effort — never surface into the pipeline.
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const VERDICT_EMOJI: Record<Verdict, string> = {
  "Strong fit": "✅",
  "Worth a viewing": "👀",
  "Has dealbreakers": "⛔",
};

/** Pure builder — the "report ready" message body. Exported for unit tests. */
export function readyMessage(
  address: string,
  id: number,
  verdict: Verdict,
  score: number | null,
): string {
  const emoji = VERDICT_EMOJI[verdict] ?? "🏠";
  const scoreLine = score !== null ? ` — ${score}/100` : "";
  const link = `${PUBLIC_URL}/property/${id}`;
  return (
    `${emoji} <b>${escapeHtml(address)}</b>${scoreLine}\n` +
    `${escapeHtml(verdict)}\n` +
    `<a href="${link}">Open report</a>`
  );
}

/** Pure builder — the "research failed" message body. Exported for unit tests. */
export function failedMessage(
  address: string,
  id: number,
  reason: string,
): string {
  const link = `${PUBLIC_URL}/property/${id}`;
  return (
    `⚠️ <b>Research failed</b>\n` +
    `${escapeHtml(address)}\n` +
    `${escapeHtml(reason.slice(0, 200))}\n` +
    `<a href="${link}">Open</a>`
  );
}

/** Fire when a report finishes cleanly. Silent unless creds are configured. */
export async function notifyReportReady(
  property: PropertyRecord,
  verdict: Verdict,
  score: number | null,
): Promise<void> {
  if (!notifyEnabled()) return;
  await sendMessage(readyMessage(property.address, property.id, verdict, score));
}

/** Fire when a research run fails. Silent unless creds are configured. */
export async function notifyReportFailed(
  property: PropertyRecord,
  reason: string,
): Promise<void> {
  if (!notifyEnabled()) return;
  await sendMessage(failedMessage(property.address, property.id, reason));
}
