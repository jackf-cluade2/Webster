import "server-only";
import { hasActivePlan } from "@/lib/billing";
import { getPlan } from "@/lib/plans";
import { createServiceClient } from "@/lib/supabase/server";

// Online store and bookings (Professional and Webster Unlimited).
// Store payments go straight to the site owner's own Stripe account through Stripe Connect;
// Webster takes no cut. Published sites show the live products through serve-site.ts.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows from the untyped Supabase client
type Row = Record<string, any>;

/** The plan that covers a site (the payer's) includes the store and bookings, and is active. */
export async function planHasStore(site: { owner_id: string; billed_to: string | null }) {
  const { data: payer } = await createServiceClient()
    .from("profiles")
    .select("plan, plan_status, plan_expires_at")
    .eq("id", site.billed_to ?? site.owner_id)
    .single();
  return !!payer && hasActivePlan(payer) && !!getPlan(payer.plan ?? "")?.storeAndBookings;
}

/** A live site with its owner, for the public store and booking endpoints. */
export async function publicSite(siteId: string): Promise<Row | null> {
  if (!/^[0-9a-f-]{36}$/i.test(siteId)) return null;
  const { data } = await createServiceClient()
    .from("sites")
    .select("id, name, slug, custom_domain, owner_id, billed_to, status, offline, store_enabled, store_settings, bookings_enabled, booking_settings, brand_kit, owner:profiles!sites_owner_id_fkey(email, stripe_connect_id, stripe_connect_ready)")
    .eq("id", siteId)
    .maybeSingle();
  return data && !data.offline && (data.status === "live" || data.status === "building") ? data : null;
}

export const CURRENCIES = ["usd", "eur", "gbp", "cad", "aud", "nzd"];

/** How customers get what they buy: picked up, delivered, or either (they choose at checkout). */
export type StoreSettings = { pickup: boolean; delivery: boolean; delivery_fee_cents: number; delivery_country: string; pickup_note: string; delivery_note: string };
export const DELIVERY_COUNTRIES = ["US", "CA", "GB", "IE", "AU", "NZ", "DE", "FR", "ES", "IT", "NL", "MX"];

export function readStoreSettings(v: unknown): StoreSettings {
  const s = (v && typeof v === "object" ? v : {}) as Partial<StoreSettings>;
  const delivery = s.delivery === true;
  return {
    pickup: s.pickup !== false || !delivery,
    delivery,
    delivery_fee_cents: Math.min(100000, Math.max(0, Math.round(Number(s.delivery_fee_cents) || 0))),
    delivery_country: DELIVERY_COUNTRIES.includes(String(s.delivery_country)) ? String(s.delivery_country) : "US",
    pickup_note: String(s.pickup_note ?? "").slice(0, 200),
    delivery_note: String(s.delivery_note ?? "").slice(0, 200),
  };
}

export function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
}

/** "12.50" or "12" -> 1250. Null when it isn't a price. */
export function parsePrice(v: string): number | null {
  const clean = v.replace(/[^0-9.]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

export const cors = { "Access-Control-Allow-Origin": "*" };
