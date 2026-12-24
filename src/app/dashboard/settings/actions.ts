"use server";
import { redirect } from "next/navigation";
import { validatePersonName } from "@/lib/agent-name";
import { detachDomain } from "@/lib/domains";
import { sendEmail } from "@/lib/email";
import { removeMediaFiles } from "@/lib/media";
import { reportError } from "@/lib/report-error";
import { getStripe } from "@/lib/stripe";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function saveName(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/settings");
  const result = validatePersonName(String(formData.get("full_name") ?? ""));
  if (!result.ok) redirect(`/dashboard/settings?error=${encodeURIComponent(result.error)}`);
  const { error } = await supabase.from("profiles").update({ full_name: result.name }).eq("id", user.id);
  if (error) redirect(`/dashboard/settings?error=${encodeURIComponent("Couldn't save your name. Please try again.")}`);
  redirect("/dashboard/settings?saved=name");
}

/** The agency's company name, shown instead of Webster on reports and previews on white-label plans. */
export async function saveCompany(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/settings");
  const name = String(formData.get("company_name") ?? "").replace(/[<>"\r\n]/g, "").trim().slice(0, 60);
  const { error } = await supabase.from("profiles").update({ company_name: name }).eq("id", user.id);
  if (error) redirect(`/dashboard/settings?error=${encodeURIComponent("Couldn't save your company name. Please try again.")}`);
  redirect("/dashboard/settings?saved=company#company");
}

/** Settings > Delete account. Stops every charge first, then removes the account, its sites and its files for good. */
export async function deleteAccount(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/settings");
  const fail = (msg: string) => redirect(`/dashboard/settings?error=${encodeURIComponent(msg)}`);
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") fail("Type DELETE in the box to delete your account.");

  const db = createServiceClient();
  const { data: profile } = await db.from("profiles").select("stripe_subscription_id, extra_sites_subscription_id").eq("id", user.id).single();
  try {
    for (const id of [profile?.extra_sites_subscription_id, profile?.stripe_subscription_id].filter(Boolean) as string[]) {
      await getStripe()
        .subscriptions.cancel(id)
        .catch((e: { code?: string }) => {
          if (e.code !== "resource_missing") throw e;
        });
    }
  } catch (err) {
    // Never delete an account that Stripe would keep charging.
    console.error("Account not deleted: couldn't cancel billing", err);
    await reportError(err, { kind: "delete-account" });
    fail("We couldn't stop your billing just now, so nothing was deleted. Please try again in a few minutes.");
  }

  const { data: sites } = await db.from("sites").select("id, custom_domain").eq("owner_id", user.id);
  const ids = (sites ?? []).map((s) => s.id as string);
  const { data: media } = ids.length ? await db.from("site_media").select("path").in("site_id", ids) : { data: [] };
  // What they agreed to is kept for 3 years (Privacy Policy, Section 7), so note whose it was.
  await db.from("consents").update({ email: user.email }).eq("user_id", user.id);
  const { error } = await db.auth.admin.deleteUser(user.id); // everything else goes with it
  if (error) {
    await reportError(error, { kind: "delete-account" });
    fail("Something went wrong and your account wasn't deleted. Please try again, or contact us from the help center.");
  }
  await Promise.all([
    ...(sites ?? []).filter((s) => s.custom_domain).map((s) => detachDomain(s.custom_domain as string)),
    removeMediaFiles((media ?? []).map((m) => m.path as string)),
  ]).catch((err) => reportError(err, { kind: "delete-account-files" }));
  if (user.email) await sendEmail(user.email, "Your Webster account is deleted", "<p>Your account and your websites are deleted, and you won't be charged again.</p><p>If you didn't do this, reply to this email right away.</p>");
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?check=deleted");
}
