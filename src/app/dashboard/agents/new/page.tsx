import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, input, primaryBtn } from "@/components/DashboardShell";
import { PromptBox } from "@/components/PromptBox";
import { SubmitButton } from "@/components/SubmitButton";
import { agentDisplayName, enabledAgents, getTeamAgent } from "@/lib/team";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { startThread } from "../actions";

export const metadata = { title: "New task · AI team · Webster" };
export const instant = false;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

export default async function NewTask({ searchParams }: PageProps<"/dashboard/agents/new">) {
  await connection();
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/agents");
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!profile) redirect("/login");

  // Businesses to work for: your own sites plus client sites you still help with.
  const db = createServiceClient();
  const [{ data: own }, { data: collab }] = await Promise.all([
    db.from("sites").select("id, name").eq("owner_id", user.id).order("name"),
    db.from("site_collaborators").select("sites(id, name)").eq("user_id", user.id),
  ]);
  const clientSites = (collab ?? []).map((c) => c.sites as unknown as { id: string; name: string }).filter(Boolean);

  const team = enabledAgents(profile.agents_enabled);
  const agent = getTeamAgent(str(sp.agent) ?? "") ?? team[0];
  const preselect = str(sp.site) ?? own?.[0]?.id ?? clientSites[0]?.id ?? "";

  return (
    <DashboardShell>
      <Link href="/dashboard/agents" className="text-sm text-slate-400 hover:text-white">← AI team</Link>
      <h1 className="mt-4 text-3xl font-bold text-white">What do you need?</h1>
      <p className="mt-1 text-slate-400">Pick an agent and a ready-made task, or describe it in your own words. No special wording needed.</p>

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Agents">
        {team.map((a) => (
          <Link
            key={a.id}
            href={`/dashboard/agents/new?agent=${a.id}`}
            aria-current={a.id === agent.id ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm ${a.id === agent.id ? "bg-white text-obsidian" : "border border-white/15 text-slate-300 hover:bg-white/5"}`}
          >
            {agentDisplayName(a, profile)}
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        <Notice error={str(sp.error)} />
      </div>

      <form action={startThread} className={`${card} space-y-5`}>
        <input type="hidden" name="agent" value={agent.id} />
        <div>
          <h2 className="text-lg font-semibold text-white">{agentDisplayName(agent, profile)} <span className="text-sm font-normal text-slate-500">{agent.name}</span></h2>
          <p className="text-sm text-slate-400">{agent.tagline}</p>
        </div>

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
          <span className="mt-1 block text-xs text-slate-500">Your agent already knows everything you told it about your sites.</span>
        </label>

        <div className="text-sm text-slate-300">
          <p className="mb-2">Your request</p>
          <PromptBox starters={agent.starters} placeholder="e.g. Write ads for our 20% off weekend sale" />
        </div>

        {agent.options.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-3">
            {agent.options.map((o) => (
              <label key={o.name} className="text-sm text-slate-300">
                {o.label}
                <select name={o.name} defaultValue="" className={input}>
                  <option value="">Your agent decides</option>
                  {o.choices.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
            ))}
          </div>
        )}

        <SubmitButton pendingText={`${agentDisplayName(agent, profile)} is working on it… (usually under a minute)`} className={primaryBtn}>
          Get it done
        </SubmitButton>
        <p className="text-xs text-slate-500">Written by AI. Check facts, prices and offers before you publish or send anything.</p>
      </form>
    </DashboardShell>
  );
}
