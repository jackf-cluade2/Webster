"use server";
import { withMeter } from "@/lib/ai-meter";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { buildPreviewFromWebsite, friendlyAgentError } from "@/lib/agent";
import { sitesCountedFor } from "@/lib/access";
import { hasActivePlan, siteLimitFor } from "@/lib/billing";
import { slugify } from "@/lib/domains";
import { getPlan } from "@/lib/plans";
import { extractFacts, fetchPage, PreviewError } from "@/lib/preview";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const ANON_PER_DAY = 2;
/** Free previews a day for everyone without an account together, so a flood of visitors can't run up the AI bill. */
const ANON_TOTAL_PER_DAY = Number(process.env.FREE_PREVIEWS_PER_DAY) || 100;

/** Builds a free redesign preview from any public website address. */
export async function createPreview(formData: FormData) {
  const from = formData.get("from") === "clients" ? "/dashboard/clients" : "/preview";
  const fail = (msg: string) => redirect(`${from}?error=${encodeURIComponent(msg)}#preview`);
  const raw = String(formData.get("url") ?? "");

  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  const db = createServiceClient();
  const ip = ((await headers()).get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  // Daily limits: by plan for signed-in customers, by network address for everyone else.
  let limit = ANON_PER_DAY;
  if (user) {
    const { data: profile } = await db.from("profiles").select("plan, plan_status, plan_expires_at").eq("id", user.id).single();
    if (profile && hasActivePlan(profile)) limit = getPlan(profile.plan ?? "")?.previewsPerDay ?? ANON_PER_DAY;
  }
  const { count } = user
    ? await db.from("previews").select("id", { count: "exact", head: true }).eq("created_by", user.id).gte("created_at", since)
    : await db.from("previews").select("id", { count: "exact", head: true }).eq("ip", ip).is("created_by", null).gte("created_at", since);
  if ((count ?? 0) >= limit) {
    fail(user ? `You've made ${limit} previews today. More tomorrow, or upgrade for more.` : "You've used today's free previews. Sign up to make more.");
  }

  if (!user) {
    const { count: total } = await db.from("previews").select("id", { count: "exact", head: true }).is("created_by", null).gte("created_at", since);
    if ((total ?? 0) >= ANON_TOTAL_PER_DAY) fail("Free previews are used up for today. Create an account to make yours now, or come back tomorrow.");
  }

  let page: { url: string; html: string };
  try {
    page = await fetchPage(raw);
  } catch (err) {
    fail(err instanceof PreviewError ? err.message : "We couldn't read that website. Try again in a minute.");
  }
  const facts = extractFacts(page!.html);
  if (facts.summary.length < 120) fail("We couldn't find enough on that page to work with. Try the business's main web address.");

  const { data: row } = await db
    .from("previews")
    .insert({ source_url: page!.url, business_name: facts.name, summary: facts.summary, source_html: page!.html.slice(0, 500_000), created_by: user?.id ?? null, ip })
    .select("id, token")
    .single();

  try {
    const html = await withMeter({ userId: user?.id ?? null, kind: "preview" }, () =>
      buildPreviewFromWebsite({ url: page!.url, title: facts.name, text: facts.summary }),
    );
    await db.from("previews").update({ html, status: "ready" }).eq("id", row!.id);
  } catch (err) {
    console.error("Preview failed", err);
    await db.from("previews").update({ status: "error" }).eq("id", row!.id);
    fail(friendlyAgentError(err));
  }
  redirect(`/preview/${row!.token}`);
}

/** Turns a preview into one of your sites, keeping the business details it found. */
export async function claimPreview(formData: FormData) {
  const token = String(formData.get("token"));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?mode=signup&next=/preview/${token}`);
  const db = createServiceClient();
  const [{ data: p }, { data: profile }] = await Promise.all([
    db.from("previews").select("*").eq("token", token).maybeSingle(),
    db.from("profiles").select("*").eq("id", user.id).single(),
  ]);
  if (!p?.html) redirect(`/preview/${token}`);
  if (!profile || !hasActivePlan(profile)) redirect(`/pricing?claim=${encodeURIComponent(token)}`);
  const limit = siteLimitFor(profile);
  if (limit !== null && (await sitesCountedFor(user.id)) >= limit) {
    redirect(`/preview/${token}?error=${encodeURIComponent(`Your plan allows ${limit} sites. Upgrade for more.`)}`);
  }
  if (p.claimed_site_id) redirect(`/dashboard/sites/${p.claimed_site_id}`);

  const name = p.business_name || new URL(p.source_url).hostname;
  const now = new Date().toISOString();
  const { data: site } = await db
    .from("sites")
    .insert({
      owner_id: user.id,
      name,
      slug: slugify(name),
      description: `Rebuilt from ${p.source_url}.\n\n${p.summary.slice(0, 1800)}`,
      html: p.html,
      status: "live",
      last_refreshed_at: now,
    })
    .select("id")
    .single();
  await db.from("site_versions").insert({ site_id: site!.id, html: p.html, reason: "build" });
  await db.from("previews").update({ claimed_site_id: site!.id }).eq("id", p.id);
  redirect(`/dashboard/sites/${site!.id}?saved=claimed`);
}
