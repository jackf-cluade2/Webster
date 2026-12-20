import "server-only";
import type Stripe from "stripe";
import { escapeHtml, sendEmail } from "@/lib/email";
import { money } from "@/lib/store";
import type { createServiceClient } from "@/lib/supabase/server";

/** Saves a paid store order once, tells the owner, thanks the buyer and adds it to the leads inbox and reports. */
export async function recordStoreOrder(db: ReturnType<typeof createServiceClient>, s: Stripe.Checkout.Session) {
  const siteId = s.metadata?.site_id;
  if (!siteId) return;
  const { data: site } = await db.from("sites").select("id, name, owner:profiles!sites_owner_id_fkey(email)").eq("id", siteId).maybeSingle();
  if (!site) return;
  const { data: product } = await db.from("products").select("id, name").eq("id", s.metadata?.product_id ?? "").maybeSingle();
  const quantity = Math.max(1, Number(s.metadata?.quantity ?? 1));
  const amount = s.amount_total ?? 0;
  const currency = s.currency ?? "usd";
  const buyerEmail = s.customer_details?.email ?? "";
  const buyerName = s.customer_details?.name ?? "";
  const name = product?.name ?? "Item";
  const { error: seen } = await db.from("orders").insert({
    site_id: siteId,
    product_id: product?.id ?? null,
    product_name: name,
    quantity,
    amount_cents: amount,
    currency,
    customer_name: buyerName,
    customer_email: buyerEmail,
    stripe_session_id: s.id,
  });
  if (seen) return; // Stripe retried an event we already handled.

  const total = money(amount, currency);
  await db.from("leads").insert({
    site_id: siteId,
    kind: "order",
    name: buyerName,
    email: buyerEmail,
    message: `Paid order: ${quantity} x ${name}, ${total}`,
    fields: { paid: total },
    status: "new",
  });
  const ownerEmail = (site.owner as unknown as { email: string | null } | null)?.email;
  const app = process.env.NEXT_PUBLIC_APP_URL ?? "";
  if (ownerEmail) {
    await sendEmail(
      ownerEmail,
      `New order on ${site.name}: ${quantity} x ${name} (${total})`,
      `<p>You just sold <strong>${quantity} x ${escapeHtml(name)}</strong> for <strong>${escapeHtml(total)}</strong> on ${escapeHtml(site.name)}.</p><p>Customer: ${escapeHtml(buyerName || "—")} ${buyerEmail ? `(${escapeHtml(buyerEmail)})` : ""}</p><p>The money goes to your Stripe account and is paid out to your bank.</p><p><a href="${app}/dashboard/store?site=${siteId}">See your orders</a></p>`,
      buyerEmail ? { replyTo: buyerEmail } : undefined,
    );
  }
  if (buyerEmail) {
    await sendEmail(
      buyerEmail,
      `Thanks for your order from ${site.name}`,
      `<p>${buyerName ? `Hi ${escapeHtml(buyerName.split(" ")[0])},` : "Hi,"}</p><p>Thanks for your order of <strong>${quantity} x ${escapeHtml(name)}</strong> (${escapeHtml(total)}). ${escapeHtml(site.name)} has been told and will be in touch about delivery or pickup.</p><p>${escapeHtml(site.name)}</p>`,
      { fromName: site.name, ...(ownerEmail ? { replyTo: ownerEmail } : {}) },
    );
  }
}
