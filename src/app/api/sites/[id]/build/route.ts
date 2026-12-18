import { NextResponse } from "next/server";
import { buildSite, friendlyAgentError, refreshSite } from "@/lib/agent";
import { canBuild, siteRole } from "@/lib/access";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// Building a site can take a few minutes.
export const maxDuration = 800;

// POST /api/sites/:id/build  (optional form field: notes)
// First build if the site has no HTML yet, otherwise a refresh with the owner's notes.
export async function POST(request: Request, ctx: RouteContext<"/api/sites/[id]/build">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });

  const [{ data: profile }, found] = await Promise.all([
    supabase.from("profiles").select("agent_name, plan, plan_status, plan_expires_at").eq("id", user.id).single(),
    siteRole(user.id, id),
  ]);
  if (!found) return NextResponse.json({ error: "Site not found" }, { status: 404 });
  const site = found.site;
  // The worker's own plan, or the plan of whoever pays for this site (owner or agency), covers the build.
  if (!profile || !(await canBuild(site as { owner_id: string; billed_to: string | null }, profile))) {
    return NextResponse.json({ error: "Pick a plan to build sites" }, { status: 402 });
  }

  const form = await request.formData().catch(() => null);
  const notes = form ? String(form.get("notes") ?? "").slice(0, 2000) : "";
  const brief = {
    businessName: site.name,
    industry: site.industry,
    description: site.description,
    goals: site.goals,
    style: site.style,
  };

  const db = createServiceClient();
  await db.from("sites").update({ status: "building" }).eq("id", id);

  try {
    const html = site.html
      ? await refreshSite(profile.agent_name, brief, site.html, notes)
      : await buildSite(profile.agent_name, brief);
    const now = new Date().toISOString();
    await db.from("sites").update({ html, status: "live", updated_at: now, last_refreshed_at: now }).eq("id", id);
    await db.from("site_versions").insert({ site_id: id, html, reason: site.html ? "edit" : "build" });
  } catch (err) {
    await db.from("sites").update({ status: site.html ? "live" : "error" }).eq("id", id);
    console.error("Agent build failed", id, err);
    const message = friendlyAgentError(err);
    return NextResponse.redirect(new URL(`/dashboard/sites/${id}?error=${encodeURIComponent(message)}`, request.url), 303);
  }

  return NextResponse.redirect(new URL(`/dashboard/sites/${id}`, request.url), 303);
}
