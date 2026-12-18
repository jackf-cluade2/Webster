import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, primaryBtn } from "@/components/DashboardShell";
import { SubmitButton } from "@/components/SubmitButton";
import { getPlan } from "@/lib/plans";
import { agentDisplayName, enabledAgents, getTeamAgent, TEAM } from "@/lib/team";
import { createClient } from "@/lib/supabase/server";
import { renameTeamAgent, saveTeam } from "./actions";

export const metadata = { title: "AI team · Webster" };
export const instant = false;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

export default async function AgentsPage({ searchParams }: PageProps<"/dashboard/agents">) {
  await connection();
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/agents");
  const [{ data: profile }, { data: threads }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("agent_threads").select("id, agent, title, updated_at").order("updated_at", { ascending: false }).limit(20),
  ]);
  if (!profile) redirect("/login");

  const shown = enabledAgents(profile.agents_enabled);
  const limit = getPlan(profile.plan ?? "")?.agentTasks;
  const month = new Date().toISOString().slice(0, 7);
  const used = profile.agent_tasks_month === month ? profile.agent_tasks_used : 0;
  const saved = str(sp.saved);

  return (
    <DashboardShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold text-white">
            Your AI team
            <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-xs font-medium text-emerald">AI agents</span>
          </h1>
          <p className="mt-1 max-w-2xl text-slate-400">
            Specialists for ads, scripts, marketing and Google, plus an All-in-one agent that does it all in one chat. Name each one whatever you like, then pick a ready-made task or just say what you need.
          </p>
        </div>
        <p className="text-sm text-slate-400">
          {limit === undefined ? "" : limit === null ? `${used} requests this month · no set limit` : `${used} of ${limit} requests used this month`}
        </p>
      </div>

      <div className="mt-6">
        <Notice error={str(sp.error)} saved={saved} />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {shown.map((a) => (
          <div key={a.id} className={`${card} flex flex-col ${a.id === "team" ? "border-emerald/40 md:col-span-2 lg:col-span-1" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-white">{agentDisplayName(a, profile)}</h2>
              {a.id === "team" && <span className="rounded-full bg-emerald px-2 py-0.5 text-xs font-semibold text-obsidian">Recommended</span>}
            </div>
            {agentDisplayName(a, profile) !== a.name && <p className="text-xs text-emerald">{a.name}</p>}
            <p className="mt-1 text-sm text-slate-400">{a.tagline}</p>
            <ul className="mt-3 flex-1 space-y-1 text-sm text-slate-300">
              {a.skills.map((s) => (
                <li key={s} className="flex gap-2"><span className="text-emerald">✓</span>{s}</li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link href={`/dashboard/agents/new?agent=${a.id}`} className={primaryBtn}>
                Start a task
              </Link>
              <details className="text-sm">
                <summary className="cursor-pointer text-slate-400 hover:text-white">Rename</summary>
                <form action={renameTeamAgent} className="mt-2 flex gap-2">
                  <input type="hidden" name="agent" value={a.id} />
                  <input
                    name="name"
                    maxLength={24}
                    defaultValue={a.id === "team" ? profile.agent_name : profile.agent_names?.[a.id] ?? ""}
                    placeholder="e.g. Max"
                    aria-label={`New name for ${a.name}`}
                    className="w-32 rounded-lg border border-white/10 bg-obsidian px-2 py-1 text-white outline-none focus:border-emerald"
                  />
                  <button className="rounded-full bg-white/10 px-3 py-1 text-white hover:bg-white/20">Save</button>
                </form>
              </details>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        <section className={`${card} lg:col-span-2`}>
          <h2 className="text-xl font-semibold text-white">Recent work</h2>
          {threads?.length ? (
            <ul className="mt-3 divide-y divide-white/5">
              {threads.map((t) => (
                <li key={t.id}>
                  <Link href={`/dashboard/agents/${t.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-white">
                    <span className="truncate text-slate-200">{t.title}</span>
                    <span className="shrink-0 text-xs text-slate-500">
                      {getTeamAgent(t.agent) ? agentDisplayName(getTeamAgent(t.agent)!, profile) : ""} · {new Date(t.updated_at).toLocaleDateString("en-US", { dateStyle: "medium" })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Nothing yet. Start with a ready-made task above; it takes about a minute.</p>
          )}
        </section>

        <section className={card} id="choose">
          <h2 className="text-xl font-semibold text-white">Choose your team</h2>
          <p className="mt-1 text-sm text-slate-400">Only want one agent? Untick the rest. You can switch them back on any time.</p>
          <form action={saveTeam} className="mt-4 space-y-2">
            {TEAM.map((a) => (
              <label key={a.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-white/10 bg-obsidian/40 px-3 py-2 text-sm text-slate-200">
                <input type="checkbox" name="agents" value={a.id} defaultChecked={shown.some((s) => s.id === a.id)} className="accent-emerald" />
                {agentDisplayName(a, profile)}{agentDisplayName(a, profile) !== a.name && <span className="text-slate-500">· {a.name}</span>}
              </label>
            ))}
            <SubmitButton pendingText="Saving…" className={`${primaryBtn} mt-2`}>Save my team</SubmitButton>
          </form>
        </section>
      </div>
    </DashboardShell>
  );
}
