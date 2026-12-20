"use server";
import { redirect } from "next/navigation";
import { siteRole } from "@/lib/access";
import { readBrandKit } from "@/lib/brand";
import { escapeHtml, sendEmail } from "@/lib/email";
import { validEmail } from "@/lib/transfers";
import { createClient, createServiceClient } from "@/lib/supabase/server";

async function myLead(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/leads");
  const db = createServiceClient();
  const { data: lead } = await db.from("leads").select("*").eq("id", id).maybeSingle();
  const found = lead ? await siteRole(user.id, lead.site_id) : null;
  if (!lead || !found) redirect("/dashboard/leads");
  return { db, lead, site: found.site };
}

export async function setLeadStatus(formData: FormData) {
  const status = String(formData.get("status"));
  if (!["new", "replied", "done"].includes(status)) redirect("/dashboard/leads");
  const { db, lead } = await myLead(String(formData.get("lead_id")));
  await db.from("leads").update({ status }).eq("id", lead.id);
  redirect(`/dashboard/leads?saved=lead-updated`);
}

/** Emails the customer a link to leave a Google review, in the business's name. Once per lead. */
export async function askForReview(formData: FormData) {
  const { db, lead, site } = await myLead(String(formData.get("lead_id")));
  const kit = readBrandKit(site.brand_kit);
  if (!kit.google_review_url || !/^https:\/\//.test(kit.google_review_url)) redirect(`/dashboard/leads?saved=review-missing`);
  if (!validEmail(lead.email) || lead.review_requested_at) redirect("/dashboard/leads");
  const first = lead.name ? escapeHtml(String(lead.name).split(" ")[0]) : "";
  await sendEmail(
    lead.email,
    `How did we do? A quick favor from ${site.name}`,
    `<p>${first ? `Hi ${first},` : "Hi,"}</p><p>Thank you for choosing ${escapeHtml(site.name)}! If you have a minute, a Google review would mean a lot to us and helps other people find us.</p><p><a href="${escapeHtml(kit.google_review_url!)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#10B981;color:#04140d;font-weight:600;text-decoration:none">Leave a review</a></p><p>Thank you,<br>${escapeHtml(site.name)}</p>`,
    { fromName: site.name },
  );
  await db.from("leads").update({ review_requested_at: new Date().toISOString(), status: lead.status === "new" ? "replied" : lead.status }).eq("id", lead.id);
  redirect(`/dashboard/leads?saved=review-sent`);
}
