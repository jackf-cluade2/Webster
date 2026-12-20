import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Settings > Export: everything we hold about the signed-in customer, as JSON.
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/dashboard/account", request.url));

  const [profile, sites, versions, consents, transfers, refunds, leads, media, products, orders, bookings] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("sites").select("*").order("created_at"),
    supabase.from("site_versions").select("*").order("created_at"),
    supabase.from("consents").select("kind, plan, wording, created_at").order("created_at"),
    supabase.from("site_transfers").select("site_id, to_email, status, created_at, accepted_at"),
    supabase.from("refund_requests").select("plan, reason, status, created_at"),
    supabase.from("leads").select("*").order("created_at"),
    supabase.from("site_media").select("site_id, url, label, kind, created_at").order("created_at"),
    supabase.from("products").select("*").order("created_at"),
    supabase.from("orders").select("*").order("created_at"),
    supabase.from("bookings").select("*").order("starts_at"),
  ]);

  const body = JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      account: { email: user.email, created_at: user.created_at, ...profile.data },
      sites: sites.data ?? [],
      site_versions: versions.data ?? [],
      consents: consents.data ?? [],
      transfers: transfers.data ?? [],
      refund_requests: refunds.data ?? [],
      leads: leads.data ?? [],
      photos: media.data ?? [],
      products: products.data ?? [],
      orders: orders.data ?? [],
      bookings: bookings.data ?? [],
    },
    null,
    2,
  );

  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="webster-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
