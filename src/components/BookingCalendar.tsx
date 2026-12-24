import Link from "next/link";
import { card, ghostBtn } from "@/components/DashboardShell";
import { addDays, mondayOf, readKind, weekCalendar, type BookingSettings } from "@/lib/bookings";

const PX_PER_MIN = 0.9;
const clock = (m: number) => {
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};
const hrs = (m: number) => (m >= 60 ? `${Math.round(m / 30) / 2}h` : `${m}m`);

/** A week grid: open hours in green outline, bookings as solid blocks, closed days hatched. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows from the untyped Supabase client
export function BookingCalendar({ siteId, settings, monday, bookings }: { siteId: string; settings: BookingSettings; monday: string; bookings: ({ starts_at: string; ends_at: string } & Record<string, any>)[] }) {
  const cal = weekCalendar(settings, monday, bookings);
  const height = (cal.to - cal.from) * PX_PER_MIN;
  const y = (m: number) => (Math.min(Math.max(m, cal.from), cal.to) - cal.from) * PX_PER_MIN;
  const label = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(new Date(`${d}T12:00:00Z`));
  const link = (w: string) => `/dashboard/bookings?site=${siteId}&week=${w}#calendar`;
  const booked = cal.days.reduce((n, d) => n + d.bookings.length, 0);
  const hours = Array.from({ length: (cal.to - cal.from) / 60 + 1 }, (_, i) => cal.from + i * 60);
  return (
    <section className={card} id="calendar" data-booking-calendar>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">Calendar</h2>
          <p className="text-sm text-slate-400">
            Week of {label(monday, { month: "long", day: "numeric" })} · {booked} booked · {hrs(cal.days.reduce((n, d) => n + d.freeMinutes, 0))} still free
          </p>
        </div>
        <nav className="flex flex-wrap gap-2 text-sm [&>a]:whitespace-nowrap [&>a]:px-2.5 sm:[&>a]:px-3" aria-label="Change week">
          <Link href={link(addDays(monday, -7))} className={ghostBtn}>← Last week</Link>
          <Link href={link(mondayOf(cal.today))} className={ghostBtn}>This week</Link>
          <Link href={link(addDays(monday, 7))} className={ghostBtn}>Next week →</Link>
        </nav>
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-emerald/50 bg-emerald/10" /> Open and free</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald" /> Booked</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[repeating-linear-gradient(45deg,#334155_0_3px,transparent_3px_6px)]" /> Closed</span>
      </div>
      <div className="mt-4">
        <div className="grid grid-cols-[2rem_repeat(7,minmax(0,1fr))] gap-x-0.5 sm:grid-cols-[3rem_repeat(7,minmax(0,1fr))] sm:gap-x-1">
          <div />
          {cal.days.map((d) => (
            <div key={d.date} className={`pb-2 text-center text-xs max-sm:text-[9px] max-sm:leading-tight max-sm:tracking-tighter ${d.date === cal.today ? "text-emerald" : "text-slate-400"}`}>
              <div className="font-semibold">{label(d.date, { weekday: "short" })} <span className="max-sm:block">{label(d.date, { day: "numeric" })}</span></div>
              <div>{d.open ? `${d.bookings.length} booked` : "Closed"}{d.open && !d.past && <><span className="max-sm:hidden"> · </span><span className="max-sm:block">{hrs(d.freeMinutes)} free</span></>}</div>
            </div>
          ))}
          <div className="relative" style={{ height }}>
            {hours.map((m) => (
              <span key={m} className="absolute right-1 -translate-y-1/2 text-[10px] text-slate-400" style={{ top: y(m) }}>{clock(m)}</span>
            ))}
          </div>
          {cal.days.map((d) => (
            <div
              key={d.date}
              className={`relative overflow-hidden rounded-lg border border-white/5 ${d.open ? "bg-obsidian/40" : "bg-[repeating-linear-gradient(45deg,#1e293b_0_6px,transparent_6px_12px)]"} ${d.past ? "opacity-50" : ""}`}
              style={{ height, backgroundImage: d.open ? `repeating-linear-gradient(to bottom, rgba(255,255,255,.05) 0 1px, transparent 1px ${60 * PX_PER_MIN}px)` : undefined }}
            >
              {d.open && (
                <div
                  className="absolute inset-x-0.5 rounded-md border border-emerald/40 bg-emerald/10"
                  style={{ top: y(d.open.from), height: y(d.open.to) - y(d.open.from) }}
                  title={`Open ${clock(d.open.from)} to ${clock(d.open.to)}`}
                />
              )}
              {d.date === cal.today && cal.nowMin > cal.from && cal.nowMin < cal.to && (
                <div className="absolute inset-x-0 z-20 border-t-2 border-red-400" style={{ top: y(cal.nowMin) }} aria-label="Now" />
              )}
              {d.bookings.map(({ booking: b, from, to, lane, lanes }) => (
                <div
                  key={b.id}
                  className="absolute z-10 overflow-hidden rounded-md border border-obsidian/40 bg-emerald px-0.5 py-0.5 text-[9px] leading-tight sm:px-1.5 sm:text-[11px] text-obsidian shadow"
                  style={{ top: y(from), height: Math.max(y(to) - y(from), 16), left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
                  title={`${clock(from)} to ${clock(to)} · ${b.service}${b.party_size ? ` for ${b.party_size}` : ""} · ${b.name}${b.phone ? ` · ${b.phone}` : ""}`}
                  data-calendar-booking
                >
                  <div className="font-semibold">{clock(from)} {readKind(b.kind) === "call" ? "📞 " : ""}{b.name}</div>
                  <div>{b.service}{b.party_size ? ` · ${b.party_size} people` : ""}</div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-400">Times are in {settings.timezone.replace(/_/g, " ")} time. Every booking is listed in full below.</p>
    </section>
  );
}
