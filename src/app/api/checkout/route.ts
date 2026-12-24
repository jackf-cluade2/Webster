import { NextResponse } from "next/server";
import { alreadyPaysMonthly, termsFor, trialDaysFor } from "@/lib/billing";
import { autoRenewalWording, START_NOW_WORDING } from "@/lib/consent";
import { switchSummaryFor } from "@/lib/extra-sites";
import { getPlan } from "@/lib/plans";
import { reportError } from "@/lib/report-error";
import { getStripe, SALES_TAX } from "@/lib/stripe";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// POST /api/checkout  (form field: plan)  -> redirects to Stripe Checkout
export async function POST(request: Request) {
  const form = await request.formData();
  const plan = getPlan(String(form.get("plan") ?? ""));
  // Came from "Claim this site" on a free preview: return there after paying.
  const claimRaw = String(form.get("claim") ?? "");
  const claim = /^[\w-]{8,64}$/.test(claimRaw) ? claimRaw : null;
  if (!plan) return NextResponse.json({ error: "Unknown plan" }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const origin = new URL(request.url).origin;
  if (!user) {
    return NextResponse.redirect(`${origin}/login?mode=signup&next=${encodeURIComponent(`/checkout/${plan.id}${claim ? `?claim=${claim}` : ""}`)}`, 303);
  }

  // Both tick boxes are required. Save exactly what the customer agreed to.
  const needsRenewal = plan.billing === "monthly";
  if (
    (needsRenewal && form.get("auto_renewal") !== "on") ||
    form.get("start_now") !== "on"
  ) {
    const msg = encodeURIComponent("Please tick the boxes to continue.");
    return NextResponse.redirect(`${origin}/checkout/${plan.id}?error=${msg}`, 303);
  }

  const price = process.env[plan.stripePriceEnv];
  if (!price) {
    return NextResponse.json({ error: `${plan.stripePriceEnv} is not set` }, { status: 500 });
  }

  const stripe = getStripe();
  const admin = createServiceClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();
  if (alreadyPaysMonthly(profile, plan)) {
    return NextResponse.redirect(`${origin}/dashboard/account?error=${encodeURIComponent(`You already have ${plan.name}, so there's nothing more to buy.`)}`, 303);
  }
  const trialDays = trialDaysFor(profile, plan);
  // Switching plans changes how extra sites are counted and priced. Save what the customer was shown.
  const switching = profile ? await switchSummaryFor(profile, plan) : null;

  const proof = {
    user_id: user.id,
    plan: plan.id,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    user_agent: request.headers.get("user-agent"),
  };
  await admin.from("consents").insert([
    ...(needsRenewal ? [{ ...proof, kind: "auto_renewal", wording: autoRenewalWording({ ...plan, trialDays }) }] : []),
    { ...proof, kind: "start_now", wording: START_NOW_WORDING },
    ...(switching ? [{ ...proof, kind: "extra_sites_switch", wording: switching }] : []),
  ]);

  let customer = profile?.stripe_customer_id as string | undefined;
  if (!customer) {
    const created = await stripe.customers.create({ email: user.email, metadata: { user_id: user.id } });
    customer = created.id;
    await admin.from("profiles").update({ stripe_customer_id: customer }).eq("id", user.id);
  }

  const session = await stripe.checkout.sessions.create({
    ...SALES_TAX,
    customer,
    mode: plan.billing === "monthly" ? "subscription" : "payment",
    line_items: [{ price, quantity: 1 }],
    client_reference_id: user.id,
    metadata: { user_id: user.id, plan: plan.id },
    // 3-day free trial on Standard only, for new customers. The card is collected up front and first charged on day 4.
    ...(plan.billing === "monthly"
      ? { subscription_data: { ...(trialDays > 0 ? { trial_period_days: trialDays } : {}), metadata: { user_id: user.id, plan: plan.id } } }
      : {}),
    // Shown right above the pay button so the renewal terms are clear at the moment of purchase.
    custom_text: { submit: { message: termsFor(plan, trialDays) } },
    allow_promotion_codes: true,
    success_url: claim ? `${origin}/preview/${claim}?paid=1` : `${origin}/dashboard?checkout=success`,
    cancel_url: `${origin}/checkout/${plan.id}?error=${encodeURIComponent("Checkout was canceled and you weren't charged.")}`,
  }).catch(async (err) => {
    // For example, Stripe is down or Stripe Tax isn't set up yet.
    console.error("Couldn't open checkout", err);
    await reportError(err, { kind: "checkout" });
    return null;
  });

  const sorry = encodeURIComponent("We couldn't open the payment page, and you weren't charged. Please try again in a few minutes.");
  return NextResponse.redirect(session?.url ?? `${origin}/checkout/${plan.id}?error=${sorry}${claim ? `&claim=${claim}` : ""}`, 303);
}
