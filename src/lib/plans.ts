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
  /** The agent's skills also draft with GPT-6.3 Astra and merge with Claude. Otherwise Claude only. */
  mixedModels?: boolean;
  /** Active sites beyond siteLimit, sold monthly in blocks: $price a month per block of blockSize sites (rounded up). */
  extraSites: ExtraSites;
  /** Monthly results report by email and in the app. */
  growthReport?: boolean;
  /** Reports, emails and previews can carry the agency's company name instead of Webster's. */
  whiteLabel?: boolean;
  /** Online store (payments to the owner's own Stripe account) and online bookings. */
  storeAndBookings?: boolean;
  /** A brand-new design drafted every 3 months, published only when the owner approves. */
  quarterlyRedesign?: boolean;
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

export type ExtraSites = { price: number; blockSize: number; stripePriceEnv: string };
/** Standard, Advanced and Professional: $5 a month per extra active site. */
const PER_SITE: ExtraSites = { price: 5, blockSize: 1, stripePriceEnv: "STRIPE_PRICE_EXTRA_SITE" };
/** Webster Unlimited (agencies): $25 a month per block of 10 extra active sites, rounded up. */
const PER_TEN: ExtraSites = { price: 25, blockSize: 10, stripePriceEnv: "STRIPE_PRICE_EXTRA_SITE_BLOCK" };

/** Blocks needed for this many extra sites (11 to 20 sites on Unlimited is 1 block of 10). */
export const blocksFor = (x: ExtraSites, sites: number) => Math.ceil(Math.max(0, sites) / x.blockSize);
/** Plain words for the extra-site price, e.g. "$5 a month per extra site" or "$25 a month per 10 extra sites". */
export const extraSitesPrice = (x: ExtraSites) => (x.blockSize === 1 ? `$${x.price} a month per extra site` : `$${x.price} a month per ${x.blockSize} extra sites`);
/** Every plan: no monthly cap on AI requests, under fair use. Webster watches cost per account (see /dashboard/admin). */
export const FAIR_USE_NOTE = "Unlimited AI requests on every plan (fair use). Monthly refreshes are included too.";

export const PLANS: Plan[] = [
  {
    id: "standard",
    name: "Standard",
    price: 36,
    billing: "monthly",
    months: 1,
    priceLabel: "$36 billed monthly",
    siteLimit: 24,
    extraSites: PER_SITE,
    trialDays: 3,
    previewsPerDay: 3,
    badge: "3-day free trial",
    features: [
      "1 to 24 websites, then $5 a month per extra site",
      "Basic AI agent, powered by Claude (name it anything)",
      "Your agent also writes ads, scripts, marketing and SEO: unlimited requests (fair use)",
      "Multi-page sites with your own photos and logo",
      "Unlimited updates while active",
      "A fresh design every month",
      "Hand sites to clients for free",
    ],
    terms: "Free for 3 days, then $36 every month until you cancel. Card required. Cancel any time in your dashboard. Plus sales tax where it applies.",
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
    extraSites: PER_SITE,
    trialDays: 0,
    growthReport: true,
    previewsPerDay: 5,
    features: [
      "Everything in Standard",
      "1 to 48 websites, then $5 a month per extra site",
      "Basic AI agent: unlimited requests (fair use)",
      "Use your own domain",
      "Monthly growth report",
    ],
    terms: "One payment of $192 for 6 months. Does not renew automatically. Plus sales tax where it applies.",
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
    extraSites: PER_SITE,
    trialDays: 0,
    growthReport: true,
    whiteLabel: true,
    storeAndBookings: true,
    quarterlyRedesign: true,
    previewsPerDay: 10,
    badge: "Best value",
    features: [
      "Everything in Advanced",
      "1 to 96 websites, then $5 a month per extra site",
      "Basic AI agent: unlimited requests (fair use)",
      "White-label for client work",
      "Online store: payments go straight to your bank",
      "Online bookings with email confirmations",
      "A brand-new design every 3 months",
    ],
    terms: "One payment of $348 for 12 months. Does not renew automatically. Plus sales tax where it applies.",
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
    extraSites: PER_TEN,
    trialDays: 0,
    mixedModels: true,
    growthReport: true,
    whiteLabel: true,
    storeAndBookings: true,
    quarterlyRedesign: true,
    spotlight: {
      title: "Best advanced AI agents",
      text: "Your agent runs on Claude's top mode and OpenAI's GPT-6.3 Astra together, then gives you the best of both in one answer.",
    },
    previewsPerDay: 100,
    audience: "Most required for agencies, including store agencies and cold-calling website agencies",
    features: [
      "Everything in Professional",
      "10 active sites included, then $25 a month for each 10 more",
      "Unlimited AI requests (fair use)",
      "Reports and previews branded with your agency's name",
      "100 free website previews a day to win new clients",
      "Keep access to client sites after handover",
      "Choose who pays: you or your client",
      "Monthly client check-ins with reminders",
    ],
    terms: "One payment of $650 for 12 months. Does not renew automatically. Includes 10 active sites; extra sites you add are $25 a month per 10 sites (rounded up), billed monthly until you remove them. Plus sales tax where it applies.",
    stripePriceEnv: "STRIPE_PRICE_UNLIMITED",
  },
];


export function getPlan(id: string): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}
