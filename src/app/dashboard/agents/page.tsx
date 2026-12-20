import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, input, primaryBtn } from "@/components/DashboardShell";
import { PromptBox } from "@/components/PromptBox";
import { SubmitButton } from "@/components/SubmitButton";
import { getPlan } from "@/lib/plans";
import { getSkill, SKILLS, TONES } from "@/lib/team";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { renameMyAgent, startThread } from "./actions";

export const metadata = { title: "Your AI agent · Webster" };
export const instant = false;

// Asking the agent can take a few minutes: Claude at max effort, GPT in parallel, then a merge.
export const maxDuration = 800;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

export default async function AgentPage({ searchParams }: PageProps<"/dashboard/agents">) {
  await connection();
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/agents");

  const db = createServiceClient();
  const [{ data: profile }, { data: threads }, { data: own }, { data: collab }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("agent_threads").select("id, title, messages, updated_at").order("updated_at", { ascending: false }).limit(20),
    db.from("sites").select("id, name").eq("owner_id", user.id).order("name"),
    db.from("site_collaborators").select("sites(id, name)").eq("user_id", user.id),
  ]);
  if (!profile) redirect("/login");
  const clientSites = (collab ?? []).map((c) => c.sites as unknown as { id: string; name: string }).filter(Boolean);
  const preselect = str(sp.site) ?? own?.[0]?.id ?? clientSites[0]?.id ?? "";

  const limit = getPlan(profile.plan ?? "")?.agentTasks;
  const month = new Date().toISOString().slice(0, 7);
  const used = profile.agent_tasks_month === month ? profile.agent_tasks_used : 0;
  const name = profile.agent_name;

  // A link like ?skill=scripts puts that skill's ready-made tasks first.
  const first = getSkill(str(sp.skill) ?? "");
  const groups = (first ? [first, ...SKILLS.filter((s) => s.id !== first.id)] : SKILLS).map((s) => ({ label: s.label, starters: s.starters }));

  return (
    <DashboardShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 text-3xl font-bold text-white">
            {name}
            <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-xs font-medium text-emerald">AI agent</span>
          </h1>
          <details className="group mt-2">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full border border-white/10 px-3 py-1 text-sm text-slate-300 hover:border-emerald/50 hover:text-white [&::-webkit-details-marker]:hidden">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
              Customize name
            </summary>
            <form action={renameMyAgent} className="mt-3 flex flex-wrap items-center gap-2">
              <input name="agent_name" defaultValue={name} maxLength={24} aria-label="New name for your agent" className="w-48 rounded-lg border border-white/10 bg-obsidian px-3 py-1.5 text-white outline-none focus:border-emerald" />
              <button className="rounded-full bg-emerald px-4 py-1.5 text-sm font-medium text-obsidian hover:bg-emerald-dark">Save</button>
              <span className="text-xs text-slate-500">Any name you like, 2 to 24 characters.</span>
            </form>
          </details>
          <p className="mt-3 max-w-2xl text-slate-400">
            One agent for everything. Ask for anything and {name} switches to the right skill on its own: ads, scripts, marketing, SEO or a full growth plan.
          </p>
        </div>
        <div className="text-right text-sm text-slate-400">
          <p>{limit === undefined ? "" : limit === null ? `${used} requests this month` : `${used} of ${limit} requests used this month`}</p>
          {Number(profile.agent_pack_credits ?? 0) > 0 && <p>{profile.agent_pack_credits} extra requests left from packs</p>}
          <p className="text-xs text-slate-500">
            Monthly refreshes don&apos;t count. <Link href="/dashboard/account#ai-pack" className="text-emerald hover:underline">Need more? 50 for $15</Link>
          </p>
        </div>
      </div>

      <div className="mt-6">
        <Notice error={str(sp.error)} saved={str(sp.saved)} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {SKILLS.map((s) => {
          const on = first?.id === s.id;
          return (
            <Link
              key={s.id}
              href={on ? "/dashboard/agents" : `/dashboard/agents?skill=${s.id}`}
              aria-current={on ? "true" : undefined}
              className={`rounded-xl border p-4 transition ${on ? "border-emerald bg-emerald/10" : "border-white/10 bg-charcoal/40 hover:border-emerald/40"}`}
            >
              <p className={`text-sm font-semibold ${on ? "text-emerald" : "text-white"}`}>{s.label}</p>
              <p className="mt-1 text-xs text-slate-400">{s.tagline}</p>
            </Link>
          );
        })}
      </div>

      <form action={startThread} className={`${card} mt-6 space-y-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-white">{first ? `${first.label}: what do you need?` : "What do you need today?"}</h2>
          {first && (
            <p className="text-sm text-slate-400">
              {name} will focus on {first.label === "SEO" ? "SEO" : first.label.toLowerCase()}.{" "}
              <Link href="/dashboard/agents" className="text-emerald hover:underline">Use any skill</Link>
            </p>
          )}
        </div>
        {first && <input type="hidden" name="focus" value={first.id} />}
        <label className="block text-sm text-slate-300">
          Which business is this for?
          {own?.length || clientSites.length ? (
            <select name="site_id" defaultValue={preselect} className={input}>
              {own?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              {clientSites.length > 0 && (
                <optgroup label="Client sites you help with">
                  {clientSites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              )}
              <option value="">Another business (describe it below)</option>
            </select>
          ) : null}
          <input name="business" className={input} placeholder="If it's not listed: e.g. Rosa's Bakery, family bakery in Austin, custom cakes" />
        </label>

        <div className="text-sm text-slate-300">
          <p className="mb-3">Pick a ready-made task, or just type what you need. No special wording needed.</p>
          <PromptBox groups={groups} placeholder="e.g. Write ads and a short video for our 20% off weekend sale" />
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm text-slate-300">
            Tone
            <select name="tone" defaultValue="" className={`${input} w-48`}>
              <option value="">{name} decides</option>
              {TONES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <SubmitButton pendingText={`${name} is working on it… (usually under a minute)`} className={primaryBtn}>
            Ask {name}
          </SubmitButton>
        </div>
        <p className="text-xs text-slate-500">Written by AI. Check facts, prices and offers before you publish or send anything.</p>
      </form>

      <section className={`${card} mt-6`}>
        <h2 className="text-xl font-semibold text-white">Recent work</h2>
        {threads?.length ? (
          <ul className="mt-3 divide-y divide-white/5">
            {threads.map((t) => {
              const last = [...(t.messages as { role: string; skills?: string[] }[])].reverse().find((m) => m.role === "assistant");
              return (
                <li key={t.id}>
                  <Link href={`/dashboard/agents/${t.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3 hover:text-white">
                    <span className="min-w-0 flex-1 truncate text-slate-200">{t.title}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-slate-500">
                      {last?.skills?.map((k) => (
                        <span key={k} className="rounded-full bg-white/5 px-2 py-0.5 text-slate-300">{getSkill(k)?.label ?? k}</span>
                      ))}
                      {new Date(t.updated_at).toLocaleDateString("en-US", { dateStyle: "medium" })}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Nothing yet. Pick a ready-made task above; it takes about a minute.</p>
        )}
      </section>
    </DashboardShell>
  );
}
