import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { notifyUser } from "@/lib/push";
import { formatWhen, freeSlots, readSettings, todayIn, addDays } from "@/lib/bookings";
import { escapeHtml, sendEmail } from "@/lib/email";
import { cors, planHasStore, publicSite } from "@/lib/store";
import { validEmail } from "@/lib/transfers";
import { createServiceClient } from "@/lib/supabase/server";

// Online bookings on a published site (see serve-site.ts).
//   GET                         -> { services, timezone, firstDate, lastDate }
//   GET ?service=0&date=Y-M-D   -> { slots: [{ start, label }] }
//   POST (form: service, start, name, email, phone, party, note) -> { ok, when }
// A reservation needs a party size and a phone call needs a phone number.

async function openBookings(siteId: string) {
  const site = await publicSite(siteId);
  if (!site || !site.bookings_enabled) return null;
  if (!(await planHasStore(site as { owner_id: string; billed_to: string | null }))) return null;
  return { site, settings: readSettings(site.booking_settings) };
}

async function taken(siteId: string, date: string) {
  const from = new Date(Date.parse(`${addDays(date, -1)}T00:00:00Z`)).toISOString();
  const to = new Date(Date.parse(`${addDays(date, 2)}T00:00:00Z`)).toISOString();
  const { data } = await createServiceClient()
    .from("bookings")
    .select("starts_at, ends_at")
    .eq("site_id", siteId)
    .eq("status", "confirmed")
    .gte("starts_at", from)
    .lt("starts_at", to);
  return data ?? [];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request, ctx: RouteContext<"/api/bookings/[siteId]">) {
  const { siteId } = await ctx.params;
  const open = await openBookings(siteId);
  if (!open) return NextResponse.json({ services: [] }, { headers: cors });
  const { settings } = open;
  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? "";
  const service = settings.services[Number(url.searchParams.get("service") ?? -1)];
  if (service && DATE.test(date)) {
    const slots = freeSlots(settings, service, date, await taken(siteId, date)).map((s) => ({
      start: new Date(s.start).toISOString(),
      label: new Intl.DateTimeFormat("en-US", { timeZone: settings.timezone, hour: "numeric", minute: "2-digit" }).format(new Date(s.start)),
    }));
    return NextResponse.json({ slots }, { headers: cors });
  }
  const first = todayIn(settings.timezone);
  return NextResponse.json(
    {
      services: settings.services.map((s, i) => ({ id: i, name: s.name, minutes: s.minutes, price: s.price, kind: s.kind })),
      timezone: settings.timezone,
      firstDate: first,
      lastDate: addDays(first, settings.days_ahead),
    },
    { headers: cors },
  );
}

