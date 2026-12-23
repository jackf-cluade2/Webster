import { NextResponse } from "next/server";
import { refreshSite } from "@/lib/agent";
import { withMeter } from "@/lib/ai-meter";
import { siteBrief } from "@/lib/brand";
import { loadMedia } from "@/lib/media";
import { nextRedesignAt } from "@/lib/redesign";
import { getPlan } from "@/lib/plans";
import { hasActivePlan, type ProfileBilling } from "@/lib/billing";
import { reportError } from "@/lib/report-error";
import { escapeHtml, sendEmail } from "@/lib/email";
import { isCron } from "@/lib/cron";
import { createServiceClient } from "@/lib/supabase/server";

export const maxDuration = 800;

// Runs every hour (see vercel.json). Prepares a refresh for every live site that hasn't been
// refreshed in 30 days and whose owner still has an active plan. On Professional and Webster Unlimited,
// every third month it's a full redesign instead (quarterly redesign). The refresh is saved as
// a draft and the owner is emailed: nothing goes live until they approve it. A few sites per run, worked on
// side by side, keeps it inside the time limit; the rest are picked up the next hour.
const BATCH = 5;

export async function GET(request: Request) {
  if (!isCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createServiceClient();
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  // Look at who is covered first, without the pages themselves. Sites whose plan has ended stay at the front of
  // this list for good, so stopping after a few rows would leave paying customers waiting forever.
  const { data: waiting } = await db
    .from("sites")
    .select("id, owner:profiles!sites_owner_id_fkey!inner(plan, plan_status, plan_expires_at), payer:profiles!sites_billed_to_fkey(plan, plan_status, plan_expires_at)")
    .eq("status", "live")
    .eq("offline", false)
    .not("html", "is", null)
    .is("pending_html", null)
    .lt("last_refreshed_at", cutoff)
    .order("last_refreshed_at", { ascending: true })
    .limit(1000);
  // Covered by the owner's plan, or by the agency that pays for the site.
  const ids = (waiting ?? [])
    .filter((s) => hasActivePlan((s.payer ?? s.owner) as unknown as ProfileBilling))
    .slice(0, BATCH)
    .map((s) => s.id as string);
  const { data: due } = await db
    .from("sites")
    .select("*, owner:profiles!sites_owner_id_fkey!inner(email, agent_name, plan, plan_status, plan_expires_at), payer:profiles!sites_billed_to_fkey(plan, plan_status, plan_expires_at)")
    .in("id", ids);

  const results: { id: string; ok: boolean; error?: string }[] = [];
  await Promise.all((due ?? []).map(async (site) => {
    try {
      const payer = site.payer ?? site.owner;
      const redesign = !!getPlan(payer.plan ?? "")?.quarterlyRedesign && nextRedesignAt(site) <= new Date();
      const kind = redesign ? "redesign" : "refresh";
      // Monthly refreshes are part of every plan; their AI cost is logged like everything else.
      const html = await withMeter({ userId: site.billed_to ?? site.owner_id, siteId: site.id, kind }, async () =>
        refreshSite(site.owner.agent_name, siteBrief(site, await loadMedia(site.id)), site.html, site.refresh_notes || undefined, kind),
      );
      const now = new Date().toISOString();
      await db
        .from("sites")
        .update({ pending_html: html, pending_kind: kind, pending_created_at: now, last_refreshed_at: now, refresh_notes: "", refresh_approved_at: null, ...(redesign ? { last_redesigned_at: now } : {}) })
        .eq("id", site.id)
        .is("pending_html", null); // the owner may have made a draft of their own meanwhile
      const email = site.owner.email as string | null;
      if (email) {
        const link = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/dashboard/sites/${site.id}`;
        await sendEmail(
          email,
          redesign ? `${site.name}: your quarterly redesign is ready to review` : `${site.name}: your monthly refresh is ready to review`,
          `<p>${escapeHtml(site.owner.agent_name)}, your Webster AI agent, has prepared ${redesign ? "this quarter's brand-new design" : "this month's refresh"} of <strong>${escapeHtml(site.name)}</strong>.</p><p>Nothing changes on your live site until you approve it.</p><p><a href="${link}">Review and publish</a></p>`,
        );
      }
      // Agencies that kept access hear about it too, so they can call the client and walk them through it.
      const { data: helpers } = await db.from("site_collaborators").select("profiles!site_collaborators_user_id_fkey(email)").eq("site_id", site.id);
      for (const h of helpers ?? []) {
        const helperEmail = (h.profiles as unknown as { email: string | null } | null)?.email;
        if (helperEmail) {
          await sendEmail(
            helperEmail,
            `${site.name}: this month's refresh is ready, a good time to check in`,
            `<p>The monthly refresh for your client <strong>${escapeHtml(site.name)}</strong> is ready. It's a good moment to call them, show them what's new and ask if they want anything else changed.</p><p><a href="${process.env.NEXT_PUBLIC_APP_URL ?? ""}/dashboard/clients">Open your clients</a></p>`,
          );
        }
      }
      results.push({ id: site.id, ok: true });
    } catch (err) {
      results.push({ id: site.id, ok: false, error: err instanceof Error ? err.message : "failed" });
      await reportError(err, { kind: "monthly-refresh" });
      // Try this one again tomorrow instead of every hour, so it doesn't hold up the others.
      await db.from("sites").update({ last_refreshed_at: new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString() }).eq("id", site.id);
    }
  }));

  return NextResponse.json({ refreshed: results });
}
