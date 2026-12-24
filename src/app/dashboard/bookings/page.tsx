import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, ghostBtn, input, primaryBtn } from "@/components/DashboardShell";
import { BookingCalendar } from "@/components/BookingCalendar";
import { PlanGate, SitePicker } from "@/components/SitePicker";
import { SubmitButton } from "@/components/SubmitButton";
import { workableSites } from "@/lib/access";
import { DAYS, DAY_LABELS, KINDS, KIND_LABELS, addDays, formatWhen, mondayOf, readKind, readSettings, todayIn, zonedTime, type Day, type Service } from "@/lib/bookings";
import { planHasStore } from "@/lib/store";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { toggleFeature } from "../store/actions";
import { cancelBooking, saveBookingSettings } from "./actions";

export const metadata = { title: "Bookings · Webster" };
export const instant = false;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
/** Bookings that started up to an hour ago still show, so a current appointment doesn't vanish. */
function anHourAgo() {
  return new Date(Date.now() - 3600_000).toISOString();
}

// Monday first, the way most people read a week.
const WEEK: Day[] = [...DAYS.slice(1), DAYS[0]];

function zones(current: string) {
  let list: string[] = [];
  try {
    list = Intl.supportedValuesOf("timeZone");
  } catch {
    list = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Europe/London", "Australia/Sydney"];
  }
  return list.includes(current) ? list : [current, ...list];
}

const MINUTES = [15, 20, 30, 45, 60, 75, 90, 120, 180, 240];

