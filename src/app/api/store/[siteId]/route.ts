import { NextResponse } from "next/server";
import { cors, planHasStore, publicSite, readStoreSettings } from "@/lib/store";
import { publicSiteUrl } from "@/lib/domains";
import { getStripe } from "@/lib/stripe";
import { createServiceClient } from "@/lib/supabase/server";

// The store on a published site (see serve-site.ts).
//   GET                                       -> { products, pickup, delivery, deliveryFee, pickupNote, deliveryNote }
//   POST (form: product, quantity, fulfillment) -> { url } a Stripe Checkout page; the money goes to the owner's Stripe account.
// Delivery orders collect the address and phone number at checkout and add the delivery fee.

async function openStore(siteId: string) {
  const site = await publicSite(siteId);
  if (!site || !site.store_enabled) return null;
  const owner = site.owner as { stripe_connect_id: string | null; stripe_connect_ready: boolean } | null;
  if (!owner?.stripe_connect_id || !owner.stripe_connect_ready) return null;
  if (!(await planHasStore(site as { owner_id: string; billed_to: string | null }))) return null;
  return { site, account: owner.stripe_connect_id };
}

export async function GET(_request: Request, ctx: RouteContext<"/api/store/[siteId]">) {
  const { siteId } = await ctx.params;
  const store = await openStore(siteId);
  if (!store) return NextResponse.json({ products: [] }, { headers: cors });
  const how = readStoreSettings(store.site.store_settings);
  const { data } = await createServiceClient()
    .from("products")
    .select("id, name, description, price_cents, currency, image_url")
    .eq("site_id", siteId)
    .eq("active", true)
    .order("sort")
    .order("created_at");
  return NextResponse.json(
    { products: (data ?? []).map((p) => ({ id: p.id, name: p.name, description: p.description, price: p.price_cents, currency: p.currency, image: p.image_url })), pickup: how.pickup, delivery: how.delivery, deliveryFee: how.delivery_fee_cents, pickupNote: how.pickup_note, deliveryNote: how.delivery_note },
    { headers: { ...cors, "Cache-Control": "public, s-maxage=30" } },
  );
}

export async function POST(request: Request, ctx: RouteContext<"/api/store/[siteId]">) {
  const { siteId } = await ctx.params;
  const store = await openStore(siteId);
  if (!store) return NextResponse.json({ error: "This shop isn't open right now." }, { status: 404, headers: cors });
  const form = await request.formData().catch(() => null);
  const productId = String(form?.get("product") ?? "");
  const quantity = Math.min(20, Math.max(1, Math.floor(Number(form?.get("quantity") ?? 1)) || 1));
  const { data: product } = await createServiceClient()
    .from("products")
    .select("id, name, description, price_cents, currency, image_url")
    .eq("id", /^[0-9a-f-]{36}$/i.test(productId) ? productId : "00000000-0000-0000-0000-000000000000")
    .eq("site_id", siteId)
    .eq("active", true)
    .maybeSingle();
  if (!product) return NextResponse.json({ error: "That item isn't available any more." }, { status: 404, headers: cors });
  const how = readStoreSettings(store.site.store_settings);
  const delivery = how.delivery && (form?.get("fulfillment") === "delivery" || !how.pickup);

  const back = publicSiteUrl(store.site.slug, store.site.custom_domain);
  const page = String(form?.get("_page") ?? "");
  const returnTo = page.startsWith(back) ? page.split("?")[0].split("#")[0] : back;
  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity,
          price_data: {
            currency: product.currency,
            unit_amount: product.price_cents,
            product_data: { name: product.name, ...(product.description ? { description: product.description.slice(0, 500) } : {}), ...(product.image_url ? { images: [product.image_url] } : {}) },
          },
        },
      ],
      payment_intent_data: { description: `${store.site.name}: ${product.name} (${delivery ? "delivery" : "pickup"})` },
      phone_number_collection: { enabled: true },
      ...(delivery
        ? {
            shipping_address_collection: { allowed_countries: [how.delivery_country as "US"] },
            shipping_options: [{ shipping_rate_data: { type: "fixed_amount" as const, display_name: "Delivery", fixed_amount: { amount: how.delivery_fee_cents, currency: product.currency } } }],
          }
        : {}),
      custom_text: { submit: { message: delivery ? `Delivery${how.delivery_note ? `: ${how.delivery_note}` : ""}` : `Pickup${how.pickup_note ? `: ${how.pickup_note}` : ""}` } },
      success_url: `${returnTo}?order=thanks`,
      cancel_url: returnTo,
      metadata: { kind: "store_order", site_id: siteId, product_id: product.id, quantity: String(quantity), fulfillment: delivery ? "delivery" : "pickup" },
    },
    // A direct charge on the business's own Stripe account: it gets the money, pays Stripe's card fee and handles refunds.
    { stripeAccount: store.account });
    return NextResponse.json({ url: session.url }, { headers: cors });
  } catch (err) {
    console.error("Store checkout failed", siteId, err);
    return NextResponse.json({ error: "Checkout isn't available right now. Please try again soon." }, { status: 502, headers: cors });
  }
}
