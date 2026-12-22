import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { sitesCountedFor } from "@/lib/access";
import { sendPurchaseConfirmation } from "@/lib/emails";
import { endExtraSites, moveExtraSites } from "@/lib/extra-sites";
import { getPlan } from "@/lib/plans";
import { getStripe } from "@/lib/stripe";
import { recordStoreOrder } from "@/lib/store-orders";
import { createServiceClient } from "@/lib/supabase/server";

// Stripe sends billing events here. Point a webhook at /api/stripe/webhook with these events:
// checkout.session.completed, customer.subscription.updated, customer.subscription.deleted
// For the online store, add a second "Connected accounts" webhook to the same address with account.updated,
// and put its signing secret in STRIPE_CONNECT_WEBHOOK_SECRET.

const toDate = (s?: number | null) => (s ? new Date(s * 1000) : null);

function subscriptionFields(sub: Stripe.Subscription) {
  return {
    trial_ends_at: toDate(sub.trial_end)?.toISOString() ?? null,
    current_period_end: toDate(sub.items.data[0]?.current_period_end)?.toISOString() ?? null,
    cancel_at_period_end: sub.cancel_at_period_end,
  };
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return NextResponse.json({ error: "Not configured" }, { status: 400 });

  const raw = await request.text();
  let event: Stripe.Event | null = null;
  for (const key of [secret, process.env.STRIPE_CONNECT_WEBHOOK_SECRET].filter(Boolean) as string[]) {
    try {
      event = getStripe().webhooks.constructEvent(raw, signature, key);
      break;
    } catch {
      // try the next signing secret
    }
  }
  if (!event) return NextResponse.json({ error: "Bad signature" }, { status: 400 });

  const db = createServiceClient();

  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object;
      // A customer bought something from a business's online store (paid to the owner's own Stripe account).
      if (s.metadata?.kind === "store_order") {
        await recordStoreOrder(db, s);
        break;
      }
      const userId = s.metadata?.user_id ?? s.client_reference_id;
      // Extra sites first: they carry a kind and no plan.
      if (userId && s.metadata?.kind === "extra_sites") {
        const quantity = Math.max(1, Number(s.metadata.quantity ?? 1));
        const { error: seen } = await db.from("addon_purchases").insert({ session_id: s.id, user_id: userId, kind: s.metadata.kind, quantity });
        if (seen) break; // Stripe retried an event we already handled.
        const subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
        await db.from("profiles").update({ extra_sites: quantity, extra_sites_subscription_id: subId ?? null }).eq("id", userId);
        break;
      }
      const plan = getPlan(s.metadata?.plan ?? "");
      if (!userId || !plan) break;
      const email = s.customer_details?.email ?? s.customer_email;
      const { data: before } = await db
        .from("profiles")
        .select("id, plan, stripe_subscription_id, extra_sites, extra_sites_subscription_id")
        .eq("id", userId)
        .single();

      if (s.mode === "payment") {
        // One-time plan: active for plan.months from today. Doesn't renew.
        const expires = new Date();
        expires.setMonth(expires.getMonth() + plan.months);
        await db
          .from("profiles")
          .update({
            plan: plan.id,
            plan_status: "active",
            plan_expires_at: expires.toISOString(),
            expiry_reminder_sent_at: null,
          })
          .eq("id", userId);
        // Switching from the monthly plan to a one-time plan: stop the old monthly charge (unused time credited).
        // Forget the old subscription first, or Stripe's "deleted" event for it could mark the new plan canceled.
        if (before?.stripe_subscription_id) {
          await db.from("profiles").update({ stripe_subscription_id: null, cancel_at_period_end: false }).eq("id", userId);
          await getStripe().subscriptions.cancel(before.stripe_subscription_id, { prorate: true }).catch((e) => console.error("Couldn't cancel old plan", e));
        }
        if (email) await sendPurchaseConfirmation(email, plan, { expires });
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
            trial_reminder_sent_at: null,
            ...(sub ? subscriptionFields(sub) : {}),
          })
          .eq("id", userId);
        if (email) await sendPurchaseConfirmation(email, plan, { trialEnds: toDate(sub?.trial_end) });
      }
      // Plan switch: re-price extra sites under the new plan's rules (per site, or per block of 10), prorated.
      if (before && before.plan && before.plan !== plan.id) {
        await moveExtraSites(db, before, plan, await sitesCountedFor(userId));
      }
      break;
    }
    case "account.updated": {
      // A business finished (or lost) its Stripe setup for the online store.
      const a = event.data.object;
      await db.from("profiles").update({ stripe_connect_ready: !!(a.charges_enabled && a.details_submitted) }).eq("stripe_connect_id", a.id);
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object;
      if (sub.metadata?.kind === "extra_sites") {
        const live = event.type !== "customer.subscription.deleted" && (sub.status === "active" || sub.status === "trialing" || sub.status === "past_due");
        await db
          .from("profiles")
          .update(live ? { extra_sites: sub.items.data[0]?.quantity ?? 0 } : { extra_sites: 0, extra_sites_subscription_id: null })
          .eq("extra_sites_subscription_id", sub.id);
        break;
      }
      const status =
        event.type === "customer.subscription.deleted"
          ? "canceled"
          : sub.status === "trialing" || sub.status === "active"
            ? sub.status
            : sub.status === "past_due" || sub.status === "unpaid"
              ? "past_due"
              : "canceled";
      await db
        .from("profiles")
        .update({ plan_status: status, ...subscriptionFields(sub) })
        .eq("stripe_subscription_id", sub.id);
      // The plan ended: stop billing for extra sites they can no longer use.
      if (status === "canceled") {
        const { data: ended } = await db.from("profiles").select("id, extra_sites, extra_sites_subscription_id").eq("stripe_subscription_id", sub.id);
        for (const p of ended ?? []) if (p.extra_sites_subscription_id) await endExtraSites(db, p);
      }
      break;
    }
  }

  return NextResponse.json({ received: true });
}
