"use server";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function acceptTransfer(formData: FormData) {
  const token = String(formData.get("token"));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/transfer/${token}`);

  const db = createServiceClient();
  const { data: t } = await db.from("site_transfers").select("*").eq("token", token).eq("status", "pending").maybeSingle();
  if (!t) redirect(`/transfer/${token}?error=expired`);
  if (t.to_email.toLowerCase() !== (user.email ?? "").toLowerCase()) redirect(`/transfer/${token}?error=email`);

  await db.from("sites").update({ owner_id: user.id }).eq("id", t.site_id).eq("owner_id", t.from_owner);
  await db.from("site_transfers").update({ status: "accepted", accepted_at: new Date().toISOString() }).eq("id", t.id);
  redirect(`/dashboard/sites/${t.site_id}?saved=accepted`);
}
