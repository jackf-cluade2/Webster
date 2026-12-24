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
      ? `<p>Thanks for choosing <strong>${plan.name}</strong>. We've charged <strong>$${plan.price}</strong> plus any sales tax today, and we'll charge the same every month until you cancel.</p>
<p>Cancel any time in <a href="${billing}">Billing</a>.</p>`
      : plan.billing === "monthly"
      ? `<p>Your ${plan.trialDays}-day free trial of <strong>${plan.name}</strong> has started.${opts.trialEnds ? ` It ends on <strong>${fmt(opts.trialEnds)}</strong>.` : ""}</p>
<p>If you don't cancel before then, we'll charge <strong>$${plan.price}</strong> plus any sales tax, and then the same every month until you cancel. We'll email you a reminder 24 hours before the trial ends.</p>
<p>Cancel any time in <a href="${billing}">Billing</a>.</p>`
      : `<p>Thanks for buying <strong>${plan.name}</strong> ($${plan.price} plus any sales tax, one payment). Your plan is active${opts.expires ? ` until <strong>${fmt(opts.expires)}</strong>` : ""} and does not renew automatically.</p>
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
<p>Your ${plan.name} trial ends on <strong>${fmt(trialEnds)}</strong>. Unless you cancel before then, we'll charge <strong>$${plan.price}</strong> plus any sales tax to the card on file, and then the same every month until you cancel.</p>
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

export function sendPaymentFailed(to: string, plan: Plan) {
  return sendEmail(
    to,
    "Your Webster payment didn't go through",
    layout(`<h2>We couldn't charge your card</h2>
<p>The $${plan.price} payment for your ${plan.name} plan didn't go through. Your websites stay online, but your agent's updates are paused until it does.</p>
<p><a href="${app()}/dashboard/account">Update your card in Billing</a>. We'll try the payment again automatically.</p>`),
  );
}

export function sendCancelConfirmation(to: string, plan: Plan, until: Date | null) {
  return sendEmail(
    to,
    `Your Webster ${plan.name} plan is canceled`,
    layout(`<h2>Your plan is canceled</h2>
<p>We won't charge you again. ${until ? `You keep full access until <strong>${fmt(until)}</strong>.` : ""}</p>
<p>Changed your mind? You can keep your plan any time before then in <a href="${app()}/dashboard/account">Billing</a>.</p>`),
  );
}

export function sendYearlyRenewalReminder(to: string, plan: Plan) {
  return sendEmail(
    to,
    `A yearly reminder about your Webster ${plan.name} plan`,
    layout(`<h2>Your plan renews every month</h2>
<p>Your ${plan.name} plan costs <strong>$${plan.price}</strong> a month plus any sales tax, and renews until you cancel. There's nothing you need to do to keep it.</p>
<p>To cancel, open <a href="${app()}/dashboard/account">Billing</a> and choose Cancel plan.</p>`),
  );
}
