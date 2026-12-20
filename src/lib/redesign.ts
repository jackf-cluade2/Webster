import "server-only";
import { hasActivePlan } from "@/lib/billing";
import { getPlan } from "@/lib/plans";
import { createServiceClient } from "@/lib/supabase/server";

// Quarterly redesign (Professional and Webster Unlimited): every 90 days the agent drafts a brand-new
// design of the site. Like the monthly refresh, nothing goes live until the owner publishes it.
export const REDESIGN_EVERY_DAYS = 90;

export type SiteLike = { owner_id: string; billed_to: string | null; created_at: string; last_redesigned_at: string | null; html?: string | null };

/** The date the next redesign is ready to be made. */
export function nextRedesignAt(site: Pick<SiteLike, "created_at" | "last_redesigned_at">) {
  const from = new Date(site.last_redesigned_at ?? site.created_at).getTime();
  return new Date(from + REDESIGN_EVERY_DAYS * 86400_000);
}

/** True when the plan that covers this site includes quarterly redesigns. */
export async function planHasRedesign(site: Pick<SiteLike, "owner_id" | "billed_to">) {
  const { data: payer } = await createServiceClient()
    .from("profiles")
    .select("plan, plan_status, plan_expires_at")
    .eq("id", site.billed_to ?? site.owner_id)
    .single();
  return !!payer && hasActivePlan(payer) && !!getPlan(payer.plan ?? "")?.quarterlyRedesign;
}

export async function redesignDue(site: SiteLike) {
  return nextRedesignAt(site) <= new Date() && (await planHasRedesign(site));
}
