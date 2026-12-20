"use server";
import { redirect } from "next/navigation";
import { friendlyAgentError, runSkillAgent, type ChatMessage } from "@/lib/agent";
import { hasActivePlan } from "@/lib/billing";
import { publicSiteUrl } from "@/lib/domains";
import { getPlan } from "@/lib/plans";
import { withMeter } from "@/lib/ai-meter";
import { brandKitText } from "@/lib/brand";
import { validateAgentName } from "@/lib/agent-name";
import { ALL_EXPERTISE, SKILLS, getSkill, splitSkills } from "@/lib/team";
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

// Fair use: no monthly cap on any plan. Obvious automated bursts are slowed down, never blocked,
// and flagged for staff on /dashboard/admin.
const BURST_WINDOW_MIN = 10;
const BURST_LIMIT = 20; // agent requests in the window before slowing down
const SLOW_STEP_MS = 5000;
const SLOW_MAX_MS = 60000;

/** Checks the plan, counts one AI agent request (for staff stats only) and slows down bursts. Returns an error message or null. */
async function spendOneRequest(profile: Record<string, unknown> & { id: string; plan: string | null }) {
  if (!hasActivePlan(profile as never)) return "Pick a plan to use your AI agent.";
  const month = thisMonth();
  const used = profile.agent_tasks_month === month ? Number(profile.agent_tasks_used ?? 0) : 0;
  const db = createServiceClient();
  const since = new Date(Date.now() - BURST_WINDOW_MIN * 60_000).toISOString();
  const { count: recent } = await db
    .from("agent_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", profile.id)
    .gte("created_at", since);
  await Promise.all([
    db.from("profiles").update({ agent_tasks_month: month, agent_tasks_used: used + 1 }).eq("id", profile.id),
    db.from("agent_requests").insert({ user_id: profile.id }),
  ]);
  const over = (recent ?? 0) + 1 - BURST_LIMIT;
  if (over > 0) {
    await db.from("profiles").update({ fair_use_slowed_at: new Date().toISOString() }).eq("id", profile.id);
    await new Promise((r) => setTimeout(r, Math.min(SLOW_MAX_MS, over * SLOW_STEP_MS)));
  }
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
          text: `Name: ${site.name}\nIndustry: ${site.industry || "not given"}\nAbout: ${site.description || "not given"}\nGoals: ${site.goals || "not given"}\nBrand style: ${site.style || "not given"}\nWebsite: ${publicSiteUrl(site.slug, site.custom_domain)}${brandKitText(site.brand_kit) ? `\n\nBrand kit (always follow it):\n${brandKitText(site.brand_kit)}` : ""}`,
        };
      }
    }
  }
  return { siteId: null, text: typed.trim().slice(0, 2000) || "Not given. Ask one quick question about the business if you need it, then do your best with placeholders." };
}

/** A short title from the first line of the request, cut at a word, never mid-word. */
function shortTitle(content: string) {
  const line = content.split("\n")[0].trim();
  if (line.length <= 70) return line;
  const cut = line.slice(0, 70);
  return cut.slice(0, cut.lastIndexOf(" ") > 40 ? cut.lastIndexOf(" ") : 70).replace(/[\s,:;(]+$/, "") + "…";
}

function composeRequest(form: FormData) {
  const request = String(form.get("request") ?? "").trim().slice(0, 6000);
  const tone = String(form.get("tone") ?? "");
  const focus = getSkill(String(form.get("focus") ?? ""));
  if (!request) return request;
  return [request, tone && `Tone: ${tone}`, focus && `Focus on your ${focus.label} skill.`].filter(Boolean).join("\n\n");
}

/** Ask the agent and split its answer into the skills it used and the work itself. */
async function ask(profile: { id: string; agent_name: string; plan: string | null }, businessText: string, messages: ChatMessage[], siteId: string | null = null) {
  const raw = await withMeter({ userId: profile.id, siteId, kind: "agent" }, () => runSkillAgent({
    agentName: profile.agent_name,
    expertise: ALL_EXPERTISE,
    skillIds: SKILLS.map((s) => s.id),
    businessContext: businessText,
    messages,
    mixModels: getPlan(profile.plan ?? "")?.mixedModels === true,
  }));
  return { raw, ...splitSkills(raw) };
}

export async function startThread(formData: FormData) {
  const { user, profile } = await me();
  const content = composeRequest(formData);
  const back = "/dashboard/agents";
  if (!content.trim()) redirect(`${back}?error=${encodeURIComponent("Tell your agent what you need, or pick one of the ready-made tasks.")}`);

  const limitError = await spendOneRequest(profile);
  if (limitError) redirect(`${back}?error=${encodeURIComponent(limitError)}`);

  const business = await businessContext(user.id, String(formData.get("site_id") ?? ""), String(formData.get("business") ?? ""));
  let answer: Awaited<ReturnType<typeof ask>>;
  try {
    answer = await ask(profile, business.text, [{ role: "user", content }], business.siteId);
  } catch (err) {
    console.error("Agent failed", err);
    redirect(`${back}?error=${encodeURIComponent(friendlyAgentError(err))}`);
  }

  const now = new Date().toISOString();
  const { data: thread } = await createServiceClient()
    .from("agent_threads")
    .insert({
      owner_id: user.id,
      agent: "agent",
      site_id: business.siteId,
      title: shortTitle(content),
      messages: [
        { role: "user", content, at: now },
        { role: "assistant", content: answer.body, skills: answer.skills, at: now },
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

  const business = await businessContext(user.id, thread.site_id ?? "", "");
  const history = (thread.messages as (ChatMessage & { skills?: string[] })[]).slice(-12);
  // Earlier answers are replayed with their skills line, the way the agent wrote them.
  const messages: ChatMessage[] = [
    ...history.map((m) => ({
      role: m.role,
      content: m.role === "assistant" && m.skills?.length ? `[skills: ${m.skills.join(", ")}]\n${m.content}` : m.content,
    })),
    { role: "user", content },
  ];
  let answer: Awaited<ReturnType<typeof ask>>;
  try {
    answer = await ask(profile, business.text, messages, business.siteId);
  } catch (err) {
    console.error("Agent failed", err);
    redirect(`/dashboard/agents/${id}?error=${encodeURIComponent(friendlyAgentError(err))}`);
  }
  const now = new Date().toISOString();
  await db
    .from("agent_threads")
    .update({
      messages: [...thread.messages, { role: "user", content, at: now }, { role: "assistant", content: answer.body, skills: answer.skills, at: now }],
      updated_at: now,
    })
    .eq("id", id);
  redirect(`/dashboard/agents/${id}?turn=${thread.messages.length + 2}`);
}

export async function deleteThread(formData: FormData) {
  const { user } = await me();
  await createServiceClient().from("agent_threads").delete().eq("id", String(formData.get("thread_id"))).eq("owner_id", user.id);
  redirect("/dashboard/agents?saved=deleted");
}

/** Rename the agent from its own page. Same filter as everywhere else. */
export async function renameMyAgent(formData: FormData) {
  const { user } = await me();
  const result = validateAgentName(String(formData.get("agent_name") ?? ""));
  if (!result.ok) redirect(`/dashboard/agents?error=${encodeURIComponent(result.error)}`);
  await createServiceClient().from("profiles").update({ agent_name: result.name }).eq("id", user.id);
  redirect("/dashboard/agents?saved=agent");
}
