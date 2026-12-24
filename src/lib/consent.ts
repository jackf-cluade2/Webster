import { extraSitesPrice, type Plan } from "@/lib/plans";

// Exact wording shown next to each checkout tick box. The same text is saved
// in the consents table as proof of what the customer agreed to.

export function autoRenewalWording(plan: Plan) {
  if (plan.trialDays > 0) {
    return `I agree that after my ${plan.trialDays}-day free trial, Webster will charge my card $${plan.price}, plus any sales tax, every month until I cancel. I can cancel any time in Billing, and I won't be charged if I cancel before the trial ends.`;
  }
  return `I agree that Webster will charge my card $${plan.price}, plus any sales tax, today and then every month until I cancel. I can cancel any time in Billing.`;
}


export const START_NOW_WORDING =
  "Please start my plan right away. I understand that if I cancel within 14 days, I'll be refunded as described in the Refund Policy, which may deduct the days I've already used.";

export function extraSitesWording(plan: Plan, blocks: number) {
  const x = plan.extraSites;
  const what = x.blockSize === 1 ? `${blocks} extra ${blocks === 1 ? "site" : "sites"}` : `${blocks} ${blocks === 1 ? "block" : "blocks"} of ${x.blockSize} extra sites`;
  return `I agree that Webster will charge my card ${extraSitesPrice(x)} (${what}: $${x.price * blocks} a month, plus any sales tax), on top of ${plan.name}, starting today and until I remove them in Billing.`;
}


export const EXTRA_SITES_START_WORDING =
  "Please add the extra sites right away. Billing for them starts today, and later changes are prorated.";

