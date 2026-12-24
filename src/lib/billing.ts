import "server-only";
import { getPlan, type Plan } from "@/lib/plans";

export type ProfileBilling = {
  plan: string | null;
  plan_status: string;
  plan_expires_at: string | null;
  extra_sites?: number | null;
};

/** True when the profile can use Webster right now (trial, active subscription, or unexpired one-time plan). */
export function hasActivePlan(p: ProfileBilling): boolean {
  if (!p.plan) return false;
  if (p.plan_status === "trialing" || p.plan_status === "active") {
    if (p.plan_expires_at && new Date(p.plan_expires_at) < new Date()) return false;
    return true;
  }
  return false;
}

/** Max active sites: the plan's sites plus extra ones bought. profiles.extra_sites counts Stripe units (sites, or blocks of 10 on Unlimited). No plan means 0. */
export function siteLimitFor(p: ProfileBilling): number | null {
  const plan = getPlan(p.plan ?? "");
  if (!plan) return 0;
  if (plan.siteLimit === null) return null;
  return plan.siteLimit + Math.max(0, Number(p.extra_sites ?? 0)) * plan.extraSites.blockSize;
}

/** Days of free trial this customer gets. The trial is for new customers, so anyone who has had a plan pays from day one. */
export const trialDaysFor = (p: { plan: string | null } | null | undefined, plan: Plan) => (p?.plan ? 0 : plan.trialDays);

/** True when this customer already pays for this monthly plan. Buying it again would charge them twice. */
export function alreadyPaysMonthly(p: (ProfileBilling & { stripe_subscription_id?: string | null }) | null | undefined, plan: Plan) {
  return !!p && plan.billing === "monthly" && p.plan === plan.id && !!p.stripe_subscription_id && ["trialing", "active", "past_due"].includes(p.plan_status);
}

/** What happens to the plan someone already has when they buy this one, or null when there's nothing to say. */
export function planChangeNote(p: (ProfileBilling & { stripe_subscription_id?: string | null }) | null | undefined, plan: Plan): string | null {
  const now = getPlan(p?.plan ?? "");
  if (!p || !now || !hasActivePlan(p)) return null;
  if (!p.plan_expires_at) return now.id === plan.id ? null : `Your ${now.name} plan ends when ${plan.name} starts, so you won't be charged for it again.`;
  const until = new Date(p.plan_expires_at).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  return now.id === plan.id
    ? `You already have ${now.name} until ${until}. These ${plan.months} months are added to the end, so you don't lose any days.`
    : `Your ${now.name} plan is paid until ${until}. ${plan.name} starts today and replaces it. Unused time isn't carried over.`;
}

/** The payment terms shown before paying, with or without the free trial. */
export const termsFor = (plan: Plan, trialDays: number) =>
  plan.billing === "monthly" && trialDays === 0 ? `$${plan.price} today, then $${plan.price} every month until you cancel. Cancel any time in your dashboard. Plus sales tax where it applies.` : plan.terms;
