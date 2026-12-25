"use server";
import { redirect } from "next/navigation";
import { hasActivePlan, siteLimitFor } from "@/lib/billing";
import { attachDomain, detachDomain, isValidDomain, isWebsterDomain, slugify } from "@/lib/domains";
import { getPlan } from "@/lib/plans";
import { changesFromHtml } from "@/lib/agent";
import { BRAND_FIELDS, stripChangesNote } from "@/lib/brand";
import { isWebLink, tidyPhone } from "@/lib/contact-bar";
import { canBuild, siteRole, sitesCountedFor } from "@/lib/access";
import { createTransfers, handoverOptions, validEmail } from "@/lib/transfers";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { loadMedia, removeMediaFiles } from "@/lib/media";
import { applyEdits, pageHash, parseEdits } from "@/lib/page-edit";
import { PAGE_OPTIONS, joinBundle, parseBundle } from "@/lib/pages";
import { readSeo } from "@/lib/seo";
import { UNDO_NOTE } from "@/lib/site-status";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!profile) redirect("/login");
  return { supabase, user, profile };
}

/** Owner-only actions: delete, domains, handover. */
async function ownedSite(siteId: string) {
  const ctx = await requireUser();
  const found = await siteRole(ctx.user.id, siteId);
  if (!found || found.role !== "owner") redirect("/dashboard");
  return { ...ctx, site: found.site };
}

/** Actions the owner or a collaborator (e.g. the agency that kept access) may take. */
async function workableSite(siteId: string) {
  const ctx = await requireUser();
  const found = await siteRole(ctx.user.id, siteId);
  if (!found) redirect("/dashboard");
  return { ...ctx, site: found.site };
}

const back = (id: string, q: string) => redirect(`/dashboard/sites/${id}?${q}`);

export async function createSite(formData: FormData) {
  const { user, profile } = await requireUser();
  if (!hasActivePlan(profile)) redirect("/pricing");

  const limit = siteLimitFor(profile);
  const count = await sitesCountedFor(user.id);
  if (limit !== null && count >= limit) {
    const x = getPlan(profile.plan ?? "")?.extraSites;
    const more = x
      ? `Your plan includes ${limit} active sites. Add more on the Billing page: ${x.blockSize === 1 ? `$${x.price} a month per extra site` : `$${x.price} a month per ${x.blockSize} extra sites`}.`
      : `Your plan allows ${limit} sites. Upgrade for more.`;
    redirect(`/dashboard/new?error=${encodeURIComponent(more)}`);
  }

  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) redirect(`/dashboard/new?error=${encodeURIComponent("Give your site a name.")}`);

  // The form checks these too; one that still isn't right is left out rather than losing everything typed.
  const phone = tidyPhone(String(formData.get("phone") ?? ""));
  const review = String(formData.get("google_review_url") ?? "").trim().slice(0, 1000);

  const { data: site, error } = await createServiceClient()
    .from("sites")
    .insert({
      brand_kit: { ...(phone ? { phone } : {}), ...(isWebLink(review) ? { google_review_url: review } : {}) },
      owner_id: user.id,
      name,
      slug: slugify(name),
      industry: String(formData.get("industry") ?? "").slice(0, 80),
      description: String(formData.get("description") ?? "").slice(0, 2000),
      goals: String(formData.get("goals") ?? "").slice(0, 1000),
      style: String(formData.get("style") ?? "").slice(0, 500),
      pages: [...new Set(formData.getAll("pages").map(String))].filter((p) => PAGE_OPTIONS.some((o) => o.id === p && o.id !== "shop" && o.id !== "book")),
    })
    .select("id")
    .single();
  if (error || !site) redirect(`/dashboard/new?error=${encodeURIComponent(error?.message ?? "Could not create site")}`);
  redirect(`/dashboard/sites/${site.id}?new=1`);
}

export async function deleteSite(formData: FormData) {
  const { site } = await ownedSite(String(formData.get("site_id")));
  if (site.custom_domain) await detachDomain(site.custom_domain);
  const { data: media } = await createServiceClient().from("site_media").select("path").eq("site_id", site.id);
  await createServiceClient().from("sites").delete().eq("id", site.id);
  await removeMediaFiles((media ?? []).map((m) => m.path));
  redirect("/dashboard");
}

