import { NextResponse } from "next/server";
import { getPlan } from "@/lib/plans";
import { getStripe } from "@/lib/stripe";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// POST /api/checkout  (form field: plan)  -> redirects to Stripe Checkout
export async function POST(request: Request) {
  const form = await request.formData();
  const plan = getPlan(String(form.get("plan") ?? ""));
  if (!plan) return NextResponse.json({ error: "Unknown plan" }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const origin = new URL(request.url).origin;
  if (!user) {
    return NextResponse.redirect(`${origin}/login?next=/pricing&plan=${plan.id}`, 303);
  }

  const price = process.env[plan.stripePriceEnv];
  if (!price) {
    return NextResponse.json({ error: `${plan.stripePriceEnv} is not set` }, { status: 500 });
  }

  const stripe = getStripe();
  const admin = createServiceClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", user.id)
    .single();

  let customer = profile?.stripe_customer_id as string | undefined;
  if (!customer) {
    const created = await stripe.customers.create({ email: user.email, metadata: { user_id: user.id } });
    customer = created.id;
    await admin.from("profiles").update({ stripe_customer_id: customer }).eq("id", user.id);
  }

  const session = await stripe.checkout.sessions.create({
    customer,
    mode: plan.billing === "monthly" ? "subscription" : "payment",
    line_items: [{ price, quantity: 1 }],
    client_reference_id: user.id,
    metadata: { user_id: user.id, plan: plan.id },
    // 3-day free trial on Standard only. The card is collected up front and first charged on day 4.
    ...(plan.billing === "monthly" && plan.trialDays > 0
      ? { subscription_data: { trial_period_days: plan.trialDays, metadata: { user_id: user.id, plan: plan.id } } }
      : {}),
    success_url: `${origin}/dashboard?checkout=success`,
    cancel_url: `${origin}/pricing?checkout=canceled`,
  });

  return NextResponse.redirect(session.url!, 303);
}