export async function POST(request: Request, ctx: RouteContext<"/api/bookings/[siteId]">) {
  const { siteId } = await ctx.params;
  const open = await openBookings(siteId);
  if (!open) return NextResponse.json({ error: "Online booking isn't open right now." }, { status: 404, headers: cors });
  const { site, settings } = open;
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Bad form" }, { status: 400, headers: cors });
  if (String(form.get("company_website") ?? "")) return NextResponse.json({ ok: true }, { headers: cors });

  const service = settings.services[Number(form.get("service") ?? -1)];
  const start = Date.parse(String(form.get("start") ?? ""));
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const phone = String(form.get("phone") ?? "").trim().slice(0, 40);
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  if (!service || !Number.isFinite(start)) return NextResponse.json({ error: "Please pick a service and a time." }, { status: 400, headers: cors });
  if (!name || !validEmail(email)) return NextResponse.json({ error: "Please enter your name and a valid email." }, { status: 400, headers: cors });
  const party = service.kind === "reservation" ? Math.round(Number(form.get("party"))) : null;
  if (party !== null && !(party >= 1 && party <= 100)) return NextResponse.json({ error: "Please say how many people are coming." }, { status: 400, headers: cors });
  if (service.kind === "call" && phone.replace(/\D/g, "").length < 6) return NextResponse.json({ error: "Please enter the phone number we should call." }, { status: 400, headers: cors });
  const what = `${service.name}${party ? ` for ${party}` : ""}`;

  // The time must still be one of the free times (open, not in the past, not taken).
  const date = todayIn(settings.timezone, start);
  const free = freeSlots(settings, service, date, await taken(siteId, date));
  const slot = free.find((s) => s.start === start);
  if (!slot) return NextResponse.json({ error: "Sorry, that time was just taken. Please pick another." }, { status: 409, headers: cors });

  const db = createServiceClient();
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const ipHash = createHash("sha256").update(`${ip}:${siteId}:${process.env.CRON_SECRET ?? "webster"}`).digest("hex").slice(0, 32);
  const { count } = await db
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("site_id", siteId)
    .eq("ip_hash", ipHash)
    .gte("created_at", new Date(Date.now() - 3600_000).toISOString());
  if ((count ?? 0) >= 5) return NextResponse.json({ error: "Too many bookings from here. Please call the business instead." }, { status: 429, headers: cors });

  const { data: booking, error } = await db
    .from("bookings")
    .insert({ site_id: siteId, service: service.name, kind: service.kind, party_size: party, starts_at: new Date(slot.start).toISOString(), ends_at: new Date(slot.end).toISOString(), name, email, phone, note, ip_hash: ipHash })
    .select("id")
    .single();
  if (error || !booking) return NextResponse.json({ error: "Sorry, that time was just taken. Please pick another." }, { status: 409, headers: cors });
  // Two people booking at once: recount, and the later booking gives the place back if it went over capacity.
  const { data: overlapping } = await db
    .from("bookings")
    .select("id, created_at")
    .eq("site_id", siteId)
    .eq("status", "confirmed")
    .lt("starts_at", new Date(slot.end).toISOString())
    .gt("ends_at", new Date(slot.start).toISOString())
    .order("created_at")
    .order("id");
  if ((overlapping ?? []).findIndex((b) => b.id === booking.id) >= service.capacity) {
    await db.from("bookings").delete().eq("id", booking.id);
    return NextResponse.json({ error: "Sorry, that time was just taken. Please pick another." }, { status: 409, headers: cors });
  }

  const when = formatWhen(slot.start, settings.timezone);
  // Shows in the leads inbox and the monthly report like every other booking.
  await db.from("leads").insert({ site_id: siteId, kind: "booking", name, email, phone, message: `Booked: ${what}, ${when}${note ? `\n${note}` : ""}`, fields: { service: service.name, when, ...(party ? { party: String(party) } : {}) }, ip_hash: ipHash });

  const ownerEmail = (site.owner as { email: string | null } | null)?.email;
  const app = process.env.NEXT_PUBLIC_APP_URL ?? "";
  await notifyUser((site as { owner_id: string }).owner_id, {
    title: `New booking: ${what}`,
    body: `${name}, ${when}${site.name ? ` · ${site.name}` : ""}`,
    url: `/dashboard/bookings?site=${siteId}`,
    tag: `booking-${booking.id}`,
  }).catch(() => 0);
  if (ownerEmail) {
    await sendEmail(
      ownerEmail,
      `New booking: ${what}, ${when}`,
      `<p><strong>${escapeHtml(name)}</strong> booked <strong>${escapeHtml(what)}</strong> on <strong>${escapeHtml(when)}</strong> through ${escapeHtml(site.name)}.</p><p>Email: ${escapeHtml(email)}${phone ? `<br>Phone: ${escapeHtml(phone)}` : ""}${note ? `<br>Note: ${escapeHtml(note)}` : ""}</p>${service.kind === "call" ? `<p>You call them at the booked time.</p>` : ""}<p><a href="${app}/dashboard/bookings?site=${siteId}">See your calendar</a></p>`,
      { replyTo: email },
    );
  }
  await sendEmail(
    email,
    `You're booked: ${what} with ${site.name}`,
    `<p>Hi ${escapeHtml(name.split(" ")[0])},</p><p>You're booked for <strong>${escapeHtml(what)}</strong> on <strong>${escapeHtml(when)}</strong> (${escapeHtml(settings.timezone.replace(/_/g, " "))} time).${service.kind === "call" ? ` We'll call you at ${escapeHtml(phone)}.` : ""}</p><p>Need to change it? Just reply to this email.</p><p>${escapeHtml(site.name)}</p>`,
    { fromName: site.name, ...(ownerEmail ? { replyTo: ownerEmail } : {}) },
  );
  return NextResponse.json({ ok: true, when }, { headers: cors });
}
