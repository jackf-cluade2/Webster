import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// POST /api/store/connect  (form: action=setup|dashboard)
// setup: creates the owner's own Stripe account (once) and sends them to Stripe to finish it.
//        Store payments are paid out from it straight to their bank.
// dashboard: opens their Stripe Express dashboard (payouts, refunds).
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const origin = new URL(request.url).origin;
  if (!user) return NextResponse.redirect(`${origin}/login`, 303);
  const form = await request.formData().catch(() => null);
  const db = createServiceClient();
  const { data: profile } = await db.from("profiles").select("email, stripe_connect_id").eq("id", user.id).single();
  const stripe = getStripe();
  const fail = (msg: string) => NextResponse.redirect(`${origin}/dashboard/store?error=${encodeURIComponent(msg)}`, 303);

  try {
    if (form?.get("action") === "dashboard" && profile?.stripe_connect_id) {
      const link = await stripe.accounts.createLoginLink(profile.stripe_connect_id);
      return NextResponse.redirect(link.url, 303);
    }
    let account = profile?.stripe_connect_id ?? null;
    if (!account) {
      const created = await stripe.accounts.create({
        type: "express",
        email: profile?.email ?? undefined,
        capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
        metadata: { user_id: user.id },
      });
      account = created.id;
      await db.from("profiles").update({ stripe_connect_id: account, stripe_connect_ready: false }).eq("id", user.id);
    }
    const link = await stripe.accountLinks.create({
      account,
      type: "account_onboarding",
      refresh_url: `${origin}/dashboard/store?connect=retry`,
      return_url: `${origin}/dashboard/store?connect=done`,
    });
    return NextResponse.redirect(link.url, 303);
  } catch (err) {
    console.error("Stripe Connect setup failed", user.id, err);
    return fail("Couldn't open Stripe right now. Please try again in a minute.");
  }
}
