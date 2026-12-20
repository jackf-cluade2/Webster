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
  /** AI agent requests per month for ads, scripts, marketing and SEO work. null = no set limit. */
  agentTasks: number | null;
  /** The agent's skills also draft with GPT-6.3 Astra and merge with Claude. Otherwise Claude only. */
  mixedModels?: boolean;
  /** Sites beyond siteLimit can be added for EXTRA_SITE_PRICE a month each (Webster Unlimited). */
  extraSites?: boolean;
  /** Monthly results report by email and in the app. */
  growthReport?: boolean;
  /** Reports, emails and previews can carry the agency's company name instead of Webster's. */
  whiteLabel?: boolean;
  /** Free website previews from a web address, per day. */
  previewsPerDay: number;
  badge?: string;
  /** Who this plan is made for (shown prominently on the card and at checkout). */
  audience?: string;
  /** A standout perk shown in its own box on the pricing card. */
  spotlight?: { title: string; text: string };
  features: string[];
  /** Plain-language billing terms shown under the buy button (required for clear auto-renewal disclosure). */
  terms: string;
  stripePriceEnv: string;
};

// NOTE before launch: "Online store and bookings" (beyond booking and order forms going to the leads
// inbox) and "Quarterly redesign" are promised below but not fully built yet. Build them, or remove them
// from this list, before taking real payments.

/** Extra active sites on Webster Unlimited, per site per month (Stripe price STRIPE_PRICE_EXTRA_SITE). */
export const EXTRA_SITE_PRICE = 5;
/** Extra AI agent requests, any plan (Stripe price STRIPE_PRICE_AI_PACK). */
export const AI_PACK = { requests: 50, price: 15 };
export const REFRESH_NOTE = "Monthly refreshes never count against your AI requests.";

export const PLANS: Plan[] = [
  {
    id: "standard",
    name: "Standard",
    price: 36,
    billing: "monthly",
    months: 1,
    priceLabel: "$36 billed monthly",
    siteLimit: 24,
    trialDays: 3,
    agentTasks: 10,
    previewsPerDay: 3,
    badge: "3-day free trial",
    features: [
      "1 to 24 websites",
      "Basic AI agent, powered by Claude (name it anything)",
      "Your agent also writes ads, scripts, marketing and SEO (10 requests a month)",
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
    siteLimit: 48,
    trialDays: 0,
    agentTasks: 50,
    growthReport: true,
    previewsPerDay: 5,
    features: [
      "Everything in Standard",
      "1 to 48 websites",
      "Basic AI agent: 50 requests a month",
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
    siteLimit: 96,
    trialDays: 0,
    agentTasks: 125,
    growthReport: true,
    whiteLabel: true,
    previewsPerDay: 10,
    badge: "Best value",
    features: [
      "Everything in Advanced",
      "1 to 96 websites",
      "Basic AI agent: 125 requests a month",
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
    siteLimit: 10,
    extraSites: true,
    trialDays: 0,
    agentTasks: 350,
    mixedModels: true,
    growthReport: true,
    whiteLabel: true,
    spotlight: {
      title: "Best advanced AI agents",
      text: "Your agent runs on Claude's top mode and OpenAI's GPT-6.3 Astra together, then gives you the best of both in one answer.",
    },
    previewsPerDay: 100,
    audience: "Most required for agencies, including store agencies and cold-calling website agencies",
    features: [
      "Everything in Professional",
      "10 active sites included, then $5 a month for each extra site",
      "350 AI agent requests a month (fair use)",
      "Reports and previews branded with your agency's name",
      "100 free website previews a day to win new clients",
      "Keep access to client sites after handover",
      "Choose who pays: you or your client",
      "Monthly client check-ins with reminders",
    ],
    terms: "One payment of $650 for 12 months. Does not renew automatically. Includes 10 active sites; each extra active site you add is $5 a month, billed monthly until you remove it.",
    stripePriceEnv: "STRIPE_PRICE_UNLIMITED",
  },
];


export function getPlan(id: string): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}