export async function restoreVersion(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  const db = createServiceClient();
  const { data: version } = await db
    .from("site_versions")
    .select("html, created_at")
    .eq("id", String(formData.get("version_id")))
    .eq("site_id", site.id)
    .single();
  if (!version) back(site.id, "error=Version+not+found");
  await db.from("sites").update({ html: version!.html, status: "live", updated_at: new Date().toISOString() }).eq("id", site.id);
  await db.from("site_versions").insert({ site_id: site.id, html: version!.html, reason: "edit", note: `Restored the version from ${new Date(version!.created_at).toLocaleDateString("en-US", { dateStyle: "medium" })}` });
  back(site.id, "saved=restored");
}

/** One click back to how the site was before its last change. Pressing it again brings that change back. */
export async function undoLastChange(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  const db = createServiceClient();
  const { data: versions } = await db.from("site_versions").select("html, note").eq("site_id", site.id).order("created_at", { ascending: false }).limit(2);
  if (!versions || versions.length < 2) back(site.id, `error=${encodeURIComponent("There's nothing to undo yet.")}`);
  const redo = versions![0].note === UNDO_NOTE;
  await db.from("sites").update({ html: versions![1].html, status: "live", updated_at: new Date().toISOString() }).eq("id", site.id);
  await db.from("site_versions").insert({ site_id: site.id, html: versions![1].html, reason: "edit", note: redo ? "Brought the last change back" : UNDO_NOTE });
  back(site.id, redo ? "saved=redone" : "saved=undone");
}

export async function publishRefresh(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  if (!site.pending_html) back(site.id, "");
  const db = createServiceClient();
  const now = new Date().toISOString();
  const html = stripChangesNote(site.pending_html);
  const kind = site.pending_kind as "refresh" | "redesign" | "edit";
  await db.from("sites").update({ html, pending_html: null, pending_kind: "refresh", pending_created_at: null, updated_at: now }).eq("id", site.id);
  await db.from("site_versions").insert({ site_id: site.id, html, reason: kind, note: changesFromHtml(site.pending_html).join(" | ") || { redesign: "Quarterly redesign", refresh: "Monthly refresh", edit: "Your changes" }[kind] });
  back(site.id, { redesign: "saved=redesign-published", refresh: "saved=published", edit: "saved=draft-published" }[kind]);
}

export async function discardRefresh(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  await createServiceClient().from("sites").update({ pending_html: null, pending_kind: "refresh", pending_created_at: null }).eq("id", site.id);
  back(site.id, site.pending_kind === "edit" ? "saved=draft-discarded" : "saved=discarded");
}

