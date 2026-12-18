import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getPlan } from "@/lib/plans";
import { getStripe } from "@/lib/stripe";
import { createServiceClient } from "@/lib/supabase/server";

// Stripe sends billing events here. Point a webhook at /api/stripe/webhook with these events:
// checkout.session.completed, customer.subscription.updated, customer.subscription.deleted
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return NextResponse.json({ error: "Not configured" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }

  const db = createServiceClient();

  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object;
      const userId = s.metadata?.user_id ?? s.client_reference_id;
      const plan = getPlan(s.metadata?.plan ?? "");
      if (!userId || !plan) break;

      if (s.mode === "payment") {
        // One-time plan: active for plan.months from today.
        const expires = new Date();
        expires.setMonth(expires.getMonth() + plan.months);
        await db
          .from("profiles")
          .update({ plan: plan.id, plan_status: "active", plan_expires_at: expires.toISOString() })
          .eq("id", userId);
      } else {
        const subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
        const sub = subId ? await getStripe().subscriptions.retrieve(subId) : null;
        await db
          .from("profiles")
          .update({
            plan: plan.id,
            plan_status: sub?.status === "trialing" ? "trialing" : "active",
            plan_expires_at: null,
            stripe_subscription_id: subId ?? null,
          })
          .eq("id", userId);
      }
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object;
      const status =
        event.type === "customer.subscription.deleted"
          ? "canceled"
          : sub.status === "trialing" || sub.status === "active"
            ? sub.status
            : sub.status === "past_due" || sub.status === "unpaid"
              ? "past_due"
              : "canceled";
      await db.from("profiles").update({ plan_status: status }).eq("stripe_subscription_id", sub.id);
      break;
    }
  }

  return NextResponse.json({ received: true });
}
