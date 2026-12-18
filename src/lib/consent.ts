import type { Plan } from "@/lib/plans";

// Exact wording shown next to each checkout tick box. The same text is saved
// in the consents table as proof of what the customer agreed to.

export function autoRenewalWording(plan: Plan) {
  if (plan.trialDays > 0) {
    return `I agree that after my ${plan.trialDays}-day free trial, Webster will charge my card $${plan.price} every month until I cancel. I can cancel any time in Billing, and I won't be charged if I cancel before the trial ends.`;
  }
  return `I agree that Webster will charge my card $${plan.price} today and then every month until I cancel. I can cancel any time in Billing.`;
}

export function agencyWording(plan: Plan) {
  return `I confirm I'm signing up as an agency (for example a store agency or a cold-calling website agency) and will use ${plan.name} for my clients' websites.`;
}

export const START_NOW_WORDING =
  "Please start my plan right away. I understand that if I cancel within 14 days, I'll be refunded as described in the Refund Policy, which may deduct the days I've already used.";
