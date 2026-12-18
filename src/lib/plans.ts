// Single source of truth for Webster's plans. Prices are in US dollars.
// Stripe price IDs come from env vars so test and live mode can differ.

export type PlanId = "standard" | "advanced" | "professional" | "unlimited" | "agency";

export type Plan = {
  id: PlanId;
  name: string;
  price: number;
  /** "monthly" = recurring subscription; "once" = one payment that covers `months`. */
  billing: "monthly" | "once";
  months: number;
  priceLabel: string;
  /** Max sites; null means no limit. */
  siteLimit: number | null;
  trialDays: number;
  /** AI team requests per month (ad writer, script writer, marketing, SEO, All-in-one). null = no set limit. */
  agentTasks: number | null;
  /** Free website previews from a web address, per day. */
  previewsPerDay: number;
  badge?: string;
  /** Who must use this plan (shown prominently on the card and at checkout). */
  requiredFor?: string;
  features: string[];
  /** Plain-language billing terms shown under the buy button (required for clear auto-renewal disclosure). */
  terms: string;
  stripePriceEnv: string;
};

// NOTE before launch: "Monthly growth report", "White-label", "Online store and bookings",
// "Quarterly redesign" and "Priority building" are promised below but not built yet. Build them, or remove
// them from this list, before taking real payments.

export const PLANS: Plan[] = [
  {
    id: "standard",
    name: "Standard",
    price: 36,
    billing: "monthly",
    months: 1,
    priceLabel: "$36 billed monthly",
    siteLimit: 3,
    trialDays: 3,
    agentTasks: 50,
    previewsPerDay: 3,
    badge: "3-day free trial",
    features: [
      "1 to 3 sites",
      "Your own AI agent (name it anything)",
      "AI team: ad writer, script writer, marketing and SEO (50 requests a month)",
      "Unlimited updates while active",
      "A fresh design every month",
      "Hand sites to clients for free",
    ],
    terms: "Free for 3 days, then $36 every month until you cancel. Card required. Cancel any time in your dashboard.",
    stripePriceEnv: "STRIPE_PRICE_STANDARD",
  },
  {
    id: "advanced",
    name: "Advanced",
    price: 192,
    billing: "once",
    months: 6,
    priceLabel: "$192 paid once for 6 months",
    siteLimit: 8,
    trialDays: 0,
    agentTasks: 150,
    previewsPerDay: 5,
    features: [
      "Everything in Standard",
      "1 to 8 sites",
      "150 AI team requests a month",
      "Use your own domain",
      "Monthly growth report",
    ],
    terms: "One payment of $192 for 6 months. Does not renew automatically.",
    stripePriceEnv: "STRIPE_PRICE_ADVANCED",
  },
  {
    id: "professional",
    name: "Professional",
    price: 348,
    billing: "once",
    months: 12,
    priceLabel: "$348 paid once for 12 months",
    siteLimit: 20,
    trialDays: 0,
    agentTasks: 400,
    previewsPerDay: 10,
    badge: "Best value",
    features: [
      "Everything in Advanced",
      "1 to 20 sites",
      "400 AI team requests a month",
      "White-label for client work",
      "Online store and bookings",
      "Quarterly redesign",
    ],
    terms: "One payment of $348 for 12 months. Does not renew automatically.",
    stripePriceEnv: "STRIPE_PRICE_PROFESSIONAL",
  },
  {
    id: "unlimited",
    name: "Webster Unlimited",
    price: 650,
    billing: "once",
    months: 12,
    priceLabel: "$650 paid once for 12 months",
    siteLimit: null,
    trialDays: 0,
    agentTasks: null,
    previewsPerDay: 25,
    features: ["Everything in Professional", "Unlimited sites", "Unlimited AI team requests (fair use)"],
    terms: "One payment of $650 for 12 months. Does not renew automatically.",
    stripePriceEnv: "STRIPE_PRICE_UNLIMITED",
  },
  {
    id: "agency",
    name: "Agency",
    price: 200,
    billing: "monthly",
    months: 1,
    priceLabel: "$200 billed monthly",
    siteLimit: null,
    trialDays: 0,
    agentTasks: null,
    previewsPerDay: 100,
    badge: "For agencies",
    requiredFor: "Required for store agencies and cold-calling website agencies",
    features: [
      "Everything in Webster Unlimited",
      "Unlimited client sites",
      "Unlimited AI team requests (fair use)",
      "100 free website previews a day to win new clients",
      "Keep access to client sites after handover, with monthly check-in reminders",
      "White-label: your brand, not ours",
      "Bulk handover of sites to clients",
      "Priority building, first in line every month",
      "A fresh design for every client, every month",
    ],
    terms: "$200 every month until you cancel. Cancel any time in Billing.",
    stripePriceEnv: "STRIPE_PRICE_AGENCY",
  },
];

/** Plans for individual businesses and freelancers, shown as the main row of cards. */
export const CORE_PLANS = PLANS.filter((p) => p.id !== "agency");
export const AGENCY_PLAN = PLANS.find((p) => p.id === "agency")!;

export function getPlan(id: string): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}
