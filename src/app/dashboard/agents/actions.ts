"use server";
import { redirect } from "next/navigation";
import { friendlyAgentError, runTeamAgent, type ChatMessage } from "@/lib/agent";
import { hasActivePlan } from "@/lib/billing";
import { publicSiteUrl } from "@/lib/domains";
import { getPlan } from "@/lib/plans";
import { validateAgentName } from "@/lib/agent-name";
import { agentPromptLabel, getTeamAgent, TEAM } from "@/lib/team";
import { createClient, createServiceClient } from "@/lib/supabase/server";

async function me() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/agents");
  const { data: profile } = await createServiceClient().from("profiles").select("*").eq("id", user.id).single();
  if (!profile) redirect("/login");
  return { user, profile };
}

const thisMonth = () => new Date().toISOString().slice(0, 7);

/** Checks and counts one AI team request against the plan's monthly allowance. Returns an error message or null. */
async function spendOneRequest(profile: Record<string, unknown> & { id: string; plan: string | null }) {
  if (!hasActivePlan(profile as never)) return "Pick a plan to use your AI team.";
  const limit = getPlan(profile.plan ?? "")?.agentTasks ?? 0;
  const month = thisMonth();
  const used = profile.agent_tasks_month === month ? Number(profile.agent_tasks_used ?? 0) : 0;
  if (limit !== null && used >= limit) {
    return `You've used all ${limit} AI team requests for this month. They reset on the 1st, or upgrade for more.`;
  }
  await createServiceClient().from("profiles").update({ agent_tasks_month: month, agent_tasks_used: used + 1 }).eq("id", profile.id);
  return null;
}

/** The business the agent is working for: a site the user owns or helps with, or a short description. */
async function businessContext(userId: string, siteId: string, typed: string) {
  if (siteId) {
    const db = createServiceClient();
    const { data: site } = await db.from("sites").select("*").eq("id", siteId).maybeSingle();
    if (site) {
      const allowed =
        site.owner_id === userId ||
        !!(await db.from("site_collaborators").select("user_id").eq("site_id", siteId).eq("user_id", userId).maybeSingle()).data;
      if (allowed) {
        return {
          siteId: site.id as string,
          text: `Name: ${site.name}\nIndustry: ${site.industry || "not given"}\nAbout: ${site.description || "not given"}\nGoals: ${site.goals || "not given"}\nBrand style: ${site.style || "not given"}\nWebsite: ${publicSiteUrl(site.slug, site.custom_domain)}`,
        };
      }
    }
  }
  return { siteId: null, text: typed.trim().slice(0, 2000) || "Not given. Ask one quick question about the business if you need it, then do your best with placeholders." };
}

