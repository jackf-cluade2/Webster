import "server-only";
import { escapeHtml, sendEmail } from "@/lib/email";
import type { Plan } from "@/lib/plans";

// Customer emails required by the Terms and Refund Policy.

const app = () => process.env.NEXT_PUBLIC_APP_URL ?? "";
const support = () => process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "";
const fmt = (d: Date) => d.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });

function layout(body: string) {
  const contact = support() ? ` · <a href="mailto:${support()}">${escapeHtml(support())}</a>` : "";
  return `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#0f172a;line-height:1.5">
${body}
<p style="margin-top:32px;color:#64748b;font-size:13px">Webster · <a href="${app()}/terms">Terms</a> · <a href="${app()}/refunds">Refund Policy</a>${contact}</p>
</div>`;
}

export function sendPurchaseConfirmation(to: string, plan: Plan, opts: { trialEnds?: Date | null; expires?: Date | null }) {
  const billing = `${app()}/dashboard/account`;
  const lines =
    plan.billing === "monthly" && plan.trialDays === 0
      ? `<p>Thanks for choosing <strong>${plan.name}</strong>. We've charged <strong>$${plan.price}</strong> today, and we'll charge $${plan.price} every month until you cancel.</p>
<p>Cancel any time in <a href="${billing}">Billing</a>.</p>`
      : plan.billing === "monthly"
      ? `<p>Your ${plan.trialDays}-day free trial of <strong>${plan.name}</strong> has started.${opts.trialEnds ? ` It ends on <strong>${fmt(opts.trialEnds)}</strong>.` : ""}</p>
<p>If you don't cancel before then, we'll charge <strong>$${plan.price}</strong> and then $${plan.price} every month until you cancel. We'll email you a reminder 24 hours before the trial ends.</p>
<p>Cancel any time in <a href="${billing}">Billing</a>.</p>`
      : `<p>Thanks for buying <strong>${plan.name}</strong> ($${plan.price}, one payment). Your plan is active${opts.expires ? ` until <strong>${fmt(opts.expires)}</strong>` : ""} and does not renew automatically.</p>
<p>Not the right fit? You can ask for a full refund within 14 days in <a href="${billing}">Billing</a>.</p>`;
  return sendEmail(
    to,
    `Your Webster ${plan.name} plan is confirmed`,
    layout(`<h2>Welcome to Webster</h2>${lines}
<p>You asked us to start your plan right away. Our <a href="${app()}/refunds">Refund Policy</a> explains your 14-day cancellation rights.</p>`),
  );
}

export function sendTrialReminder(to: string, plan: Plan, trialEnds: Date) {
  return sendEmail(
    to,
    "Your Webster free trial ends tomorrow",
    layout(`<h2>Your free trial ends tomorrow</h2>
<p>Your ${plan.name} trial ends on <strong>${fmt(trialEnds)}</strong>. Unless you cancel before then, we'll charge <strong>$${plan.price}</strong> to the card on file, and then $${plan.price} every month until you cancel.</p>
<p><a href="${app()}/dashboard/account">Keep my plan or cancel</a></p>`),
  );
}

export function sendPlanEndingReminder(to: string, plan: Plan, expires: Date) {
  return sendEmail(
    to,
    `Your Webster ${plan.name} plan ends on ${fmt(expires)}`,
    layout(`<h2>Your plan ends soon</h2>
<p>Your ${plan.name} plan ends on <strong>${fmt(expires)}</strong>. It won't renew automatically, so you won't be charged.</p>
<p>To keep your sites updating after that date, <a href="${app()}/pricing">choose a plan</a>. You can also <a href="${app()}/dashboard/account">download your data</a> at any time.</p>`),
  );
}
