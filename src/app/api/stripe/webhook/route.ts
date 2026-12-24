import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { sitesCountedFor } from "@/lib/access";
import { sendPaymentFailed, sendPurchaseConfirmation } from "@/lib/emails";
import { endExtraSites, moveExtraSites } from "@/lib/extra-sites";
import { getPlan } from "@/lib/plans";
import { reportError } from "@/lib/report-error";
import { getStripe } from "@/lib/stripe";
import { recordStoreOrder } from "@/lib/store-orders";
import { createServiceClient } from "@/lib/supabase/server";

// Stripe sends billing events here. Point a webhook at /api/stripe/webhook with these events:
// checkout.session.completed, checkout.session.async_payment_succeeded, customer.subscription.updated, customer.subscription.deleted
// For the online store, add a second "Connected accounts" webhook to the same address with account.updated,
// account.application.deauthorized, checkout.session.completed and checkout.session.async_payment_succeeded,
// and put its signing secret in STRIPE_CONNECT_WEBHOOK_SECRET.
// A database or Stripe problem answers with an error, so Stripe sends the event again: a payment is never lost.

const toDate = (s?: number | null) => (s ? new Date(s * 1000) : null);

function subscriptionFields(sub: Stripe.Subscription) {
  return {
    trial_ends_at: toDate(sub.trial_end)?.toISOString() ?? null,
    current_period_end: toDate(sub.items.data[0]?.current_period_end)?.toISOString() ?? null,
    cancel_at_period_end: sub.cancel_at_period_end,
  };
}

type Result = { error: { message: string } | null };
function must<T extends Result>(result: T): T {
  if (result.error) throw new Error(result.error.message);
  return result;
}

type Db = ReturnType<typeof createServiceClient>;

