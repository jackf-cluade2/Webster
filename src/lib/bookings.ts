// Online bookings: the owner's services, opening hours and time zone, and the free times customers can book.
// Pure functions here; the API routes load and save the data.

export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_LABELS: Record<Day, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

export type Service = { name: string; minutes: number; price: string };
export type BookingSettings = {
  timezone: string;
  services: Service[];
  /** Opening hours per day as "09:00-17:00", or "" when closed. */
  hours: Record<Day, string>;
  /** Earliest a customer can book, in hours from now. */
  notice_hours: number;
  /** How far ahead customers can book, in days. */
  days_ahead: number;
};

export const DEFAULT_SETTINGS: BookingSettings = {
  timezone: "America/New_York",
  services: [{ name: "Appointment", minutes: 60, price: "" }],
  hours: { mon: "09:00-17:00", tue: "09:00-17:00", wed: "09:00-17:00", thu: "09:00-17:00", fri: "09:00-17:00", sat: "", sun: "" },
  notice_hours: 2,
  days_ahead: 30,
};

export function validTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const HOURS = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]|24):([0-5]\d)$/;

export function readSettings(value: unknown): BookingSettings {
  const v = (value && typeof value === "object" ? value : {}) as Partial<BookingSettings>;
  const services = Array.isArray(v.services)
    ? v.services
        .filter((s) => s && typeof s.name === "string" && s.name.trim())
        .slice(0, 12)
        .map((s) => ({ name: String(s.name).trim().slice(0, 80), minutes: clamp(Number(s.minutes) || 60, 10, 600), price: String(s.price ?? "").slice(0, 20) }))
    : DEFAULT_SETTINGS.services;
  const hours = { ...DEFAULT_SETTINGS.hours };
  if (v.hours && typeof v.hours === "object") {
    for (const d of DAYS) {
      const h = String((v.hours as Record<string, unknown>)[d] ?? "").replace(/\s/g, "");
      hours[d] = HOURS.test(h) ? h : "";
    }
  }
  return {
    timezone: typeof v.timezone === "string" && validTimezone(v.timezone) ? v.timezone : DEFAULT_SETTINGS.timezone,
    services: services.length ? services : DEFAULT_SETTINGS.services,
    hours,
    notice_hours: clamp(Number(v.notice_hours ?? DEFAULT_SETTINGS.notice_hours), 0, 168),
    days_ahead: clamp(Number(v.days_ahead ?? DEFAULT_SETTINGS.days_ahead), 1, 365),
  };
}

export function validHours(h: string) {
  return h === "" || HOURS.test(h.replace(/\s/g, ""));
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, Math.round(n)));
}

/** Milliseconds the time zone is ahead of UTC at this moment. */
function offsetMs(ts: number, tz: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(new Date(ts))
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second);
  return asUtc - Math.floor(ts / 1000) * 1000;
}

/** A wall-clock time in a time zone ("2027-01-12", 9 * 60) as a UTC timestamp. */
export function zonedTime(date: string, minutes: number, tz: string) {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, minutes);
  let ts = guess - offsetMs(guess, tz);
  const again = offsetMs(ts, tz);
  if (guess - again !== ts) ts = guess - again;
  return ts;
}

/** The weekday of a calendar date ("2027-01-12"). */
export function dayOf(date: string): Day {
  const [y, m, d] = date.split("-").map(Number);
  return DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** Today's date in the business's time zone, as "YYYY-MM-DD". */
export function todayIn(tz: string, now = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
}

export function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * Free start times for one service on one date. Starts are every `step` minutes inside opening hours,
 * not in the past or inside the notice window, and not overlapping a confirmed booking.
 */
export function freeSlots(
  settings: BookingSettings,
  service: Service,
  date: string,
  taken: { starts_at: string; ends_at: string }[],
  now = Date.now(),
): { start: number; end: number }[] {
  const today = todayIn(settings.timezone, now);
  if (date < today || date > addDays(today, settings.days_ahead)) return [];
  const window = settings.hours[dayOf(date)];
  if (!window) return [];
  const [open, close] = window.split("-");
  const from = toMin(open);
  const to = toMin(close);
  const step = service.minutes <= 30 ? 15 : 30;
  const earliest = now + settings.notice_hours * 3600_000;
  const busy = taken.map((b) => [Date.parse(b.starts_at), Date.parse(b.ends_at)] as const);
  const slots: { start: number; end: number }[] = [];
  for (let t = from; t + service.minutes <= to; t += step) {
    const start = zonedTime(date, t, settings.timezone);
    const end = start + service.minutes * 60_000;
    if (start < earliest) continue;
    if (busy.some(([s, e]) => start < e && end > s)) continue;
    slots.push({ start, end });
  }
  return slots;
}

/** "Tue, Jan 12, 9:30 AM" in the business's time zone. */
export function formatWhen(ts: number | string, tz: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(ts));
}