/** One bookable service. Every box has its name above it, so it reads the same on a phone. */
function ServiceRow({ s, i }: { s: Service; i: number }) {
  const label = "block min-w-0 text-xs text-slate-400";
  return (
    <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 p-3 sm:grid-cols-4">
      <label className={`${label} col-span-2 sm:col-span-4`}>Name
        <input name="service_name" defaultValue={s.name} placeholder={i === 0 ? "Haircut, Table for dinner, Intro call" : "Another service"} className={input} />
      </label>
      <label className={label}>Type
        <select name="service_kind" defaultValue={s.kind} className={input}>
          {KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
        </select>
      </label>
      <label className={label}>Length
        <select name="service_minutes" defaultValue={String(s.minutes)} className={input}>
          {MINUTES.concat(MINUTES.includes(s.minutes) ? [] : [s.minutes]).map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} hr`}</option>)}
        </select>
      </label>
      <label className={label}>Price (optional)
        <input name="service_price" defaultValue={s.price} placeholder="$40" className={input} />
      </label>
      <label className={label}>At once
        <input name="service_capacity" type="number" min={1} max={100} defaultValue={s.capacity} title="How many can book the same time, like tables or seats" className={input} />
      </label>
    </div>
  );
}

export default async function BookingsPage({ searchParams }: PageProps<"/dashboard/bookings">) {
  await connection();
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/bookings");

  const sites = await workableSites(user.id);
  const db = createServiceClient();
  const siteId = sites.find((s) => s.id === str(sp.site))?.id ?? sites[0]?.id;
  const site = siteId ? (await db.from("sites").select("*").eq("id", siteId).single()).data : null;

  return (
    <DashboardShell>
      <h1 className="text-2xl sm:text-3xl font-bold text-white">Bookings</h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        Let customers book appointments, reservations or phone calls on your website. They pick a free time, and you both get an email. Your calendar shows when you&apos;re open, what&apos;s booked and what&apos;s still free.
      </p>
      <div className="mt-6"><Notice error={str(sp.error)} saved={str(sp.saved)} /></div>
      {!site ? (
        <p className={`${card} mt-6 text-slate-300`}>Create a site first, then come back to set up bookings. <Link href="/dashboard" className="text-emerald hover:underline">Go to My sites</Link></p>
      ) : (
        <BookingsForSite site={site} sites={sites} week={str(sp.week)} />
      )}
    </DashboardShell>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows from the untyped Supabase client
async function BookingsForSite({ site, sites, week }: { site: Record<string, any>; sites: { id: string; name: string }[]; week: string | null }) {
  const allowed = await planHasStore(site as { owner_id: string; billed_to: string | null });
  const settings = readSettings(site.booking_settings);
  const { data: upcoming } = await createServiceClient()
    .from("bookings")
    .select("*")
    .eq("site_id", site.id)
    .eq("status", "confirmed")
    .gte("starts_at", anHourAgo())
    .order("starts_at")
    .limit(100);
  const monday = mondayOf(week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : todayIn(settings.timezone));
  const { data: weekRows } = await createServiceClient()
    .from("bookings")
    .select("*")
    .eq("site_id", site.id)
    .eq("status", "confirmed")
    .gte("starts_at", new Date(zonedTime(monday, 0, settings.timezone)).toISOString())
    .lt("starts_at", new Date(zonedTime(addDays(monday, 7), 0, settings.timezone)).toISOString())
    .order("starts_at")
    .limit(500);
  const blank = { name: "", minutes: 60, price: "", kind: settings.services[0]?.kind ?? "appointment", capacity: 1 };
  const rows = [...settings.services, blank, blank].slice(0, 12);
  const shown = Math.max(1, settings.services.length);

  return (
    <>
      <SitePicker sites={sites} current={site.id} base="/dashboard/bookings" />
      {!allowed ? (
        <PlanGate what="Bookings and the online store" />
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <BookingCalendar siteId={site.id} settings={settings} monday={monday} bookings={weekRows ?? []} />

            <section className={card} id="upcoming">
              <h2 className="text-xl font-semibold text-white">Upcoming bookings</h2>
              {upcoming?.length ? (
                <ul className="mt-4 space-y-3">
                  {upcoming.map((b) => (
                    <li key={b.id} className="rounded-xl border border-white/10 bg-obsidian/40 p-4" data-booking-row>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-medium text-white">{formatWhen(b.starts_at, settings.timezone)}</p>
                          <p className="text-sm text-slate-300">{KIND_LABELS[readKind(b.kind)]}: {b.service}{b.party_size ? ` for ${b.party_size}` : ""} · {Math.round((Date.parse(b.ends_at) - Date.parse(b.starts_at)) / 60000)} min</p>
                          <p className="mt-1 text-sm text-slate-400">
                            {b.name} · <a href={`mailto:${b.email}`} className="text-emerald hover:underline">{b.email}</a>
                            {b.phone && <> · <a href={`tel:${b.phone}`} className="text-emerald hover:underline">{b.phone}</a></>}
                          </p>
                          {b.note && <p className="mt-1 text-sm text-slate-400">&ldquo;{b.note}&rdquo;</p>}
                        </div>
                        <details className="text-sm">
                          <summary className="cursor-pointer text-slate-400 hover:text-white">Cancel</summary>
                          <form action={cancelBooking} className="mt-2 w-64 space-y-2">
                            <input type="hidden" name="site_id" value={site.id} />
                            <input type="hidden" name="booking_id" value={b.id} />
                            <label className="flex items-center gap-2 text-slate-300"><input type="checkbox" name="tell" defaultChecked className="accent-emerald" /> Email {b.name.split(" ")[0]} about it</label>
                            <input name="reason" placeholder="Reason (optional)" className={input} />
                            <button className="rounded-full border border-red-400/40 px-4 py-1.5 text-red-200 hover:bg-red-400/10">Cancel booking</button>
                          </form>
                        </details>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-400">No bookings yet. New ones show here, in your leads inbox and in your email.</p>
              )}
            </section>

            <section className={card} id="settings">
              <h2 className="text-xl font-semibold text-white">Services and hours</h2>
              <form action={saveBookingSettings} className="mt-4 space-y-6">
                <input type="hidden" name="site_id" value={site.id} />
                <fieldset>
                  <legend className="text-sm font-medium text-white">What people can book</legend>
                  <p className="text-xs text-slate-400">Pick what each one is: an appointment, a reservation (asks how many people) or a phone call (asks for their number). &ldquo;At once&rdquo; is how many can book the same time, like 6 tables. Clear a name to remove that service.</p>
                  <div className="mt-3 space-y-3">
                    {rows.slice(0, shown).map((s, i) => <ServiceRow key={i} s={s} i={i} />)}
                    <details>
                      <summary className="w-fit text-sm text-emerald hover:underline">Add another service</summary>
                      <div className="mt-3 space-y-3">
                        {rows.slice(shown).map((s, i) => <ServiceRow key={i} s={s} i={shown + i} />)}
                      </div>
                    </details>
                  </div>
                </fieldset>
                <fieldset className="min-w-0">
                  <legend className="text-sm font-medium text-white">Opening hours</legend>
                  <div className="mt-2 space-y-2">
                    {WEEK.map((d) => {
                      const [from, to] = (settings.hours[d] || "09:00-17:00").split("-");
                      return (
                        <div key={d} className="flex items-center gap-2 sm:gap-3">
                          <label className="flex w-14 shrink-0 items-center sm:w-32 gap-2 text-sm text-slate-300">
                            <input type="checkbox" name={`open_${d}`} defaultChecked={!!settings.hours[d]} className="accent-emerald" /> <span className="sm:hidden">{DAY_LABELS[d].slice(0, 3)}</span><span className="max-sm:hidden">{DAY_LABELS[d]}</span>
                          </label>
                          <input type="time" name={`from_${d}`} defaultValue={from} aria-label={`${DAY_LABELS[d]} opens`} className={`${input} !mt-0 min-w-0 flex-1 max-sm:!px-1.5 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:!w-36 sm:flex-initial`} />
                          <span className="text-slate-400">to</span>
                          <input type="time" name={`to_${d}`} defaultValue={to} aria-label={`${DAY_LABELS[d]} closes`} className={`${input} !mt-0 min-w-0 flex-1 max-sm:!px-1.5 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:!w-36 sm:flex-initial`} />
                        </div>
                      );
                    })}
                  </div>
                </fieldset>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <label className="block text-sm text-slate-300 max-sm:col-span-2">Time zone
                    <select name="timezone" defaultValue={settings.timezone} className={input}>
                      {zones(settings.timezone).map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
                    </select>
                  </label>
                  <label className="block text-sm text-slate-300">Notice needed
                    <select name="notice_hours" defaultValue={String(settings.notice_hours)} className={input}>
                      {[0, 1, 2, 4, 12, 24, 48].map((h) => <option key={h} value={h}>{h === 0 ? "None" : h < 24 ? `${h} hour${h > 1 ? "s" : ""}` : `${h / 24} day${h > 24 ? "s" : ""}`}</option>)}
                    </select>
                  </label>
                  <label className="block text-sm text-slate-300">Book up to
                    <select name="days_ahead" defaultValue={String(settings.days_ahead)} className={input}>
                      {[7, 14, 30, 60, 90, 180].map((d) => <option key={d} value={d}>{d} days ahead</option>)}
                    </select>
                  </label>
                </div>
                <SubmitButton pendingText="Saving…" className={primaryBtn}>Save services and hours</SubmitButton>
              </form>
            </section>
          </div>

          <div className="space-y-6">
            <section className={card}>
              <h2 className="font-semibold text-white">Show bookings on your site</h2>
              <p className="mt-2 text-sm text-slate-300">
                {site.bookings_enabled
                  ? "Bookings are on. Your site has a Book page where customers pick a time."
                  : "Turn it on and your agent adds a Book page the next time you update the site."}
              </p>
              <form action={toggleFeature} className="mt-3">
                <input type="hidden" name="site_id" value={site.id} />
                <input type="hidden" name="feature" value="bookings" />
                <input type="hidden" name="on" value={site.bookings_enabled ? "0" : "1"} />
                <SubmitButton pendingText="Saving…" className={site.bookings_enabled ? ghostBtn : primaryBtn}>{site.bookings_enabled ? "Turn bookings off" : "Turn bookings on"}</SubmitButton>
              </form>
              {site.bookings_enabled && !(site.html ?? "").includes("data-webster-booking") && (
                <Link href={`/dashboard/sites/${site.id}`} className="mt-3 block text-sm text-emerald hover:underline">Update the site to add the Book page →</Link>
              )}
            </section>
            <section className={card}>
              <h2 className="font-semibold text-white">How it works</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">
                <li>Customers only see times inside your hours that nobody has booked.</li>
                <li>Reservations ask how many people. Calls ask for the number you&apos;ll ring.</li>
                <li>You and the customer get an email right away.</li>
                <li>Cancel here and Webster can email them for you.</li>
              </ul>
            </section>
          </div>
        </div>
      )}
    </>
  );
}

