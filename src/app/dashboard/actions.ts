"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { validateAgentName } from "@/lib/agent-name";
import { hasActivePlan, siteLimitFor } from "@/lib/billing";
import { attachDomain, detachDomain, isValidDomain, slugify } from "@/lib/domains";
import { escapeHtml, sendEmail } from "@/lib/email";
import { getPlan } from "@/lib/plans";
import { createClient, createServiceClient } from "@/lib/supabase/server";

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

async function ownedSite(siteId: string) {
  const ctx = await requireUser();
  const { data: site } = await ctx.supabase.from("sites").select("*").eq("id", siteId).single();
  if (!site) redirect("/dashboard");
  return { ...ctx, site };
}

const back = (id: string, q: string) => redirect(`/dashboard/sites/${id}?${q}`);

export async function renameAgent(formData: FormData) {
  const { supabase, user } = await requireUser();
  const result = validateAgentName(String(formData.get("agent_name") ?? ""));
  if (!result.ok) redirect(`/dashboard?error=${encodeURIComponent(result.error)}`);
  await supabase.from("profiles").update({ agent_name: result.name }).eq("id", user.id);
  revalidatePath("/dashboard");
  redirect("/dashboard?saved=agent");
}

export async function createSite(formData: FormData) {
  const { supabase, user, profile } = await requireUser();
  if (!hasActivePlan(profile)) redirect("/pricing");

  const limit = siteLimitFor(profile);
  const { count } = await supabase.from("sites").select("id", { count: "exact", head: true }).eq("owner_id", user.id);
  if (limit !== null && (count ?? 0) >= limit) {
    redirect(`/dashboard?error=${encodeURIComponent(`Your plan allows ${limit} sites. Upgrade for more.`)}`);
  }

  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) redirect(`/dashboard?error=${encodeURIComponent("Give your site a name.")}`);

  const { data: site, error } = await supabase
    .from("sites")
    .insert({
      owner_id: user.id,
      name,
      slug: slugify(name),
      industry: String(formData.get("industry") ?? "").slice(0, 80),
      description: String(formData.get("description") ?? "").slice(0, 2000),
      goals: String(formData.get("goals") ?? "").slice(0, 1000),
      style: String(formData.get("style") ?? "").slice(0, 500),
    })
    .select("id")
    .single();
  if (error || !site) redirect(`/dashboard?error=${encodeURIComponent(error?.message ?? "Could not create site")}`);
  redirect(`/dashboard/sites/${site.id}?new=1`);
}

export async function deleteSite(formData: FormData) {
  const { supabase, site } = await ownedSite(String(formData.get("site_id")));
  if (site.custom_domain) await detachDomain(site.custom_domain);
  await supabase.from("sites").delete().eq("id", site.id);
  redirect("/dashboard");
}

export async function restoreVersion(formData: FormData) {
  const { site } = await ownedSite(String(formData.get("site_id")));
  const db = createServiceClient();
  const { data: version } = await db
    .from("site_versions")
    .select("html")
    .eq("id", String(formData.get("version_id")))
    .eq("site_id", site.id)
    .single();
  if (!version) back(site.id, "error=Version+not+found");
  await db.from("sites").update({ html: version!.html, status: "live", updated_at: new Date().toISOString() }).eq("id", site.id);
  await db.from("site_versions").insert({ site_id: site.id, html: version!.html, reason: "edit" });
  back(site.id, "saved=restored");
}

export async function publishRefresh(formData: FormData) {
  const { site } = await ownedSite(String(formData.get("site_id")));
  if (!site.pending_html) back(site.id, "");
  const db = createServiceClient();
  const now = new Date().toISOString();
  await db.from("sites").update({ html: site.pending_html, pending_html: null, pending_created_at: null, updated_at: now }).eq("id", site.id);
  await db.from("site_versions").insert({ site_id: site.id, html: site.pending_html, reason: "refresh" });
  back(site.id, "saved=published");
}

export async function discardRefresh(formData: FormData) {
  const { site } = await ownedSite(String(formData.get("site_id")));
  await createServiceClient().from("sites").update({ pending_html: null, pending_created_at: null }).eq("id", site.id);
  back(site.id, "saved=discarded");
}

export async function setCustomDomain(formData: FormData) {
  const { profile, site } = await ownedSite(String(formData.get("site_id")));
  const plan = getPlan(profile.plan ?? "");
  if (!hasActivePlan(profile) || !plan || plan.id === "standard") {
    back(site.id, `error=${encodeURIComponent("Custom domains come with Advanced and up.")}`);
  }
  const domain = String(formData.get("domain") ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  if (!isValidDomain(domain)) back(site.id, `error=${encodeURIComponent("That doesn't look like a domain, e.g. mybakery.com")}`);

  const result = await attachDomain(domain);
  if (!result.ok) back(site.id, `error=${encodeURIComponent(result.error)}`);
  const db = createServiceClient();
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
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back(site.id, `error=${encodeURIComponent("Enter your client's email.")}`);
  if (email === (profile.email ?? "").toLowerCase()) back(site.id, `error=${encodeURIComponent("That's your own email.")}`);

  const db = createServiceClient();
  await db.from("site_transfers").update({ status: "canceled" }).eq("site_id", site.id).eq("status", "pending");
  const { data: transfer } = await db
    .from("site_transfers")
    .insert({ site_id: site.id, from_owner: user.id, to_email: email })
    .select("token")
    .single();

  const link = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/transfer/${transfer!.token}`;
  const sent = await sendEmail(
    email,
    `${site.name} is ready for you to take over`,
    `<p>Hi,</p><p>${escapeHtml(profile.email ?? "Your web designer")} is handing the website <strong>${escapeHtml(site.name)}</strong> over to you on Webster. It's free.</p><p><a href="${link}">Accept ownership</a></p><p>Sign in or create a Webster account with this email address to accept.</p>`,
  );
  back(site.id, sent ? "saved=transfer" : `saved=transfer&link=${encodeURIComponent(link)}`);
}

export async function cancelTransfer(formData: FormData) {
  const { site } = await ownedSite(String(formData.get("site_id")));
  await createServiceClient().from("site_transfers").update({ status: "canceled" }).eq("site_id", site.id).eq("status", "pending");
  back(site.id, "saved=transfer-canceled");
}
