"use server";
import { redirect } from "next/navigation";
import { escapeHtml, sendEmail } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";

/** Send a question to support. Signed-in customers don't need to type their email. */
export async function contactSupport(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const email = (user?.email ?? String(formData.get("email") ?? "")).trim().slice(0, 200);
  const topic = String(formData.get("topic") ?? "Other").slice(0, 60);
  const message = String(formData.get("message") ?? "").trim().slice(0, 4000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect(`/help?error=${encodeURIComponent("Please enter a valid email so we can reply.")}#contact`);
  if (message.length < 5) redirect(`/help?error=${encodeURIComponent("Please tell us a little more.")}#contact`);
  const support = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  const sent =
    !!support &&
    (await sendEmail(
      support,
      `Help request (${topic}) from ${email}`,
      `<p><strong>${escapeHtml(email)}</strong>${user ? " (signed in)" : ""} asked about <strong>${escapeHtml(topic)}</strong>:</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p>`,
    ));
  if (!sent) redirect(`/help?error=${encodeURIComponent("We couldn't send that right now. Please email us instead.")}#contact`);
  redirect("/help?sent=1#contact");
}
