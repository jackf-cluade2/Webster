import "server-only";
import { missingLegalDetails } from "@/lib/legal-details";
import { PLANS } from "@/lib/plans";
import { getStripe } from "@/lib/stripe";
import { createServiceClient } from "@/lib/supabase/server";

export type LaunchItem = { label: string; ok: boolean; note: string; optional?: boolean };

const has = (...names: string[]) => names.every((n) => !!process.env[n]?.trim());
const missing = (...names: string[]) => names.filter((n) => !process.env[n]?.trim()).join(", ");

/** What still has to be set up before customers can use and pay for Webster. Never shows a key, only whether it's there. */
export async function launchItems(): Promise<LaunchItem[]> {
  const url = process.env.NEXT_PUBLIC_APP_URL ?? "";
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  const env = (label: string, names: string[], ready: string, optional = false): LaunchItem => ({
    label,
    ok: has(...names),
    note: has(...names) ? ready : `Missing: ${missing(...names)}`,
    optional,
  });

  const { error } = await createServiceClient().from("sites").select("building_since", { head: true, count: "exact" }).limit(1);
  const items: LaunchItem[] = [
    { label: "Web address", ok: /^https:\/\//.test(url), note: /^https:\/\//.test(url) ? url : "NEXT_PUBLIC_APP_URL must be the real https:// address" },
    { label: "Database", ok: !error, note: error ? "The newest file in supabase/migrations hasn't been run" : "Up to date" },
    env("AI agent (Claude)", ["ANTHROPIC_API_KEY"], "Key is set"),
    env("Email", ["RESEND_API_KEY", "EMAIL_FROM"], "Key and sender are set"),
    env("Support email", ["NEXT_PUBLIC_SUPPORT_EMAIL"], "Set"),
    { label: "Policy pages", ok: !missingLegalDetails().length, note: missingLegalDetails().length ? `Missing: ${missingLegalDetails().join(", ")}` : "Company details are filled in" },
    env("Daily and hourly jobs", ["CRON_SECRET"], "Secret is set"),
    { label: "Stripe takes real payments", ok: /^(sk|rk)_live_/.test(key), note: !key ? "Missing: STRIPE_SECRET_KEY" : /_live_/.test(key) ? "Live key" : "Test key: no real money moves yet" },
    env("Stripe tells Webster about payments", ["STRIPE_WEBHOOK_SECRET"], "Secret is set"),
    env("Online stores", ["STRIPE_CONNECT_WEBHOOK_SECRET"], "Secret is set"),
    env("Customers' own domains", ["VERCEL_API_TOKEN", "VERCEL_PROJECT_ID"], "Set"),
    env("Short site addresses", ["SITES_ROOT_DOMAIN"], "Set", true),
    env("ChatGPT on Webster Unlimited", ["OPENAI_API_KEY"], "Key is set"),
    env("Phone notifications", ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"], "Keys are set", true),
    env("Error alerts", ["SENTRY_DSN"], "Set", true),
  ];

  if (key) {
    items.push(
      await Promise.all([getStripe().tax.settings.retrieve(), getStripe().tax.registrations.list({ status: "active", limit: 100 })]).then(
        ([tax, places]): LaunchItem => {
          const inclusive = tax.defaults?.tax_behavior === "inclusive";
          const n = places.data.length;
          const note =
            tax.status !== "active"
              ? "Finish Stripe > Settings > Tax. Until then, nobody can pay"
              : inclusive
                ? "Stripe takes tax out of the price. Set it to be added on top"
                : n
                  ? `Collecting in ${n} ${n === 1 ? "place" : "places"}`
                  : "On, but collecting nothing yet. Add the places where the business is registered under Stripe > Tax > Registrations";
          return { label: "Sales tax", ok: tax.status === "active" && !inclusive, note };
        },
        (): LaunchItem => ({ label: "Sales tax", ok: false, note: "Couldn't read Stripe Tax. Check that it's switched on" }),
      ),
    );
  }

  // A wrong price ID would charge customers the wrong amount, so compare each one with the plan.
  const extras = [...new Map(PLANS.map((p) => [p.extraSites.stripePriceEnv, p.extraSites])).values()];
  const prices = [
    ...PLANS.map((p) => ({ name: p.name, env: p.stripePriceEnv, dollars: p.price, monthly: p.billing === "monthly" })),
    ...extras.map((x) => ({ name: x.blockSize === 1 ? "Extra site" : `${x.blockSize} extra sites`, env: x.stripePriceEnv, dollars: x.price, monthly: true })),
  ];
  const checked = await Promise.all(
    prices.map(async (p): Promise<LaunchItem> => {
      const label = `Stripe price: ${p.name}`;
      const id = process.env[p.env];
      const want = `$${p.dollars}${p.monthly ? " every month" : " once"}`;
      if (!id) return { label, ok: false, note: `Missing: ${p.env} (${want})` };
      if (!key) return { label, ok: false, note: "Add the Stripe key first" };
      try {
        const got = await getStripe().prices.retrieve(id);
        const monthly = got.recurring?.interval === "month" && got.recurring.interval_count === 1;
        const right = got.active && got.currency === "usd" && got.unit_amount === p.dollars * 100 && (p.monthly ? monthly : !got.recurring);
        return { label, ok: right, note: right ? want : `Stripe has ${got.currency.toUpperCase()} ${(got.unit_amount ?? 0) / 100} ${got.recurring ? `every ${got.recurring.interval}` : "once"}${got.active ? "" : " (switched off)"}. It should be ${want}.` };
      } catch {
        return { label, ok: false, note: `Stripe doesn't know the price in ${p.env}` };
      }
    }),
  );
  return [...items, ...checked];
}