function composeRequest(form: FormData, agentId: string) {
  const agent = getTeamAgent(agentId)!;
  const request = String(form.get("request") ?? "").trim().slice(0, 6000);
  const picks = agent.options
    .map((o) => [o.label, String(form.get(o.name) ?? "")] as const)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`);
  return picks.length ? `${request}\n\n${picks.join("\n")}` : request;
}

export async function startThread(formData: FormData) {
  const { user, profile } = await me();
  const agentId = String(formData.get("agent") ?? "team");
  const agent = getTeamAgent(agentId);
  if (!agent) redirect("/dashboard/agents");
  const content = composeRequest(formData, agent.id);
  const back = `/dashboard/agents/new?agent=${agent.id}`;
  if (!content.trim()) redirect(`${back}&error=${encodeURIComponent("Tell your agent what you need, or pick one of the ready-made tasks.")}`);

  const limitError = await spendOneRequest(profile);
  if (limitError) redirect(`${back}&error=${encodeURIComponent(limitError)}`);

  const business = await businessContext(user.id, String(formData.get("site_id") ?? ""), String(formData.get("business") ?? ""));
  const messages: ChatMessage[] = [{ role: "user", content }];
  let answer: string;
  try {
    answer = await runTeamAgent({ expertise: agent.expertise, agentLabel: agentPromptLabel(agent, profile), businessContext: business.text, messages });
  } catch (err) {
    console.error("Team agent failed", err);
    redirect(`${back}&error=${encodeURIComponent(friendlyAgentError(err))}`);
  }

  const now = new Date().toISOString();
  const { data: thread } = await createServiceClient()
    .from("agent_threads")
    .insert({
      owner_id: user.id,
      agent: agent.id,
      site_id: business.siteId,
      title: content.split("\n")[0].slice(0, 90),
      messages: [
        { role: "user", content, at: now },
        { role: "assistant", content: answer, at: now },
      ],
      updated_at: now,
    })
    .select("id")
    .single();
  redirect(`/dashboard/agents/${thread!.id}`);
}

export async function replyThread(formData: FormData) {
  const { user, profile } = await me();
  const id = String(formData.get("thread_id"));
  const db = createServiceClient();
  const { data: thread } = await db.from("agent_threads").select("*").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!thread) redirect("/dashboard/agents");
  const content = String(formData.get("request") ?? "").trim().slice(0, 6000);
  if (!content) redirect(`/dashboard/agents/${id}`);
  const limitError = await spendOneRequest(profile);
  if (limitError) redirect(`/dashboard/agents/${id}?error=${encodeURIComponent(limitError)}`);

  const agent = getTeamAgent(thread.agent) ?? TEAM[0];
  const business = await businessContext(user.id, thread.site_id ?? "", "");
  const history = (thread.messages as (ChatMessage & { at: string })[]).slice(-12);
  const messages: ChatMessage[] = [...history.map(({ role, content }) => ({ role, content })), { role: "user", content }];
  let answer: string;
  try {
    answer = await runTeamAgent({ expertise: agent.expertise, agentLabel: agentPromptLabel(agent, profile), businessContext: business.text, messages });
  } catch (err) {
    console.error("Team agent failed", err);
    redirect(`/dashboard/agents/${id}?error=${encodeURIComponent(friendlyAgentError(err))}`);
  }
  const now = new Date().toISOString();
  await db
    .from("agent_threads")
    .update({ messages: [...thread.messages, { role: "user", content, at: now }, { role: "assistant", content: answer, at: now }], updated_at: now })
    .eq("id", id);
  redirect(`/dashboard/agents/${id}?turn=${thread.messages.length + 2}`);
}

export async function deleteThread(formData: FormData) {
  const { user } = await me();
  await createServiceClient().from("agent_threads").delete().eq("id", String(formData.get("thread_id"))).eq("owner_id", user.id);
  redirect("/dashboard/agents?saved=deleted");
}

/** Choose which agents to show. Picking only one is fine: the rest are hidden, not removed. */
export async function saveTeam(formData: FormData) {
  const { user } = await me();
  const picked = formData.getAll("agents").map(String).filter((a) => TEAM.some((t) => t.id === a));
  if (!picked.length) redirect(`/dashboard/agents?error=${encodeURIComponent("Keep at least one agent switched on.")}`);
  await createServiceClient()
    .from("profiles")
    .update({ agents_enabled: picked.length === TEAM.length ? [] : picked })
    .eq("id", user.id);
  redirect("/dashboard/agents?saved=team");
}

/** Give any agent on the team its own name. Uses the same filter as the main agent name. */
export async function renameTeamAgent(formData: FormData) {
  const { user, profile } = await me();
  const agent = getTeamAgent(String(formData.get("agent") ?? ""));
  if (!agent) redirect("/dashboard/agents");
  const raw = String(formData.get("name") ?? "").trim();
  const db = createServiceClient();
  const names = { ...(profile.agent_names ?? {}) } as Record<string, string>;
  if (!raw) {
    // Empty = go back to the role name (the All-in-one agent always keeps a name).
    if (agent.id !== "team") delete names[agent.id];
  } else {
    const result = validateAgentName(raw);
    if (!result.ok) redirect(`/dashboard/agents?error=${encodeURIComponent(result.error)}`);
    if (agent.id === "team") {
      await db.from("profiles").update({ agent_name: result.name }).eq("id", user.id);
      redirect("/dashboard/agents?saved=agent");
    }
    names[agent.id] = result.name;
  }
  await db.from("profiles").update({ agent_names: names }).eq("id", user.id);
  redirect("/dashboard/agents?saved=agent");
}
