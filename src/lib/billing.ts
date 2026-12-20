import "server-only";
import { getPlan } from "@/lib/plans";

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

/** Max active sites: the plan's sites plus any extra sites bought (Webster Unlimited). null means no limit; no plan means 0. */
export function siteLimitFor(p: ProfileBilling): number | null {
  const plan = getPlan(p.plan ?? "");
  if (!plan) return 0;
  if (plan.siteLimit === null) return null;
  return plan.siteLimit + (plan.extraSites ? Math.max(0, Number(p.extra_sites ?? 0)) : 0);
}
