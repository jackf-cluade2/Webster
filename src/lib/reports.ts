import "server-only";
import { createServiceClient } from "@/lib/supabase/server";

// Numbers behind the monthly results report, the growth dashboard and each site's results card.

export const monthOf = (d = new Date()) => d.toISOString().slice(0, 7);
export function prevMonth(month: string) {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return monthOf(d);
}
export function monthRange(month: string) {
  const start = new Date(`${month}-01T00:00:00Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { start, end, startDay: start.toISOString().slice(0, 10), endDay: end.toISOString().slice(0, 10) };
}
export const monthName = (month: string) => new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

export type SiteStats = { visits: number; topPage: string; leads: number; bookings: number; orders: number };
const empty = (): SiteStats => ({ visits: 0, topPage: "/", leads: 0, bookings: 0, orders: 0 });

/** Visits, top page and form submissions per site for one month. */
/** days: only count the first N days of the month (to compare month-to-date with the same days last month). */
export async function siteStats(siteIds: string[], month: string, days?: number): Promise<Map<string, SiteStats>> {
  const out = new Map(siteIds.map((id) => [id, empty()]));
  if (!siteIds.length) return out;
  const db = createServiceClient();
  const range = monthRange(month);
  const start = range.start;
  const end = days ? new Date(Math.min(range.end.getTime(), start.getTime() + days * 86400_000)) : range.end;
  const startDay = range.startDay;
  const endDay = end.toISOString().slice(0, 10);
  const [{ data: visits }, { data: leads }] = await Promise.all([
    db.from("site_visits").select("site_id, path, count").in("site_id", siteIds).gte("day", startDay).lt("day", endDay).limit(50000),
    db.from("leads").select("site_id, kind").in("site_id", siteIds).gte("created_at", start.toISOString()).lt("created_at", end.toISOString()).limit(50000),
  ]);
  const pages = new Map<string, Map<string, number>>();
  for (const v of visits ?? []) {
    const s = out.get(v.site_id)!;
    s.visits += v.count;
    const m = pages.get(v.site_id) ?? new Map<string, number>();
    m.set(v.path, (m.get(v.path) ?? 0) + v.count);
    pages.set(v.site_id, m);
  }
  for (const [id, m] of pages) out.get(id)!.topPage = [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "/";
  for (const l of leads ?? []) {
    const s = out.get(l.site_id)!;
    if (l.kind === "booking") s.bookings += 1;
    else if (l.kind === "order") s.orders += 1;
    else s.leads += 1;
  }
  return out;
}

/** Plain-language name for a tracked page, e.g. "/#menu" becomes "Menu section". */
export function pageLabel(path: string) {
  const hash = path.split("#")[1];
  if (hash) return `${hash.replace(/[-_]/g, " ").replace(/^\w/, (c) => c.toUpperCase())} section`;
  return path === "/" ? "Home page" : path;
}

/** "1 lead", "3 leads", "0 leads". */
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Percent change, or null when there was nothing before. */
export function change(now: number, before: number) {
  if (!before) return null;
  return Math.round(((now - before) / before) * 100);
}