/** Cancels a monthly plan the customer has just replaced, crediting unused time. "Already gone" counts as done. */
async function cancelReplaced(subscription: string) {
  await getStripe()
    .subscriptions.cancel(subscription, { prorate: true })
    .catch((e: { code?: string }) => {
      if (e.code !== "resource_missing") throw e;
    });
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

  try {
    await handle(event, createServiceClient());
  } catch (err) {
    console.error("Stripe event failed", event.type, event.id, err);
    await reportError(err, { kind: "stripe-webhook" });
    return NextResponse.json({ error: "Couldn't save this yet. Please send it again." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}

async function handle(event: Stripe.Event, db: Db) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const s = event.data.object;
      // Some payment methods take days to clear. Stripe sends async_payment_succeeded once the money has arrived.
      if (s.payment_status === "unpaid") break;
      // Events from a business's own Stripe account can only be store orders. They must never turn on a Webster plan.
      if (event.account || s.metadata?.kind === "store_order") {
        if (event.account && s.metadata?.kind === "store_order") await recordStoreOrder(db, s, event.account);
        break;
      }
      const userId = s.metadata?.user_id ?? s.client_reference_id;
      // Extra sites first: they carry a kind and no plan.
      if (userId && s.metadata?.kind === "extra_sites") {
        const quantity = Math.max(1, Number(s.metadata.quantity ?? 1));
        const { error: seen } = await db.from("addon_purchases").insert({ session_id: s.id, user_id: userId, kind: s.metadata.kind, quantity });
        if (seen?.code === "23505") break; // Stripe retried an event we already handled.
        must({ error: seen });
        try {
          const subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
          const { data: had } = must(await db.from("profiles").select("extra_sites_subscription_id").eq("id", userId).single());
          // Paid twice from two open tabs: keep the newest and stop the other.
          if (had?.extra_sites_subscription_id && had.extra_sites_subscription_id !== subId) await cancelReplaced(had.extra_sites_subscription_id);
          must(await db.from("profiles").update({ extra_sites: quantity, extra_sites_subscription_id: subId ?? null }).eq("id", userId));
        } catch (err) {
          await db.from("addon_purchases").delete().eq("session_id", s.id); // so Stripe's next try isn't skipped
          throw err;
        }
        break;
      }
      const plan = getPlan(s.metadata?.plan ?? "");
      if (!userId || !plan) break;
      const email = s.customer_details?.email ?? s.customer_email;
      const { data: before } = await db
        .from("profiles")
        .select("id, plan, stripe_subscription_id, extra_sites, extra_sites_subscription_id")
        .eq("id", userId)
        .maybeSingle();
      if (!before) throw new Error(`Paid checkout ${s.id} has no account`);

      if (s.mode === "payment") {
        // One-time plan: active for plan.months from today, or from the end of the same plan when renewed early.
        const { data: bought } = must(await db.rpc("record_plan_purchase", { p_session: s.id, p_user: userId, p_plan: plan.id, p_months: plan.months }).single<{ ends_at: string; is_new: boolean }>());
        // A repeat of an event we already handled, and the customer has since moved on to another plan.
        if (!bought!.is_new && before.plan !== plan.id) break;
        // Switching from the monthly plan to a one-time plan: stop the old monthly charge (unused time credited).
        // Forget the old subscription first, or Stripe's "deleted" event for it could mark the new plan canceled.
        if (before.stripe_subscription_id) {
          must(await db.from("profiles").update({ stripe_subscription_id: null, cancel_at_period_end: false }).eq("id", userId));
          try {
            await cancelReplaced(before.stripe_subscription_id);
          } catch (err) {
            // Put it back so Stripe's next try cancels it, instead of charging for a plan nobody uses.
            await db.from("profiles").update({ stripe_subscription_id: before.stripe_subscription_id }).eq("id", userId);
            throw err;
          }
        }
        if (email && bought!.is_new) await sendPurchaseConfirmation(email, plan, { expires: new Date(bought!.ends_at) });
      } else {
        const subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
        const sub = subId ? await getStripe().subscriptions.retrieve(subId) : null;
        // A late repeat of an old event: that subscription is over, so it mustn't replace what the customer has now.
        if (sub && ["canceled", "incomplete_expired"].includes(sub.status)) break;
        // Bought twice from two open tabs: keep the newest and stop the other, so nobody pays double.
        if (before.stripe_subscription_id && before.stripe_subscription_id !== subId) await cancelReplaced(before.stripe_subscription_id);
        must(await db
          .from("profiles")
          .update({
            plan: plan.id,
            plan_status: sub?.status === "trialing" ? "trialing" : "active",
            plan_expires_at: null,
            stripe_subscription_id: subId ?? null,
            trial_reminder_sent_at: null,
            ...(sub ? subscriptionFields(sub) : {}),
          })
          .eq("id", userId));
        if (email && before.stripe_subscription_id !== subId) await sendPurchaseConfirmation(email, { ...plan, trialDays: sub?.status === "trialing" ? plan.trialDays : 0 }, { trialEnds: toDate(sub?.trial_end) });
      }
      // Plan switch: re-price extra sites under the new plan's rules (per site, or per block of 10), prorated.
      if (before.plan && before.plan !== plan.id) {
        // The plan itself is on by now, so a problem here is reported instead of sending the whole payment again.
        await moveExtraSites(db, before, plan, await sitesCountedFor(userId)).catch(async (err) => {
          console.error("Couldn't move extra sites", userId, err);
          await reportError(err, { kind: "extra-sites-move" });
        });
      }
      break;
    }
    case "account.updated": {
      // A business finished (or lost) its Stripe setup for the online store.
      const a = event.data.object;
      must(await db.from("profiles").update({ stripe_connect_ready: !!(a.charges_enabled && a.details_submitted) }).eq("stripe_connect_id", a.id));
      break;
    }
    case "account.application.deauthorized": {
      // A business disconnected Webster in its Stripe account: close the shop until it connects again.
      if (event.account) must(await db.from("profiles").update({ stripe_connect_id: null, stripe_connect_ready: false }).eq("stripe_connect_id", event.account));
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      if (event.account) break; // a business's own subscriptions have nothing to do with Webster
      const sub = event.data.object;
      if (sub.metadata?.kind === "extra_sites") {
        const live = event.type !== "customer.subscription.deleted" && (sub.status === "active" || sub.status === "trialing" || sub.status === "past_due");
        must(await db
          .from("profiles")
          .update(live ? { extra_sites: sub.items.data[0]?.quantity ?? 0 } : { extra_sites: 0, extra_sites_subscription_id: null })
          .eq("extra_sites_subscription_id", sub.id));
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
      const { data: had } = must(await db.from("profiles").select("email, plan, plan_status").eq("stripe_subscription_id", sub.id).maybeSingle());
      must(await db
        .from("profiles")
        .update({ plan_status: status, ...subscriptionFields(sub) })
        .eq("stripe_subscription_id", sub.id));
      if (status === "past_due" && had?.email && had.plan_status !== "past_due") {
        const plan = getPlan(had.plan ?? "");
        if (plan) await sendPaymentFailed(had.email, plan);
      }
      // The plan ended: stop billing for extra sites they can no longer use.
      if (status === "canceled") {
        const { data: ended } = await db.from("profiles").select("id, extra_sites, extra_sites_subscription_id").eq("stripe_subscription_id", sub.id);
        for (const p of ended ?? []) if (p.extra_sites_subscription_id) await endExtraSites(db, p);
      }
      break;
    }
  }
}