export async function setCustomDomain(formData: FormData) {
  const { profile: me, site } = await ownedSite(String(formData.get("site_id")));
  // The plan that covers this site: the owner's, or the agency's if they pay for it.
  const { data: payer } = site.billed_to
    ? await createServiceClient().from("profiles").select("*").eq("id", site.billed_to).single()
    : { data: me };
  const profile = payer ?? me;
  const plan = getPlan(profile.plan ?? "");
  if (!hasActivePlan(profile) || !plan || plan.id === "standard") {
    back(site.id, `error=${encodeURIComponent("Custom domains come with Advanced and up.")}`);
  }
  const domain = String(formData.get("domain") ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  if (!isValidDomain(domain)) back(site.id, `error=${encodeURIComponent("That doesn't look like a domain, e.g. mybakery.com")}`);

  if (isWebsterDomain(domain)) back(site.id, `error=${encodeURIComponent("That's Webster's own address. Enter a domain you own, e.g. mybakery.com")}`);

  // Check that it's free before touching anything, so a mistake never disconnects the domain the site already has.
  const db = createServiceClient();
  const { data: used } = await db.from("sites").select("id").eq("custom_domain", domain).neq("id", site.id).maybeSingle();
  if (used) back(site.id, `error=${encodeURIComponent("That domain is already used by another site.")}`);
  const result = await attachDomain(domain);
  if (!result.ok) back(site.id, `error=${encodeURIComponent(result.error)}`);
  if (site.custom_domain && site.custom_domain !== domain) await detachDomain(site.custom_domain);
  const { error } = await db.from("sites").update({ custom_domain: domain }).eq("id", site.id);
  if (error) back(site.id, `error=${encodeURIComponent("That domain is already used by another site.")}`);
  back(site.id, "saved=domain");
}

export async function removeCustomDomain(formData: FormData) {
  const { site } = await ownedSite(String(formData.get("site_id")));
  if (site.custom_domain) await detachDomain(site.custom_domain);
  await createServiceClient().from("sites").update({ custom_domain: null }).eq("id", site.id);
  back(site.id, "saved=domain");
}

export async function startTransfer(formData: FormData) {
  const { user, profile, site } = await ownedSite(String(formData.get("site_id")));
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!validEmail(email)) back(site.id, `error=${encodeURIComponent("Enter your client's email.")}`);
  if (email === (profile.email ?? "").toLowerCase()) back(site.id, `error=${encodeURIComponent("That's your own email.")}`);
  const opts = handoverOptions(formData);
  if (opts.billing === "sender" && !hasActivePlan(profile)) back(site.id, `error=${encodeURIComponent("You need an active plan to keep paying for client sites.")}`);
  const { sent, links } = await createTransfers({
    fromUser: user.id,
    fromEmail: profile.email ?? "Your web designer",
    sites: [{ id: site.id, name: site.name }],
    toEmail: email,
    message: String(formData.get("message") ?? "").trim().slice(0, 1000),
    ...opts,
  });
  back(site.id, sent ? "saved=transfer" : `saved=transfer&link=${encodeURIComponent(links[0])}`);
}

export async function cancelTransfer(formData: FormData) {
  const { site } = await ownedSite(String(formData.get("site_id")));
  await createServiceClient().from("site_transfers").update({ status: "canceled" }).eq("site_id", site.id).eq("status", "pending");
  back(site.id, "saved=transfer-canceled");
}

/** What the business does, in the owner's words. The agent reads it on every build, refresh and request. */
export async function saveDetails(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  const text = (key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);
  const name = text("name", 80);
  if (!name) back(site.id, `error=${encodeURIComponent("Give your site a name.")}#details`);
  await createServiceClient()
    .from("sites")
    .update({ name, industry: text("industry", 80), description: text("description", 2000), goals: text("goals", 1000), style: text("style", 500) })
    .eq("id", site.id);
  back(site.id, "saved=details#details");
}

