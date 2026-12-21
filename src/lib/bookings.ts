// Online bookings: the owner's services, opening hours and time zone, and the free times customers can book.
// Pure functions here; the API routes load and save the data.

export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_LABELS: Record<Day, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

/** What a customer is booking: a visit (haircut), a table or room (reservation) or a phone call. */
export const KINDS = ["appointment", "reservation", "call"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABELS: Record<Kind, string> = { appointment: "Appointment", reservation: "Reservation", call: "Phone call" };
export const readKind = (k: unknown): Kind => (KINDS.includes(k as Kind) ? (k as Kind) : "appointment");

export type Service = { name: string; minutes: number; price: string; kind: Kind; /** How many bookings can share a time (tables, seats). */ capacity: number };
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
  services: [{ name: "Appointment", minutes: 60, price: "", kind: "appointment", capacity: 1 }],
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
        .map((s) => ({ name: String(s.name).trim().slice(0, 80), minutes: clamp(Number(s.minutes) || 60, 10, 600), price: String(s.price ?? "").slice(0, 20), kind: readKind(s.kind), capacity: clamp(Number(s.capacity) || 1, 1, 100) }))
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
 * not in the past or inside the notice window, and overlapping fewer confirmed bookings than the service's capacity.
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
    if (busy.filter(([s, e]) => start < e && end > s).length >= service.capacity) continue;
    slots.push({ start, end });
  }
  return slots;
}

/** "Tue, Jan 12, 9:30 AM" in the business's time zone. */
export function formatWhen(ts: number | string, tz: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(ts));
}

/** The Monday on or before a calendar date. */
export function mondayOf(date: string) {
  const back = (DAYS.indexOf(dayOf(date)) + 6) % 7;
  return addDays(date, -back);
}

/** Minutes since midnight of a moment, on the clock of a time zone. */
export function clockMinutes(ts: number, tz: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]),
  );
  return (Number(p.hour) % 24) * 60 + Number(p.minute);
}

export type CalendarBooking = { starts_at: string; ends_at: string };
export type CalendarDay<B> = {
  date: string;
  day: Day;
  /** Opening hours in minutes since midnight, or null when closed. */
  open: { from: number; to: number } | null;
  /** lane and lanes place bookings that overlap side by side. */
  bookings: { booking: B; from: number; to: number; lane: number; lanes: number }[];
  /** Open minutes with nothing booked that customers can still book (not in the past). */
  freeMinutes: number;
  past: boolean;
};

/**
 * One week (Monday first) for the owner's calendar: each day's opening hours, what's booked and how much is still free.
 * `from` and `to` are the hours the grid should span, covering every open window and booking.
 */
export function weekCalendar<B extends CalendarBooking>(settings: BookingSettings, monday: string, bookings: B[], now = Date.now()) {
  const tz = settings.timezone;
  const today = todayIn(tz, now);
  const nowMin = clockMinutes(now, tz);
  const days: CalendarDay<B>[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i);
    const day = dayOf(date);
    const window = settings.hours[day];
    const open = window ? { from: toMin(window.split("-")[0]), to: toMin(window.split("-")[1]) } : null;
    const mine = bookings
      .filter((b) => todayIn(tz, Date.parse(b.starts_at)) === date)
      .map((b) => {
        const from = clockMinutes(Date.parse(b.starts_at), tz);
        const sameDay = todayIn(tz, Date.parse(b.ends_at)) === date;
        return { booking: b, from, to: sameDay ? Math.max(from + 5, clockMinutes(Date.parse(b.ends_at), tz)) : 24 * 60, lane: 0, lanes: 1 };
      })
      .sort((a, b) => a.from - b.from);
    // Overlapping bookings sit side by side: each takes the first free lane, and a cluster shares its lane count.
    let cluster: typeof mine = [];
    let clusterEnd = -1;
    const close = () => cluster.forEach((x) => (x.lanes = Math.max(...cluster.map((y) => y.lane)) + 1));
    for (const b of mine) {
      if (b.from >= clusterEnd) {
        close();
        cluster = [];
      }
      const used = new Set(cluster.filter((x) => x.to > b.from).map((x) => x.lane));
      while (used.has(b.lane)) b.lane++;
      cluster.push(b);
      clusterEnd = Math.max(clusterEnd, b.to);
    }
    close();
    let freeMinutes = 0;
    if (open && date >= today) {
      const start = date === today ? Math.max(open.from, nowMin) : open.from;
      const room = Math.max(...settings.services.map((s) => s.capacity));
      for (let m = start; m < open.to; m++) if (mine.filter((b) => m >= b.from && m < b.to).length < room) freeMinutes++;
    }
    days.push({ date, day, open, bookings: mine, freeMinutes, past: date < today });
  }
  const starts = days.flatMap((d) => [...(d.open ? [d.open.from] : []), ...d.bookings.map((b) => b.from)]);
  const ends = days.flatMap((d) => [...(d.open ? [d.open.to] : []), ...d.bookings.map((b) => b.to)]);
  const from = starts.length ? Math.floor(Math.min(...starts) / 60) * 60 : 9 * 60;
  const to = ends.length ? Math.ceil(Math.max(...ends) / 60) * 60 : 17 * 60;
  return { days, from, to: Math.max(to, from + 60), today, nowMin };
}
