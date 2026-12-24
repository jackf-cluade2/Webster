import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, input, primaryBtn } from "@/components/DashboardShell";
import { PromptBox } from "@/components/PromptBox";
import { AgentWorking } from "@/components/AgentWorking";
import { BusinessPicker } from "@/components/BusinessPicker";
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

  const name = profile.agent_name;

  // A link like ?skill=scripts opens the agent on that skill, with its ready-made tasks.
  const first = getSkill(str(sp.skill) ?? "");


  return (
    <DashboardShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 text-2xl sm:text-3xl font-bold text-white">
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
              <span className="text-xs text-slate-400">Any name you like, 2 to 24 characters.</span>
            </form>
          </details>
          <p className="mt-3 max-w-2xl text-slate-400">
            Ask for ads, scripts, posts, emails or SEO and get text you can copy and use. {name} picks the right skill on its own.
          </p>
        </div>
        <p className="text-sm text-slate-400">Unlimited requests (fair use)</p>
      </div>

      <div className="mt-6">
        <Notice error={str(sp.error)} saved={str(sp.saved)} />
      </div>

      <form key={first?.id ?? "all"} action={startThread} className={`${card} space-y-5`}>
        <div>
          <h2 className="text-xl font-semibold text-white">{first ? `${first.label}: what do you need?` : "What do you need today?"}</h2>
          <p className="mt-1 text-sm text-slate-400">
            {first ? first.tagline : "Type it in your own words, or start from a ready-made task."}
          </p>
        </div>
        {first && <input type="hidden" name="focus" value={first.id} />}

        <PromptBox
          required
          maxLength={6000}
          label={`What do you need from ${name}?`}
          starters={first?.starters}
          groups={first ? undefined : SKILLS.map((s) => ({ label: s.label, starters: s.starters }))}
          placeholder="For example: write ads and a short video for our 20% off weekend sale"
        />

        <div className="grid grid-cols-2 gap-4 border-t border-white/10 pt-5 lg:grid-cols-3">
          <BusinessPicker own={own ?? []} clients={clientSites} initial={preselect} inputClass={input} />
          <label className="text-sm text-slate-300">
            Tone
            <select name="tone" defaultValue="" className={input}>
              <option value="">{name} decides</option>
              {TONES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button className={primaryBtn}>Ask {name}</button>
          <AgentWorking agentName={name} doing="working on it" usually="about a minute" />
          <p className="text-sm text-slate-400">Written by AI. Check facts, prices and offers before you use it.</p>
        </div>
      </form>

      <p className="mt-4 text-sm text-slate-400">
        Want to change your website instead? <Link href="/dashboard" className="text-emerald hover:underline">Ask from My sites</Link>
      </p>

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
                    <span className="flex shrink-0 items-center gap-2 text-xs text-slate-400">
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
          <p className="mt-2 text-sm text-slate-400">Nothing yet. Your answers are saved here.</p>
        )}
      </section>
    </DashboardShell>
  );
}
