"use server";
import { redirect } from "next/navigation";
import { escapeHtml, sendEmail } from "@/lib/email";
import { isExpired } from "@/lib/transfers";
import { createClient, createServiceClient } from "@/lib/supabase/server";

async function load(token: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?mode=signup&next=/transfer/${token}`);
  const db = createServiceClient();
  const { data: t } = await db.from("site_transfers").select("*").eq("token", token).eq("status", "pending").maybeSingle();
  if (!t || isExpired(t)) redirect(`/transfer/${token}?error=expired`);
  if (t.to_email.toLowerCase() !== (user.email ?? "").toLowerCase()) redirect(`/transfer/${token}?error=email`);
  return { db, t, user };
}

export async function acceptTransfer(formData: FormData) {
  const token = String(formData.get("token"));
  const { db, t, user } = await load(token);

  // Only move the site if the sender still owns it.
  const billedTo = t.billing === "sender" && t.from_owner !== user.id ? t.from_owner : null;
  const { data: moved } = await db
    .from("sites")
    .update({ owner_id: user.id, billed_to: billedTo })
    .eq("id", t.site_id)
    .eq("owner_id", t.from_owner)
    .select("id");
  if (!moved?.length) redirect(`/transfer/${token}?error=expired`);

  // Fresh access list for the new owner: only the sender, and only if they chose to keep helping.
  await db.from("site_collaborators").delete().eq("site_id", t.site_id);
  if (t.keep_access) {
    await db.from("site_collaborators").insert({ site_id: t.site_id, user_id: t.from_owner, added_by: user.id });
  }

  const now = new Date().toISOString();
  await db.from("site_transfers").update({ status: "accepted", accepted_at: now, to_owner: user.id }).eq("id", t.id);

  // Receipts for both sides.
  const { data: sender } = await db.from("profiles").select("email").eq("id", t.from_owner).single();
  const when = new Date().toLocaleString("en-US", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" });
  const receipt = (who: string) =>
    `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#0f172a;line-height:1.5"><h2>Ownership transfer complete</h2><p>${who}</p><p>Website: <strong>${escapeHtml(t.site_name)}</strong><br>From: ${escapeHtml(sender?.email ?? "")}<br>To: ${escapeHtml(user.email ?? "")}<br>Completed: ${when} UTC<br>Paid for by: ${t.billing === "sender" ? escapeHtml(sender?.email ?? "the sender") : "the new owner"}<br>Sender kept access: ${t.keep_access ? "yes (the owner can remove it any time)" : "no"}<br>Reference: ${t.id}</p></div>`;
  if (sender?.email) await sendEmail(sender.email, `${t.site_name} has been handed over`, receipt(`${escapeHtml(user.email ?? "Your client")} accepted the website. It's now in their account.`));
  if (user.email) await sendEmail(user.email, `You now own ${t.site_name}`, receipt("Welcome! The website is now in your Webster account and stays online exactly as it was."));

  redirect(`/dashboard/sites/${t.site_id}?saved=accepted`);
}

export async function declineTransfer(formData: FormData) {
  const token = String(formData.get("token"));
  const { db, t, user } = await load(token);
  await db.from("site_transfers").update({ status: "declined" }).eq("id", t.id);
  const { data: sender } = await db.from("profiles").select("email").eq("id", t.from_owner).single();
  if (sender?.email) {
    await sendEmail(sender.email, `${t.site_name}: handover declined`, `<p>${escapeHtml(user.email ?? "Your client")} declined the handover of <strong>${escapeHtml(t.site_name)}</strong>. The website stays in your account.</p>`);
  }
  redirect(`/transfer/${token}?declined=1`);
}
