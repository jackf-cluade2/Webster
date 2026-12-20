import type { Plan } from "@/lib/plans";

// Exact wording shown next to each checkout tick box. The same text is saved
// in the consents table as proof of what the customer agreed to.

export function autoRenewalWording(plan: Plan) {
  if (plan.trialDays > 0) {
    return `I agree that after my ${plan.trialDays}-day free trial, Webster will charge my card $${plan.price} every month until I cancel. I can cancel any time in Billing, and I won't be charged if I cancel before the trial ends.`;
  }
  return `I agree that Webster will charge my card $${plan.price} today and then every month until I cancel. I can cancel any time in Billing.`;
}


export const START_NOW_WORDING =
  "Please start my plan right away. I understand that if I cancel within 14 days, I'll be refunded as described in the Refund Policy, which may deduct the days I've already used.";

export function extraSitesWording(quantity: number) {
  return `I agree that Webster will charge my card $5 per extra active site every month (${quantity} extra ${quantity === 1 ? "site" : "sites"}: $${5 * quantity} a month), on top of Webster Unlimited, starting today and until I remove them in Billing.`;
}

export const AI_PACK_WORDING =
  "I'm buying 50 extra AI agent requests for $15, paid once. They don't expire while I have a plan and are used after my monthly requests run out. Monthly refreshes never use them.";

export const EXTRA_SITES_START_WORDING =
  "Please add the extra sites right away. Billing for them starts today, and later changes are prorated.";

export const AI_PACK_START_WORDING =
  "Please add the requests to my account right away. An unused pack can be refunded as described in the Refund Policy; requests I've already used can't be.";
