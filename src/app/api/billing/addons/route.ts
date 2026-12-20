import { NextResponse } from "next/server";
import { AI_PACK_START_WORDING, AI_PACK_WORDING, EXTRA_SITES_START_WORDING, extraSitesWording } from "@/lib/consent";
import { hasActivePlan } from "@/lib/billing";
import { AI_PACK, getPlan } from "@/lib/plans";
import { getStripe } from "@/lib/stripe";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// POST /api/billing/addons  (form fields: kind = ai_pack | extra_sites, quantity for extra_sites, tick boxes)
// AI request packs are a one-time payment. Extra sites on Webster Unlimited are a monthly subscription with a quantity:
// the first purchase goes through Checkout, later changes update that subscription's quantity.
export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const back = (msg: string) => NextResponse.redirect(`${origin}/dashboard/account?error=${encodeURIComponent(msg)}#add-ons`, 303);
  const done = (key: string) => NextResponse.redirect(`${origin}/dashboard/account?saved=${key}#add-ons`, 303);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login?next=/dashboard/account`, 303);

  const form = await request.formData();
  const kind = String(form.get("kind") ?? "");
  const db = createServiceClient();
  const { data: profile } = await db.from("profiles").select("*").eq("id", user.id).single();
  if (!profile || !hasActivePlan(profile)) return back("Pick a plan first.");

  const env = kind === "ai_pack" ? "STRIPE_PRICE_AI_PACK" : "STRIPE_PRICE_EXTRA_SITE";
  const price = process.env[env];
  if (!price) return NextResponse.json({ error: `${env} is not set` }, { status: 500 });

  let quantity = 1;
  let wording = AI_PACK_WORDING;
  if (kind === "extra_sites") {
    if (!getPlan(profile.plan ?? "")?.extraSites) return back("Extra sites are part of Webster Unlimited.");
    quantity = Math.floor(Number(form.get("quantity")));
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > 500) return back("Pick how many extra sites you want, from 0 to 500.");
    if (quantity === Number(profile.extra_sites ?? 0)) return done("no-change");
    wording = extraSitesWording(quantity);
    if (quantity > 0 && form.get("auto_renewal") !== "on") return back("Please tick the box to agree to the monthly charge.");
  } else if (kind !== "ai_pack") {
    return back("Unknown add-on.");
  }
  if (form.get("start_now") !== "on" && !(kind === "extra_sites" && quantity === 0)) return back("Please tick the boxes to continue.");

  const proof = {
    user_id: user.id,
    plan: profile.plan,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    user_agent: request.headers.get("user-agent"),
  };
  const stripe = getStripe();

  // Already paying for extra sites: change the quantity on that subscription (prorated by Stripe), or cancel it at 0.
  if (kind === "extra_sites" && profile.extra_sites_subscription_id) {
    const sub = await stripe.subscriptions.retrieve(profile.extra_sites_subscription_id);
    if (quantity === 0) {
      await stripe.subscriptions.cancel(sub.id);
      await db.from("profiles").update({ extra_sites: 0, extra_sites_subscription_id: null }).eq("id", user.id);
      return done("sites-removed");
    }
    await db.from("consents").insert([
      { ...proof, kind: "auto_renewal", wording },
      { ...proof, kind: "start_now", wording: EXTRA_SITES_START_WORDING },
    ]);
    await stripe.subscriptions.update(sub.id, { items: [{ id: sub.items.data[0].id, quantity }], proration_behavior: "create_prorations" });
    await db.from("profiles").update({ extra_sites: quantity }).eq("id", user.id);
    return done("sites-updated");
  }
  if (quantity === 0) return done("no-change");

  await db.from("consents").insert([
    { ...proof, kind: kind === "ai_pack" ? "ai_pack" : "auto_renewal", wording },
    { ...proof, kind: "start_now", wording: kind === "ai_pack" ? AI_PACK_START_WORDING : EXTRA_SITES_START_WORDING },
  ]);

  let customer = profile.stripe_customer_id as string | null;
  if (!customer) {
    const created = await stripe.customers.create({ email: user.email, metadata: { user_id: user.id } });
    customer = created.id;
    await db.from("profiles").update({ stripe_customer_id: customer }).eq("id", user.id);
  }

  const metadata = { user_id: user.id, kind, quantity: String(quantity) };
  const session = await stripe.checkout.sessions.create({
    customer,
    mode: kind === "ai_pack" ? "payment" : "subscription",
    line_items: [{ price, quantity }],
    client_reference_id: user.id,
    metadata,
    ...(kind === "extra_sites" ? { subscription_data: { metadata } } : {}),
    custom_text: { submit: { message: kind === "ai_pack" ? `${AI_PACK.requests} extra AI requests for $${AI_PACK.price}, paid once.` : wording } },
    success_url: `${origin}/dashboard/account?saved=addon-paid#add-ons`,
    cancel_url: `${origin}/dashboard/account?error=${encodeURIComponent("Checkout was canceled and you weren't charged.")}#add-ons`,
  });
  return NextResponse.redirect(session.url!, 303);
}
