import "server-only";
import { getPlan } from "@/lib/plans";

export type ProfileBilling = {
  plan: string | null;
  plan_status: string;
  plan_expires_at: string | null;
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

export function siteLimitFor(p: ProfileBilling): number | null {
  return getPlan(p.plan ?? "")?.siteLimit ?? 0;
}
