import { createServiceClient } from "@/lib/supabase/server";

// Everyone who reached a customer's sites: form messages, orders and bookings, one row per email.
export type Customer = {
  email: string;
  name: string;
  phone: string;
  sites: string[];
  messages: number;
  orders: number;
  spentCents: number;
  bookings: number;
  lastSeen: string;
};

const NONE = ["00000000-0000-0000-0000-000000000000"];

export async function customersFor(sites: { id: string; name: string }[]): Promise<Customer[]> {
  const ids = sites.length ? sites.map((s) => s.id) : NONE;
  const db = createServiceClient();
  const [{ data: leads }, { data: orders }, { data: bookings }] = await Promise.all([
    db.from("leads").select("site_id, kind, name, email, phone, created_at").in("site_id", ids).eq("kind", "contact").neq("email", "").limit(5000),
    db.from("orders").select("site_id, customer_name, customer_email, amount_cents, status, created_at").in("site_id", ids).neq("customer_email", "").limit(5000),
    db.from("bookings").select("site_id, name, email, phone, status, created_at").in("site_id", ids).limit(5000),
  ]);
  const siteName = new Map(sites.map((s) => [s.id, s.name]));
  const byEmail = new Map<string, Customer>();
  const touch = (email: string, siteId: string, at: string, name: string, phone = "") => {
    const key = email.trim().toLowerCase();
    let c = byEmail.get(key);
    if (!c) {
      c = { email: key, name: "", phone: "", sites: [], messages: 0, orders: 0, spentCents: 0, bookings: 0, lastSeen: at };
      byEmail.set(key, c);
    }
    if (name && !c.name) c.name = name;
    if (phone && !c.phone) c.phone = phone;
    const sn = siteName.get(siteId);
    if (sn && !c.sites.includes(sn)) c.sites.push(sn);
    if (at > c.lastSeen) c.lastSeen = at;
    return c;
  };
  for (const l of leads ?? []) touch(l.email, l.site_id, l.created_at, l.name, l.phone).messages++;
  for (const o of orders ?? []) {
    const c = touch(o.customer_email, o.site_id, o.created_at, o.customer_name);
    c.orders++;
    if (o.status !== "refunded") c.spentCents += o.amount_cents;
  }
  for (const b of bookings ?? []) {
    const c = touch(b.email, b.site_id, b.created_at, b.name, b.phone);
    if (b.status !== "canceled") c.bookings++;
  }
  return [...byEmail.values()].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
}
