import "server-only";
import { sitesCountedFor } from "@/lib/access";
import { hasActivePlan, type ProfileBilling } from "@/lib/billing";
import { blocksFor, getPlan, type Plan } from "@/lib/plans";
import { reportError } from "@/lib/report-error";
import { getStripe } from "@/lib/stripe";
import type { createServiceClient } from "@/lib/supabase/server";

type Db = ReturnType<typeof createServiceClient>;
type ExtraProfile = { id: string; extra_sites?: number | null; extra_sites_subscription_id?: string | null };

/** Stripe units a plan needs for this many active sites: one per site past the cap, or one per block of 10 on Unlimited. */
export function unitsNeeded(plan: Plan, activeSites: number): number {
  if (plan.siteLimit === null) return 0;
  return blocksFor(plan.extraSites, Math.max(0, activeSites - plan.siteLimit));
}

/** Monthly cost of extra sites on a plan. */
export const monthlyFor = (plan: Plan, units: number) => units * plan.extraSites.price;

/** What a plan switch does to extra sites, in words, for the checkout page and the consent record. */
export function switchSummary(from: Plan, to: Plan, activeSites: number, currentUnits: number, hasSubscription: boolean): string | null {
  const units = unitsNeeded(to, activeSites);
  if (from.id === to.id || (units === 0 && currentUnits === 0)) return null;
  const what = (p: Plan, n: number) =>
    p.extraSites.blockSize === 1 ? `${n} extra ${n === 1 ? "site" : "sites"}` : `${n} ${n === 1 ? "block" : "blocks"} of ${p.extraSites.blockSize} extra sites`;
  const was = currentUnits > 0 ? ` (now ${what(from, currentUnits)} at $${monthlyFor(from, currentUnits)} a month)` : "";
  const included = `${to.name} includes ${to.siteLimit} active sites`;
  if (units === 0) {
    return `You have ${activeSites} active ${activeSites === 1 ? "site" : "sites"}. ${included}, so your extra sites${was} are removed and you stop paying for them. Any unused time is credited.`;
  }
  const next = `${what(to, units)} at $${monthlyFor(to, units)} a month`;
  if (!hasSubscription) {
    return `You have ${activeSites} active sites. ${included}, so you'll need ${next} to keep adding sites. You can add them in Billing after switching; nothing extra is charged until you do.`;
  }
  return `You have ${activeSites} active sites. ${included}, so your extra sites change to ${next}${was}. The change is prorated from today.`;
}

/**
 * Stop billing for extra sites (plan ended, canceled, or nothing extra needed any more).
 * Returns false when Stripe couldn't cancel it: the subscription id is kept, so Billing still shows it and, once the
 * plan has ended, the hourly reminders job tries again. Forgetting it here would leave the customer paying unseen.
 */
export async function endExtraSites(db: Db, profile: ExtraProfile): Promise<boolean> {
  if (profile.extra_sites_subscription_id) {
    try {
      await getStripe().subscriptions.cancel(profile.extra_sites_subscription_id, { prorate: true });
    } catch (e) {
      // "resource_missing" means it's already canceled in Stripe, so it's safe to clear here.
      if ((e as { code?: string }).code !== "resource_missing") {
        console.error("Couldn't cancel extra sites subscription", profile.extra_sites_subscription_id, e);
        await reportError(e, { kind: "extra-sites-cancel" });
        return false;
      }
    }
  }
  await db.from("profiles").update({ extra_sites: 0, extra_sites_subscription_id: null }).eq("id", profile.id);
  return true;
}

/** After a plan switch: re-price the extra-sites subscription under the new plan's rules, prorated. */
export async function moveExtraSites(db: Db, profile: ExtraProfile, to: Plan, activeSites: number) {
  if (!profile.extra_sites_subscription_id) return; // Nothing billed yet; Billing offers extras if they need more.
  const units = unitsNeeded(to, activeSites);
  if (units === 0) {
    await endExtraSites(db, profile);
    return;
  }
  const price = process.env[to.extraSites.stripePriceEnv];
  if (!price) throw new Error(`${to.extraSites.stripePriceEnv} is not set`);
  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(profile.extra_sites_subscription_id);
  await stripe.subscriptions.update(sub.id, {
    items: [{ id: sub.items.data[0].id, price, quantity: units }],
    proration_behavior: "create_prorations",
    metadata: { ...sub.metadata, kind: "extra_sites", plan: to.id, quantity: String(units) },
  });
  await db.from("profiles").update({ extra_sites: units }).eq("id", profile.id);
}

/** The switch summary for a signed-in customer moving to `to`, or null when nothing about extra sites changes. */
export async function switchSummaryFor(
  profile: ProfileBilling & { id: string; extra_sites_subscription_id?: string | null },
  to: Plan,
) {
  const from = getPlan(profile.plan ?? "");
  if (!from || !hasActivePlan(profile)) return null;
  return switchSummary(from, to, await sitesCountedFor(profile.id), Number(profile.extra_sites ?? 0), Boolean(profile.extra_sites_subscription_id));
}
