"use server";
import { redirect } from "next/navigation";
import { validatePersonName } from "@/lib/agent-name";
import { createClient } from "@/lib/supabase/server";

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
