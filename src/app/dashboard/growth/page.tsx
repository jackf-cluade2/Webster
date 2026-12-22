import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, card } from "@/components/DashboardShell";
import { workableSites } from "@/lib/access";
import { change, monthName, monthOf, pageLabel, prevMonth, siteStats } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Growth · Webster" };
export const instant = false;

function Delta({ now, before }: { now: number; before: number }) {
  const pct = change(now, before);
  if (pct === null) return <span className="text-xs text-slate-400">no earlier data yet</span>;
  return <span className={`text-xs ${pct >= 0 ? "text-emerald" : "text-red-300"}`}>{pct >= 0 ? "▲" : "▼"} {Math.abs(pct)}% vs same days last month</span>;
}

/** Visits, leads and sales across every site the customer runs (their own and their clients'), plus this week's tip. */
export default async function GrowthPage() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/growth");
  const { data: profile } = await supabase.from("profiles").select("agent_name, weekly_tip, weekly_tip_at").eq("id", user.id).single();

  const sites = (await workableSites(user.id)).filter((s) => s.status === "live");
  const month = monthOf();
  // Compare month-to-date with the same days of last month, so a half-finished month isn't shown as a drop.
  const daysSoFar = new Date().getUTCDate();
  const [now, before] = await Promise.all([siteStats(sites.map((s) => s.id), month), siteStats(sites.map((s) => s.id), prevMonth(month), daysSoFar)]);
  const sum = (m: typeof now) =>
    [...m.values()].reduce((t, s) => ({ visits: t.visits + s.visits, leads: t.leads + s.leads, sales: t.sales + s.bookings + s.orders }), { visits: 0, leads: 0, sales: 0 });
  const total = sum(now);
  const last = sum(before);
  const rows = sites.map((s) => ({ site: s, now: now.get(s.id)!, before: before.get(s.id)! })).sort((a, b) => b.now.visits - a.now.visits);

  return (
    <DashboardShell>
      <h1 className="text-3xl font-bold text-white">Growth</h1>
      <p className="mt-2 text-slate-400">How your websites are doing in {monthName(month)}, across {sites.length} live {sites.length === 1 ? "site" : "sites"}.</p>

      <div className={`${card} mt-6 border-emerald/30 bg-emerald/5`} data-tip>
        <p className="text-xs uppercase tracking-widest text-emerald">This week: do this next</p>
        <p className="mt-2 text-lg text-white">
          {profile?.weekly_tip ??
            (sites.length
              ? "Add your Google review link to your brand kit, then ask your last few customers for a review from the Leads page. Reviews are the quickest trust boost for new visitors."
              : "Build your first site to start seeing visits and leads here.")}
        </p>
        <p className="mt-2 text-xs text-slate-400">From {profile?.agent_name ?? "your agent"}. A new tip every week.</p>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          [total.visits === 1 ? "Visit" : "Visits", total.visits, last.visits],
          [total.leads === 1 ? "Lead" : "Leads", total.leads, last.leads],
          [total.sales === 1 ? "Booking or sale" : "Bookings and sales", total.sales, last.sales],
        ].map(([label, n, b]) => (
          <div key={label as string} className={card}>
            <p className="text-sm text-slate-400">{label}</p>
            <p className="mt-1 text-3xl font-bold text-white">{n}</p>
            <Delta now={n as number} before={b as number} />
          </div>
        ))}
      </div>

      <div className={`${card} mt-6 overflow-x-auto`}>
        <h2 className="text-lg font-semibold text-white">By site</h2>
        <table className="stack mt-3 w-full text-left text-sm">
          <thead className="text-slate-400">
            <tr><th className="py-2 pr-4">Site</th><th className="pr-4">Visits</th><th className="pr-4">Leads</th><th className="pr-4">Bookings and sales</th><th>Most viewed</th></tr>
          </thead>
          <tbody className="text-slate-200">
            {rows.map(({ site, now: n, before: b }) => (
              <tr key={site.id} className="border-t border-white/5">
                <td data-label="Site" className="py-2 pr-4">
                  <Link href={`/dashboard/sites/${site.id}#results`} className="text-white hover:text-emerald">{site.name}</Link>
                  {site.role === "collaborator" && <span className="ml-2 rounded-full bg-white/5 px-2 py-0.5 text-xs text-slate-400">Client</span>}
                </td>
                <td data-label="Visits" className="pr-4">{n.visits} <Delta now={n.visits} before={b.visits} /></td>
                <td data-label="Leads" className="pr-4">{n.leads}</td>
                <td data-label="Bookings and sales" className="pr-4">{n.bookings + n.orders}</td>
                <td data-label="Most viewed">{n.visits ? pageLabel(n.topPage) : "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-400">No live sites yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </DashboardShell>
  );
}
