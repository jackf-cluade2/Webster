"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function safeNext(value: FormDataEntryValue | null) {
  const next = String(value ?? "");
  return next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

async function origin() {
  return process.env.NEXT_PUBLIC_APP_URL || (await headers()).get("origin") || "";
}

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  const next = safeNext(formData.get("next"));
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email")),
    password: String(formData.get("password")),
  });
  if (error) {
    redirect(`/login?error=${encodeURIComponent("That email and password don't match. Try again or reset your password.")}&next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

export async function signUp(formData: FormData) {
  const next = safeNext(formData.get("next"));
  if (formData.get("agree") !== "on") {
    redirect(`/login?mode=signup&error=${encodeURIComponent("Please agree to the Terms of Service and Privacy Policy to continue.")}&next=${encodeURIComponent(next)}`);
  }
  const fullName = String(formData.get("full_name") ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email")),
    password: String(formData.get("password")),
    options: {
      emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}`,
      // Record when and to which documents the customer agreed.
      data: { full_name: fullName, terms_accepted_at: new Date().toISOString(), terms_version: "2026-12" },
    },
  });
  if (error) redirect(`/login?mode=signup&error=${encodeURIComponent(error.message)}&next=${encodeURIComponent(next)}`);
  // When email confirmation is off, Supabase signs the person in straight away.
  if (data.session) redirect(next);
  redirect("/login?check=email");
}

export async function requestPasswordReset(formData: FormData) {
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(String(formData.get("email")), {
    redirectTo: `${await origin()}/auth/callback?next=/dashboard/password`,
  });
  // Same message whether or not the account exists, so emails can't be probed.
  redirect("/login?check=reset");
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) redirect(`/dashboard/password?error=${encodeURIComponent("Use at least 8 characters.")}`);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect(`/dashboard/password?error=${encodeURIComponent(error.message)}`);
  redirect("/dashboard?saved=password");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
