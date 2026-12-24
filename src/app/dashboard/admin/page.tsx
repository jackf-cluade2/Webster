import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { DashboardShell, card } from "@/components/DashboardShell";
import { isAdmin } from "@/lib/admin";
import { launchItems } from "@/lib/launch-check";
import { getPlan } from "@/lib/plans";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export const metadata = { title: "Staff · Webster" };
export const instant = false;

const usd = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(Math.abs(n) < 10 ? 2 : 0)}`;

/** Staff only: what each account's AI use costs this month, next to what the account pays per month. */
export default async function AdminPage({ searchParams }: PageProps<"/dashboard/admin">) {
  await connection();
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/admin");
  if (!isAdmin(user.email)) notFound();

  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : new Date().toISOString().slice(0, 7);
  const start = new Date(`${month}-01T00:00:00Z`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);

  const launch = await launchItems();
  const todo = launch.filter((i) => !i.ok && !i.optional).length;
  const db = createServiceClient();
  const { data: rows } = await db
    .from("ai_usage")
    .select("user_id, provider, kind, cost_usd")
    .gte("created_at", start.toISOString())
    .lt("created_at", end.toISOString())
    .limit(100000);

  type Totals = { calls: number; claude: number; gpt: number; refresh: number; total: number };
  const byUser = new Map<string, Totals>();
  for (const r of rows ?? []) {
    const key = r.user_id ?? "none";
    const t = byUser.get(key) ?? { calls: 0, claude: 0, gpt: 0, refresh: 0, total: 0 };
    const cost = Number(r.cost_usd);
    t.calls += 1;
    t.total += cost;
    if (r.provider === "openai") t.gpt += cost;
    else t.claude += cost;
    if (r.kind === "refresh") t.refresh += cost;
    byUser.set(key, t);
  }
  const ids = [...byUser.keys()].filter((k) => k !== "none");
  const { data: profiles } = ids.length
    ? await db.from("profiles").select("id, email, plan, extra_sites, agent_tasks_used, agent_tasks_month, fair_use_slowed_at").in("id", ids)
    : { data: [] };
  const people = new Map((profiles ?? []).map((p) => [p.id as string, p]));

  const list = [...byUser.entries()]
    .map(([id, t]) => {
      const p = people.get(id);
      const plan = getPlan(p?.plan ?? "");
      // What the account pays per month: the plan spread over its months, plus extra sites.
      const monthly = plan ? plan.price / plan.months + Number(p?.extra_sites ?? 0) * plan.extraSites.price : 0;
      const slowed = p?.fair_use_slowed_at && String(p.fair_use_slowed_at).slice(0, 7) === month ? (p.fair_use_slowed_at as string) : null;
      // Fair-use flag: this month's AI cost is above what the account pays for a month, or its requests came in bursts.
      const flag = id !== "none" && (t.total > monthly || !!slowed);
      return { id, email: p?.email ?? (id === "none" ? "Free previews (no account)" : "Deleted account"), plan: plan?.name ?? "No plan", requests: p?.agent_tasks_month === month ? p.agent_tasks_used : 0, monthly, slowed, flag, ...t };
    })
    .sort((a, b) => Number(b.flag) - Number(a.flag) || b.total - a.total);
  // What each kind of job costs on average, to tune prices and the agent's effort setting.
  const KIND_LABELS: Record<string, string> = { build: "First builds", edit: "Owner changes", refresh: "Monthly refreshes", redesign: "Quarterly redesigns", agent: "Agent chats", preview: "Free previews", customize: "New looks", report: "Monthly reports", tip: "Weekly tips" };
  const byKind = new Map<string, { calls: number; total: number }>();
  for (const r of rows ?? []) {
    const k = byKind.get(r.kind) ?? { calls: 0, total: 0 };
    k.calls += 1;
    k.total += Number(r.cost_usd);
    byKind.set(r.kind, k);
  }
  const kinds = [...byKind.entries()].sort((a, b) => b[1].total - a[1].total);
  const flagged = list.filter((r) => r.flag).length;
  const grand = list.reduce((s, r) => s + r.total, 0);

  return (
    <DashboardShell>
      <details className={`${card} mb-8`} open={todo > 0} data-launch-check>
        <summary className="cursor-pointer text-xl font-semibold text-white">
          Ready to launch? <span className={todo ? "text-amber-300" : "text-emerald"}>{todo ? `${todo} ${todo === 1 ? "thing" : "things"} left` : "Everything is set up"}</span>
        </summary>
        <p className="mt-2 text-sm text-slate-400">Staff only. Checks Webster&apos;s own settings and Stripe prices each time you open this page.</p>
        <ul className="mt-4 grid gap-2 md:grid-cols-2">
          {[...launch].sort((a, b) => Number(a.ok) - Number(b.ok) || Number(!!a.optional) - Number(!!b.optional)).map((i) => (
            <li key={i.label} className="flex gap-3 rounded-xl bg-obsidian/50 p-3 text-sm" data-ok={i.ok}>
              <span aria-hidden="true" className={i.ok ? "text-emerald" : i.optional ? "text-slate-500" : "text-amber-300"}>{i.ok ? "✓" : "○"}</span>
              <span className="min-w-0">
                <span className="block font-medium text-white">{i.label}{i.optional && !i.ok && <span className="font-normal text-slate-400"> (optional)</span>}</span>
                <span className="block break-words text-slate-400">{i.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </details>
      <h1 className="text-2xl sm:text-3xl font-bold text-white">AI costs</h1>
      <p className="mt-2 text-slate-400">
        Staff only. What every account&apos;s AI use cost in {month}, at list prices (Claude Opus 5.5 $4/$20, GPT-6.3 Astra $8/$40 per million tokens). Total {usd(grand)}.
      </p>
      <p className={`mt-2 text-sm ${flagged ? "text-amber-300" : "text-emerald"}`} data-fair-use>
        {flagged
          ? `${flagged} ${flagged === 1 ? "account needs" : "accounts need"} a fair-use look: AI cost above what they pay this month, or bursts of requests that were slowed down. Customers never see this.`
          : "No fair-use flags this month. Customers never see this page."}
      </p>
      <form className="mt-4 flex gap-2 text-sm">
        <input name="month" defaultValue={month} className="rounded-lg border border-white/10 bg-obsidian px-3 py-1.5 text-white" aria-label="Month (YYYY-MM)" />
        <button className="rounded-full border border-white/15 px-4 py-1.5 text-white">Show</button>
      </form>
      {kinds.length > 0 && (
        <div className={`${card} mt-6`} data-cost-by-kind>
          <h2 className="font-semibold text-white">Average cost per job</h2>
          <p className="mt-1 text-xs text-slate-400">A site with extra pages makes one AI call per page. Agent effort is set by WEBSTER_AGENT_EFFORT (now {process.env.WEBSTER_AGENT_EFFORT || "high, medium for small edits"}).</p>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6">
            {kinds.map(([k, v]) => (
              <div key={k} className="rounded-xl bg-obsidian/50 p-3">
                <p className="text-xs text-slate-400">{KIND_LABELS[k] ?? k}</p>
                <p className="mt-1 text-lg font-semibold text-white">{usd(v.total / v.calls)}</p>
                <p className="text-xs text-slate-400">{v.calls} calls · {usd(v.total)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className={`${card} mt-6 overflow-x-auto`}>
        <table className="w-full text-left text-sm">
          <thead className="text-slate-400">
            <tr>
              <th className="py-2 pr-4">Account</th><th className="pr-4">Plan</th><th className="pr-4">Requests</th><th className="pr-4">AI calls</th>
              <th className="pr-4">Claude</th><th className="pr-4">GPT</th><th className="pr-4">Of which refreshes</th><th className="pr-4">Total cost</th><th className="pr-4">Pays / month</th><th className="pr-4">Margin</th><th>Fair use</th>
            </tr>
          </thead>
          <tbody className="text-slate-200">
            {list.map((r) => {
              const margin = r.monthly - r.total;
              return (
                <tr key={r.id} className="border-t border-white/5">
                  <td className="py-2 pr-4">{r.email}</td><td className="pr-4">{r.plan}</td><td className="pr-4">{r.requests}</td><td className="pr-4">{r.calls}</td>
                  <td className="pr-4">{usd(r.claude)}</td><td className="pr-4">{usd(r.gpt)}</td><td className="pr-4">{usd(r.refresh)}</td>
                  <td className="pr-4 font-semibold">{usd(r.total)}</td><td className="pr-4">{usd(r.monthly)}</td>
                  <td className={`pr-4 ${margin < 0 ? "font-semibold text-red-400" : "text-emerald"}`}>{usd(margin)}</td>
                  <td className="text-xs">
                    {!r.flag ? (
                      <span className="text-slate-400">OK</span>
                    ) : (
                      <span className="rounded-full bg-amber-400/15 px-2 py-0.5 font-medium text-amber-300" data-flag>
                        {[r.total > r.monthly && "Cost over plan", r.slowed && "Bursts slowed"].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr><td colSpan={11} className="py-6 text-center text-slate-400">No AI use logged for this month yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </DashboardShell>
  );
}
