// Single source of truth for Webster's plans. Prices are in US dollars.
// Stripe price IDs come from env vars so test and live mode can differ.

export type PlanId = "standard" | "advanced" | "professional" | "unlimited";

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
  badge?: string;
  features: string[];
  stripePriceEnv: string;
};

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
    badge: "3-day free trial",
    features: [
      "1 to 3 sites",
      "AI agent you can rename",
      "Unlimited updates while active",
      "Monthly AI refresh of every site",
      "Free ownership transfer to clients",
    ],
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
    features: [
      "Everything in Standard",
      "1 to 8 sites",
      "Custom domain",
      "Monthly growth report",
    ],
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
    badge: "Best value",
    features: [
      "Everything in Advanced",
      "1 to 20 sites",
      "White-label for client work",
      "Online store and bookings",
      "Quarterly redesign",
    ],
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
    features: ["Everything in Professional", "No limits on anything"],
    stripePriceEnv: "STRIPE_PRICE_UNLIMITED",
  },
];

export function getPlan(id: string): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}
