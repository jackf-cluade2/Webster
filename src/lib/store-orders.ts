import "server-only";
import type Stripe from "stripe";
import { escapeHtml, sendEmail } from "@/lib/email";
import { money } from "@/lib/store";
import { notifyUser } from "@/lib/push";
import type { createServiceClient } from "@/lib/supabase/server";

/** Saves a paid store order once, tells the owner, thanks the buyer and adds it to the leads inbox and reports. */
export async function recordStoreOrder(db: ReturnType<typeof createServiceClient>, s: Stripe.Checkout.Session, account: string) {
  const siteId = s.metadata?.site_id;
  if (!siteId) return;
  const { data: site } = await db.from("sites").select("id, name, owner_id, owner:profiles!sites_owner_id_fkey(email, stripe_connect_id)").eq("id", siteId).maybeSingle();
  if (!site) return;
  // Only the Stripe account that belongs to this site's owner can add orders to it.
  if ((site.owner as unknown as { stripe_connect_id: string | null } | null)?.stripe_connect_id !== account) return;
  const { data: product } = await db.from("products").select("id, name").eq("id", s.metadata?.product_id ?? "").maybeSingle();
  const quantity = Math.max(1, Number(s.metadata?.quantity ?? 1));
  const amount = s.amount_total ?? 0;
  const currency = s.currency ?? "usd";
  const buyerEmail = s.customer_details?.email ?? "";
  const buyerName = s.customer_details?.name ?? "";
  const name = product?.name ?? "Item";
  const delivery = s.metadata?.fulfillment === "delivery";
  const how = delivery ? "Delivery" : "Pickup";
  const phone = s.customer_details?.phone ?? "";
  const ship = s.collected_information?.shipping_details;
  const a = ship?.address;
  const address = a ? [ship?.name, a.line1, a.line2, [a.city, a.state, a.postal_code].filter(Boolean).join(" "), a.country].filter(Boolean).join(", ") : "";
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
    fulfillment: delivery ? "delivery" : "pickup",
    delivery_address: address,
    customer_phone: phone,
  });
  if (seen?.code === "23505") return; // Stripe retried an event we already handled.
  if (seen) throw new Error(seen.message);

  const total = money(amount, currency);
  await db.from("leads").insert({
    site_id: siteId,
    kind: "order",
    name: buyerName,
    email: buyerEmail,
    phone,
    message: `Paid ${how.toLowerCase()} order: ${quantity} x ${name}, ${total}${address ? `\nDeliver to: ${address}` : ""}`,
    fields: { paid: total, how, ...(address ? { address } : {}) },
    status: "new",
  });
  await notifyUser(site.owner_id, {
    title: `New ${how.toLowerCase()} order: ${total}`,
    body: `${quantity} x ${name}${buyerName ? ` for ${buyerName}` : ""} · ${site.name}`,
    url: `/dashboard/store?site=${siteId}`,
    tag: `order-${s.id}`,
  }).catch(() => 0);
  const ownerEmail = (site.owner as unknown as { email: string | null } | null)?.email;
  const app = process.env.NEXT_PUBLIC_APP_URL ?? "";
  if (ownerEmail) {
    await sendEmail(
      ownerEmail,
      `New ${how.toLowerCase()} order on ${site.name}: ${quantity} x ${name} (${total})`,
      `<p><strong>${how} order.</strong> You just sold <strong>${quantity} x ${escapeHtml(name)}</strong> for <strong>${escapeHtml(total)}</strong> on ${escapeHtml(site.name)}.</p><p>Customer: ${escapeHtml(buyerName || "—")} ${buyerEmail ? `(${escapeHtml(buyerEmail)})` : ""}${phone ? `<br>Phone: ${escapeHtml(phone)}` : ""}${address ? `<br>Deliver to: <strong>${escapeHtml(address)}</strong>` : ""}</p><p>The money goes to your Stripe account and is paid out to your bank.</p><p><a href="${app}/dashboard/store?site=${siteId}">See your orders</a></p>`,
      buyerEmail ? { replyTo: buyerEmail } : undefined,
    );
  }
  if (buyerEmail) {
    await sendEmail(
      buyerEmail,
      `Thanks for your order from ${site.name}`,
      `<p>${buyerName ? `Hi ${escapeHtml(buyerName.split(" ")[0])},` : "Hi,"}</p><p>Thanks for your order of <strong>${quantity} x ${escapeHtml(name)}</strong> (${escapeHtml(total)}). ${escapeHtml(site.name)} has your order${delivery ? ` and will deliver it${address ? ` to ${escapeHtml(address)}` : ""}` : " and will let you know when it's ready to pick up"}.</p><p>${escapeHtml(site.name)}</p>`,
      { fromName: site.name, ...(ownerEmail ? { replyTo: ownerEmail } : {}) },
    );
  }
}
