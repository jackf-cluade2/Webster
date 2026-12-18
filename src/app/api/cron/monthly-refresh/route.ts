import { NextResponse } from "next/server";
import { refreshSite } from "@/lib/agent";
import { hasActivePlan } from "@/lib/billing";
import { createServiceClient } from "@/lib/supabase/server";

export const maxDuration = 800;

// Runs daily (see vercel.json). Refreshes every live site that hasn't been refreshed
// in 30 days and whose owner still has an active plan. A few sites per run keeps it
// inside the time limit; the rest are picked up the next day.
const BATCH = 5;

export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createServiceClient();
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: sites } = await db
    .from("sites")
    .select("*, profiles!inner(agent_name, plan, plan_status, plan_expires_at)")
    .eq("status", "live")
    .not("html", "is", null)
    .lt("last_refreshed_at", cutoff)
    .order("last_refreshed_at", { ascending: true })
    .limit(BATCH * 3);

  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const site of (sites ?? []).filter((s) => hasActivePlan(s.profiles)).slice(0, BATCH)) {
    try {
      const html = await refreshSite(
        site.profiles.agent_name,
        { businessName: site.name, industry: site.industry, description: site.description, goals: site.goals, style: site.style },
        site.html,
      );
      const now = new Date().toISOString();
      await db.from("sites").update({ html, updated_at: now, last_refreshed_at: now }).eq("id", site.id);
      await db.from("site_versions").insert({ site_id: site.id, html, reason: "refresh" });
      results.push({ id: site.id, ok: true });
    } catch (err) {
      results.push({ id: site.id, ok: false, error: err instanceof Error ? err.message : "failed" });
    }
  }

  return NextResponse.json({ refreshed: results });
}
