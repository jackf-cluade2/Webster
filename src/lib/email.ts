import "server-only";
import { reportError } from "@/lib/report-error";

// Sends email through Resend (https://resend.com). If RESEND_API_KEY isn't set,
// nothing is sent and the caller shows the link on screen instead.
// opts.fromName shows a business or agency name instead of "Webster" (white-label); opts.replyTo lets the reader reply to them.
export async function sendEmail(to: string, subject: string, html: string, opts?: { fromName?: string; replyTo?: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const configured = process.env.EMAIL_FROM;
  if (!key || !configured) return false;
  const address = configured.match(/<([^>]+)>/)?.[1] ?? configured;
  const name = opts?.fromName?.replace(/["<>\r\n]/g, "").trim().slice(0, 60);
  const from = name ? `"${name}" <${address}>` : configured;
  try {
    const res = await fetch(`${process.env.RESEND_API_URL ?? "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, html, ...(opts?.replyTo ? { reply_to: opts.replyTo } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Email service answered ${res.status}`);
    return true;
  } catch (err) {
    // A booking, order or payment must still go through when an email can't be sent.
    console.error("Email not sent", err);
    await reportError(err, { kind: "email" });
    return false;
  }
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
