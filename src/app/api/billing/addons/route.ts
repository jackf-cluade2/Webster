import { NextResponse } from "next/server";
import { EXTRA_SITES_START_WORDING, extraSitesWording } from "@/lib/consent";
import { hasActivePlan } from "@/lib/billing";
import { blocksFor, getPlan } from "@/lib/plans";
import { reportError } from "@/lib/report-error";
import { getStripe, SALES_TAX } from "@/lib/stripe";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// POST /api/billing/addons  (form fields: kind = extra_sites, sites = how many extra sites, tick boxes)
// Extra sites are a monthly subscription with a quantity: one unit per site ($5) on Standard, Advanced and
// Professional, one unit per block of 10 ($25) on Webster Unlimited. The first purchase goes through Checkout,
// later changes update that subscription's quantity.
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

  if (kind !== "extra_sites") return back("Unknown add-on.");
  const plan = getPlan(profile.plan ?? "");
  if (!plan) return back("Pick a plan first.");
  const env = plan.extraSites.stripePriceEnv;
  const price = process.env[env];
  if (!price) return NextResponse.json({ error: `${env} is not set` }, { status: 500 });

  const sites = Math.floor(Number(form.get("sites")));
  if (!Number.isFinite(sites) || sites < 0 || sites > 1000) return back("Pick how many extra sites you want, from 0 to 1000.");
  const quantity = blocksFor(plan.extraSites, sites);
  if (quantity === Number(profile.extra_sites ?? 0)) return done("no-change");
  const wording = extraSitesWording(plan, quantity);
  if (quantity > 0 && (form.get("auto_renewal") !== "on" || form.get("start_now") !== "on")) return back("Please tick the boxes to continue.");

  const proof = {
    user_id: user.id,
    plan: profile.plan,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    user_agent: request.headers.get("user-agent"),
  };
  const stripe = getStripe();

  // Already paying for extra sites: change the quantity on that subscription (prorated by Stripe), or cancel it at 0.
  if (profile.extra_sites_subscription_id) {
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
    { ...proof, kind: "auto_renewal", wording },
    { ...proof, kind: "start_now", wording: EXTRA_SITES_START_WORDING },
  ]);

  let customer = profile.stripe_customer_id as string | null;
  if (!customer) {
    const created = await stripe.customers.create({ email: user.email, metadata: { user_id: user.id } });
    customer = created.id;
    await db.from("profiles").update({ stripe_customer_id: customer }).eq("id", user.id);
  }

  const metadata = { user_id: user.id, kind, quantity: String(quantity), plan: plan.id };
  const session = await stripe.checkout.sessions.create({
    ...SALES_TAX,
    customer,
    mode: "subscription",
    line_items: [{ price, quantity }],
    client_reference_id: user.id,
    metadata,
    subscription_data: { metadata },
    custom_text: { submit: { message: wording } },
    success_url: `${origin}/dashboard/account?saved=addon-paid#add-ons`,
    cancel_url: `${origin}/dashboard/account?error=${encodeURIComponent("Checkout was canceled and you weren't charged.")}#add-ons`,
  }).catch(async (err) => {
    console.error("Couldn't open extra-sites checkout", err);
    await reportError(err, { kind: "checkout" });
    return null;
  });
  if (!session?.url) return back("We couldn't open the payment page, and you weren't charged. Please try again in a few minutes.");
  return NextResponse.redirect(session.url, 303);
}
