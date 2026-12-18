"use server";
import { redirect } from "next/navigation";
import { escapeHtml, sendEmail } from "@/lib/email";
import { getStripe } from "@/lib/stripe";
import { createTransfers, sendTransferEmail, TRANSFER_DAYS, transferLink, validEmail } from "@/lib/transfers";
import { createClient, createServiceClient } from "@/lib/supabase/server";

async function me() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/account");
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!profile) redirect("/login");
  return { user, profile };
}

const done = (q: string) => redirect(`/dashboard/account?${q}`);

/** Billing > Cancel plan. Stops future charges; access continues to the end of the paid period (or trial). */
export async function cancelPlan() {
  const { profile } = await me();
  if (!profile.stripe_subscription_id) done("error=" + encodeURIComponent("You don't have a monthly plan to cancel."));
  await getStripe().subscriptions.update(profile.stripe_subscription_id, { cancel_at_period_end: true });
  await createServiceClient().from("profiles").update({ cancel_at_period_end: true }).eq("id", profile.id);
  done("saved=canceled");
}

export async function resumePlan() {
  const { profile } = await me();
  if (!profile.stripe_subscription_id) done("");
  await getStripe().subscriptions.update(profile.stripe_subscription_id, { cancel_at_period_end: false });
  await createServiceClient().from("profiles").update({ cancel_at_period_end: false }).eq("id", profile.id);
  done("saved=resumed");
}

/** Billing > Request a refund. Logged for the team and emailed to support. */
export async function requestRefund(formData: FormData) {
  const { user, profile } = await me();
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 2000);
  await createServiceClient().from("refund_requests").insert({ user_id: user.id, plan: profile.plan, reason });
  const support = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  if (support) {
    await sendEmail(
      support,
      `Refund request from ${user.email}`,
      `<p><strong>${escapeHtml(user.email ?? "")}</strong> asked for a refund.</p><p>Plan: ${escapeHtml(profile.plan ?? "none")} (${escapeHtml(profile.plan_status)})</p><p>Reason: ${escapeHtml(reason || "(none given)")}</p>`,
    );
  }
  done("saved=refund");
}

// ---- Website ownership ----

const own = (q: string) => redirect(`/dashboard/account?${q}#ownership`);

/** Hand one or many sites to a client in one go. */
export async function sendHandover(formData: FormData) {
  const { user, profile } = await me();
  const siteIds = formData.getAll("site_ids").map(String).filter(Boolean);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const message = String(formData.get("message") ?? "").trim().slice(0, 1000);
  if (!siteIds.length) own("error=" + encodeURIComponent("Pick at least one website to hand over."));
  if (!validEmail(email)) own("error=" + encodeURIComponent("Enter your client's email address."));
  if (email === (profile.email ?? "").toLowerCase()) own("error=" + encodeURIComponent("That's your own email address."));

  const supabase = await createClient();
  const { data: sites } = await supabase.from("sites").select("id, name").in("id", siteIds).eq("owner_id", user.id);
  if (!sites?.length) own("error=" + encodeURIComponent("Those websites weren't found."));

  const { sent, links } = await createTransfers({
    fromUser: user.id,
    fromEmail: profile.email ?? "Your web designer",
    sites: sites!,
    toEmail: email,
    message,
  });
  own(sent ? `saved=handover&n=${sites!.length}` : `saved=handover&n=${sites!.length}&links=${encodeURIComponent(links.join(" "))}`);
}

async function myTransfer(id: string) {
  const { user, profile } = await me();
  const db = createServiceClient();
  const { data: t } = await db.from("site_transfers").select("*").eq("id", id).eq("from_owner", user.id).maybeSingle();
  if (!t) own("error=" + encodeURIComponent("That handover wasn't found."));
  return { db, t: t!, profile };
}

export async function resendHandover(formData: FormData) {
  const { db, t, profile } = await myTransfer(String(formData.get("transfer_id")));
  if (t.status !== "pending") own("error=" + encodeURIComponent("Only waiting handovers can be resent."));
  const expires = new Date(Date.now() + TRANSFER_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await db.from("site_transfers").update({ expires_at: expires, last_sent_at: new Date().toISOString(), reminder_sent_at: null }).eq("id", t.id);
  const sent = await sendTransferEmail({
    to: t.to_email,
    from: profile.email ?? "Your web designer",
    siteNames: [t.site_name],
    message: t.message,
    links: [transferLink(t.token)],
  });
  own(sent ? "saved=resent" : `saved=resent&links=${encodeURIComponent(transferLink(t.token))}`);
}

export async function cancelHandover(formData: FormData) {
  const { db, t } = await myTransfer(String(formData.get("transfer_id")));
  await db.from("site_transfers").update({ status: "canceled" }).eq("id", t.id).eq("status", "pending");
  own("saved=handover-canceled");
}