/** Saves the site's brand kit. The agent reads it on every build, refresh and skill request. */
export async function saveBrandKit(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  const kit: Record<string, string> = {};
  for (const f of BRAND_FIELDS) {
    const v = String(formData.get(f.key) ?? "").trim().slice(0, 1000);
    if (!v) continue;
    if ((f.key === "logo_url" || f.key === "google_review_url") && !isWebLink(v)) {
      back(site.id, `error=${encodeURIComponent(`${f.label} must be a link starting with https://`)}#brand-kit`);
    }
    if (f.key === "phone" && !tidyPhone(v)) back(site.id, `error=${encodeURIComponent("That phone number doesn't look right. Use digits, like (512) 555-0142.")}#brand-kit`);
    kit[f.key] = v;
  }
  await createServiceClient().from("sites").update({ brand_kit: kit }).eq("id", site.id);
  back(site.id, "saved=brand#brand-kit");
}

/** From the monthly report: approve next month's refresh, with optional wishes for it. */
export async function approveNextRefresh(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  const notes = String(formData.get("wishes") ?? "").trim().slice(0, 2000);
  await createServiceClient().from("sites").update({ refresh_notes: notes, refresh_approved_at: new Date().toISOString() }).eq("id", site.id);
  back(site.id, "saved=next-refresh#next-refresh");
}

/** Which pages the site has besides Home. The agent adds or removes them on the next update. */
export async function savePages(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  const allowed = new Set(PAGE_OPTIONS.filter((p) => p.id !== "shop" && p.id !== "book").map((p) => p.id));
  const pages = formData.getAll("pages").map(String).filter((p) => allowed.has(p));
  await createServiceClient().from("sites").update({ pages: [...new Set(pages)] }).eq("id", site.id);
  back(site.id, "saved=pages#pages");
}

/** Renames what a photo shows, so the agent puts it in the right place. */
export async function saveMediaLabel(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  const label = String(formData.get("label") ?? "").trim().slice(0, 200);
  await createServiceClient().from("site_media").update({ label }).eq("id", String(formData.get("media_id"))).eq("site_id", site.id);
  back(site.id, "saved=photo#photos");
}

export async function deleteMedia(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  const db = createServiceClient();
  const { data: m } = await db.from("site_media").select("id, path, url, kind").eq("id", String(formData.get("media_id"))).eq("site_id", site.id).maybeSingle();
  if (m) {
    await db.from("site_media").delete().eq("id", m.id);
    await removeMediaFiles([m.path]);
    const kit = (site.brand_kit ?? {}) as Record<string, string>;
    if (kit.logo_url === m.url) {
      delete kit.logo_url;
      await db.from("sites").update({ brand_kit: kit }).eq("id", site.id);
    }
  }
  back(site.id, "saved=photo-removed#photos");
}

/** Words, links and pictures the owner changed by clicking them on the preview. No AI involved. */
export async function savePageEdits(formData: FormData) {
  const { site, profile } = await workableSite(String(formData.get("site_id")));
  const page = String(formData.get("page") ?? "/");
  const fail = (message: string) => back(site.id, `page=${encodeURIComponent(page)}&error=${encodeURIComponent(message)}#preview`);
  if (!(await canBuild(site as { owner_id: string; billed_to: string | null }, profile))) fail("Pick a plan to update your site.");
  if (site.status === "building") fail("Your agent is working on this site right now. Try again when it's done.");
  const draft = site.pending_kind === "edit" && !!site.pending_html;
  const pages = parseBundle(draft ? site.pending_html : site.html);
  const target = pages.find((p) => p.path === page);
  if (!target || pageHash(target.html) !== formData.get("version")) fail("The site changed while you were editing, so nothing was saved. Please make your change again.");
  const media = await loadMedia(site.id);
  const result = applyEdits(target!.html, parseEdits(formData.get("edits")), new Set(media.map((m) => m.url)));
  if ("error" in result) return fail(result.error);
  if (!result.notes.length) return back(site.id, `page=${encodeURIComponent(page)}#preview`);
  const html = joinBundle(pages.map((p) => (p === target ? { ...p, html: result.html } : p)));
  const db = createServiceClient();
  if (draft) {
    await db.from("sites").update({ pending_html: html }).eq("id", site.id).eq("pending_html", site.pending_html);
  } else {
    await db.from("sites").update({ html, updated_at: new Date().toISOString() }).eq("id", site.id);
    await db.from("site_versions").insert({ site_id: site.id, html, reason: "edit", note: result.notes.slice(0, 8).join(" | ") });
  }
  back(site.id, `saved=${draft ? "draft-edited" : "words"}&page=${encodeURIComponent(page)}#preview`);
}

/** How the site looks on Google and when its link is shared. */
export async function saveSeo(formData: FormData) {
  const { site } = await workableSite(String(formData.get("site_id")));
  const image = String(formData.get("image") ?? "");
  const known = image && (await loadMedia(site.id)).some((m) => m.url === image);
  const seo = readSeo({ title: formData.get("title"), description: formData.get("description"), image: known ? image : "", hidden: formData.get("hidden") === "1" });
  await createServiceClient().from("sites").update({ seo }).eq("id", site.id);
  back(site.id, "saved=seo#google");
}

/** Takes the site offline, or puts it back. Nothing is deleted. */
export async function setOffline(formData: FormData) {
  const { site } = await ownedSite(String(formData.get("site_id")));
  const offline = formData.get("offline") === "1";
  await createServiceClient().from("sites").update({ offline }).eq("id", site.id);
  back(site.id, offline ? "saved=offline" : "saved=online");
}
