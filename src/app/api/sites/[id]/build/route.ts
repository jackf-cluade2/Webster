import { NextResponse } from "next/server";
import { buildSite, changesFromHtml, friendlyAgentError, refreshSite } from "@/lib/agent";
import { withMeter } from "@/lib/ai-meter";
import { siteBrief, stripChangesNote } from "@/lib/brand";
import { loadMedia } from "@/lib/media";
import { PAGE_OPTIONS } from "@/lib/pages";
import { orderPictures } from "@/lib/pictures";
import { parsePins, pinsSummary, pinsToNotes } from "@/lib/pins";
import { redesignDue, type SiteLike } from "@/lib/redesign";
import { BUILD_LIMIT_MS } from "@/lib/site-status";
import { canBuild, siteRole } from "@/lib/access";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// Building a site can take a few minutes.
export const maxDuration = 800;

// POST /api/sites/:id/build  (optional form fields: notes, pins, mode=edit|customize|redesign)
// First build if the site has no HTML yet, otherwise the owner's changes go live at once:
// mode=edit (the default, "Update anytime") changes small details and keeps the design; mode=customize reworks the whole look.
// pins are comments the owner pinned on exact spots of the preview; they are added to the notes for the agent.
// review=1 ("Show me first") puts the result in a draft instead, and later requests keep working on that draft until it's published.
// mode=redesign prepares this quarter's redesign as a draft the owner reviews before it goes live.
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
  const media = await loadMedia(id);
  const brief = siteBrief(site, media);
  const db = createServiceClient();

  if (form?.get("mode") === "redesign") {
    const back = (q: string) => NextResponse.redirect(new URL(`/dashboard/sites/${id}?${q}#refresh`, request.url), 303);
    if (!site.html) return back("error=" + encodeURIComponent("Build the site first."));
    if (!(await redesignDue(site as SiteLike))) return back("error=" + encodeURIComponent("This quarter's redesign isn't available for this site yet."));
    try {
      const html = await withMeter({ userId: site.billed_to ?? site.owner_id, siteId: id, kind: "redesign" }, () =>
        refreshSite(profile.agent_name, brief, site.html, notes || site.refresh_notes || undefined, "redesign"),
      );
      const now = new Date().toISOString();
      await db.from("sites").update({ pending_html: html, pending_kind: "redesign", pending_created_at: now, last_redesigned_at: now }).eq("id", id);
      return back("saved=redesign");
    } catch (err) {
      console.error("Redesign failed", id, err);
      return back("error=" + encodeURIComponent(friendlyAgentError(err)));
    }
  }

  const customize = form?.get("mode") === "customize";
  const pins = parsePins(form?.get("pins"));
  const pageName = (p: string) => (p === "/" ? "Home" : PAGE_OPTIONS.find((o) => o.path === p)?.label ?? p.slice(1));
  const agentNotes = [notes, pinsToNotes(pins, pageName)].filter(Boolean).join("\n\n");
  const reason = !site.html ? "build" : customize ? "customize" : "edit";
  const draft: string | null = site.pending_kind === "edit" ? site.pending_html : null;
  const review = !!site.html && (!!draft || form?.get("review") === "1");
  if (review && !draft && site.pending_html) {
    const message = "There's already a new version waiting. Publish it or keep your current site first.";
    return NextResponse.redirect(new URL(`/dashboard/sites/${id}?error=${encodeURIComponent(message)}#refresh`, request.url), 303);
  }
  const current: string | null = draft ? stripChangesNote(draft) : site.html;

  // One update at a time: a second one would start from the old version and undo the first. One that was cut off doesn't count.
  const cutOff = new Date(Date.now() - BUILD_LIMIT_MS).toISOString();
  const { data: claimed } = await db
    .from("sites")
    .update({ status: "building", building_since: new Date().toISOString() })
    .eq("id", id)
    .or(`status.neq.building,building_since.is.null,building_since.lt.${cutOff}`)
    .select("id");
  if (!claimed?.length) {
    const message = `${profile.agent_name} is already working on this site. Try again when that's done.`;
    return NextResponse.redirect(new URL(`/dashboard/sites/${id}?error=${encodeURIComponent(message)}`, request.url), 303);
  }

  try {
    const raw = await withMeter({ userId: site.billed_to ?? site.owner_id, siteId: id, kind: reason }, async () => {
      if (current) return refreshSite(profile.agent_name, brief, current, agentNotes, customize ? "customize" : "edit");
      const pictures = await orderPictures(id, brief, media.filter((m) => m.kind === "photo").length);
      const built = await buildSite(profile.agent_name, pictures ? siteBrief(site, [...media, ...pictures.media]) : brief);
      return pictures ? pictures.finish(built) : built;
    });
    if (review) {
      await db.from("sites").update({ status: "live", building_since: null, pending_html: raw, pending_kind: "edit", pending_created_at: new Date().toISOString() }).eq("id", id);
      return NextResponse.redirect(new URL(`/dashboard/sites/${id}?saved=draft`, request.url), 303);
    }
    const changes = changesFromHtml(raw);
    const html = stripChangesNote(raw);
    const now = new Date().toISOString();
    await db.from("sites").update({ html, status: "live", building_since: null, updated_at: now, last_refreshed_at: now }).eq("id", id);
    await db.from("site_versions").insert({ site_id: id, html, reason, note: site.html ? [notes && `You asked: ${notes.replace(/\s+/g, " ").slice(0, 120)}`, ...pinsSummary(pins), ...changes].filter(Boolean).join(" | ") : changes.join(" | ") || "First version of the site" });
  } catch (err) {
    await db.from("sites").update({ status: site.html ? "live" : "error", building_since: null }).eq("id", id);
    console.error("Agent build failed", id, err);
    const message = friendlyAgentError(err);
    return NextResponse.redirect(new URL(`/dashboard/sites/${id}?error=${encodeURIComponent(message)}`, request.url), 303);
  }

  return NextResponse.redirect(new URL(`/dashboard/sites/${id}${site.html ? "?saved=updated" : ""}`, request.url), 303);
}
