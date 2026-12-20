import "server-only";
import { hasActivePlan, type ProfileBilling } from "@/lib/billing";
import { createServiceClient } from "@/lib/supabase/server";

// Who can work on a site, and whose plan covers it.
// - The owner can do everything.
// - A collaborator (usually the agency that built it and kept access after handover) can build, update
//   and approve refreshes, but can't delete, hand over, change the domain or remove people.
// - The site's plan comes from `billed_to` when someone else pays for it (e.g. the agency), else the owner.

export type Role = "owner" | "collaborator";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows from the untyped Supabase client
export async function siteRole(userId: string, siteId: string): Promise<{ site: Record<string, any>; role: Role } | null> {
  const db = createServiceClient();
  const { data: site } = await db.from("sites").select("*").eq("id", siteId).maybeSingle();
  if (!site) return null;
  if (site.owner_id === userId) return { site, role: "owner" };
  const { data: c } = await db.from("site_collaborators").select("user_id").eq("site_id", siteId).eq("user_id", userId).maybeSingle();
  return c ? { site, role: "collaborator" } : null;
}

export const payerId = (site: { owner_id: string; billed_to: string | null }) => site.billed_to ?? site.owner_id;

/** True when the person paying for this site, or the person doing the work, has an active plan. */
export async function canBuild(site: { owner_id: string; billed_to: string | null }, worker: ProfileBilling) {
  if (hasActivePlan(worker)) return true;
  const { data: payer } = await createServiceClient()
    .from("profiles")
    .select("plan, plan_status, plan_expires_at")
    .eq("id", payerId(site))
    .single();
  return !!payer && hasActivePlan(payer);
}

/** Sites that count against this person's plan: their own (unless someone else pays) plus client sites they pay for. */
export async function sitesCountedFor(userId: string) {
  const db = createServiceClient();
  const [{ count: own }, { count: paidFor }] = await Promise.all([
    db.from("sites").select("id", { count: "exact", head: true }).eq("owner_id", userId).is("billed_to", null),
    db.from("sites").select("id", { count: "exact", head: true }).eq("billed_to", userId),
  ]);
  return (own ?? 0) + (paidFor ?? 0);
}

/** Every site this person can work on: their own and their clients' (where they kept access). */
export async function workableSites(userId: string) {
  const db = createServiceClient();
  const [{ data: own }, { data: collab }] = await Promise.all([
    db.from("sites").select("id, name, slug, custom_domain, owner_id, billed_to, brand_kit, status").eq("owner_id", userId).order("name"),
    db.from("site_collaborators").select("sites(id, name, slug, custom_domain, owner_id, billed_to, brand_kit, status)").eq("user_id", userId),
  ]);
  type Row = { id: string; name: string; slug: string; custom_domain: string | null; owner_id: string; billed_to: string | null; brand_kit: unknown; status: string };
  const clients = (collab ?? []).map((c) => c.sites as unknown as Row | null).filter((s): s is Row => !!s);
  return [...(own ?? []).map((s) => ({ ...(s as Row), role: "owner" as Role })), ...clients.map((s) => ({ ...s, role: "collaborator" as Role }))];
}
