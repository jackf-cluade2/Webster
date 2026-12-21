"use server";
import { redirect } from "next/navigation";
import { siteRole } from "@/lib/access";
import { CURRENCIES, parsePrice, planHasStore, readStoreSettings } from "@/lib/store";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// Store and booking settings. The owner or a helper who kept access can change them; the plan that pays for the site must include them.

async function siteFor(formData: FormData, page: "store" | "bookings") {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const siteId = String(formData.get("site_id") ?? "");
  const found = await siteRole(user.id, siteId);
  if (!found) redirect(`/dashboard/${page}`);
  return found.site;
}
const go = (page: string, siteId: string, q: string, hash = "") => redirect(`/dashboard/${page}?site=${siteId}&${q}${hash}`);

/** Turns the store or bookings on or off for one site. Turning one on adds its page to the site on the next update. */
export async function toggleFeature(formData: FormData) {
  const feature = formData.get("feature") === "bookings" ? "bookings" : "store";
  const site = await siteFor(formData, feature);
  const on = formData.get("on") === "1";
  if (on && !(await planHasStore(site as { owner_id: string; billed_to: string | null }))) {
    go(feature, site.id, `error=${encodeURIComponent("The online store and bookings come with Professional and Webster Unlimited.")}`);
  }
  await createServiceClient().from("sites").update({ [feature === "store" ? "store_enabled" : "bookings_enabled"]: on }).eq("id", site.id);
  go(feature, site.id, `saved=${feature}-${on ? "on" : "off"}`);
}

export async function saveProduct(formData: FormData) {
  const site = await siteFor(formData, "store");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const price = parsePrice(String(formData.get("price") ?? ""));
  const currency = CURRENCIES.includes(String(formData.get("currency"))) ? String(formData.get("currency")) : "usd";
  const image = String(formData.get("image_url") ?? "").trim();
  if (!name) go("store", site.id, `error=${encodeURIComponent("Give the product a name.")}`, "#products");
  if (price === null || price < 50) go("store", site.id, `error=${encodeURIComponent("Enter a price of at least 0.50, like 12.50.")}`, "#products");
  const uploaded = image ? (await createServiceClient().from("site_media").select("id").eq("site_id", site.id).eq("url", image).maybeSingle()).data : null;
  if (image && !uploaded && !/^https:\/\/[^\s"'<>]+$/.test(image)) go("store", site.id, `error=${encodeURIComponent("The photo must be a link starting with https://, or pick one of your uploaded photos.")}`, "#products");
  const row = {
    site_id: site.id,
    name,
    description: String(formData.get("description") ?? "").trim().slice(0, 600),
    price_cents: price!,
    currency,
    image_url: image || null,
    active: formData.get("active") !== "off",
  };
  const db = createServiceClient();
  const id = String(formData.get("product_id") ?? "");
  if (id) await db.from("products").update(row).eq("id", id).eq("site_id", site.id);
  else await db.from("products").insert(row);
  go("store", site.id, "saved=product", "#products");
}

export async function deleteProduct(formData: FormData) {
  const site = await siteFor(formData, "store");
  await createServiceClient().from("products").delete().eq("id", String(formData.get("product_id"))).eq("site_id", site.id);
  go("store", site.id, "saved=product-deleted", "#products");
}

/** Pickup, delivery or both, and what each costs or needs. */
export async function saveStoreSettings(formData: FormData) {
  const site = await siteFor(formData, "store");
  const pickup = formData.get("pickup") === "on";
  const delivery = formData.get("delivery") === "on";
  if (!pickup && !delivery) go("store", site.id, `error=${encodeURIComponent("Pick pickup, delivery or both.")}`, "#fulfillment");
  const fee = parsePrice(String(formData.get("delivery_fee") ?? "") || "0");
  if (fee === null) go("store", site.id, `error=${encodeURIComponent("Enter a delivery fee like 5 or 4.50, or 0 for free delivery.")}`, "#fulfillment");
  const settings = readStoreSettings({
    pickup,
    delivery,
    delivery_fee_cents: fee,
    delivery_country: String(formData.get("delivery_country") ?? ""),
    pickup_note: String(formData.get("pickup_note") ?? "").trim(),
    delivery_note: String(formData.get("delivery_note") ?? "").trim(),
  });
  await createServiceClient().from("sites").update({ store_settings: settings }).eq("id", site.id);
  go("store", site.id, "saved=store-settings", "#fulfillment");
}

export async function markOrder(formData: FormData) {
  const site = await siteFor(formData, "store");
  const status = formData.get("status") === "fulfilled" ? "fulfilled" : "paid";
  await createServiceClient().from("orders").update({ status }).eq("id", String(formData.get("order_id"))).eq("site_id", site.id);
  go("store", site.id, "saved=order", "#orders");
}
