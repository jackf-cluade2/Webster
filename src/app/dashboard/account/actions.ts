"use server";
import { redirect } from "next/navigation";
import { escapeHtml, sendEmail } from "@/lib/email";
import { getStripe } from "@/lib/stripe";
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
