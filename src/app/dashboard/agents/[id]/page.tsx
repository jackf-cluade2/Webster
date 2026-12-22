import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CopyButton } from "@/components/CopyButton";
import { DashboardShell, Notice, card, primaryBtn } from "@/components/DashboardShell";
import { PromptBox } from "@/components/PromptBox";
import { RichText } from "@/components/RichText";
import { AgentWorking } from "@/components/AgentWorking";
import { getSkill } from "@/lib/team";
import { createClient } from "@/lib/supabase/server";
import { deleteThread, replyThread } from "../actions";

export const metadata = { title: "Your AI agent · Webster" };
export const instant = false;

// Asking the agent can take a few minutes: Claude at max effort, GPT in parallel, then a merge.
export const maxDuration = 800;

const FOLLOW_UPS = [
  { label: "Shorter", prompt: "Make it shorter and punchier." },
  { label: "More versions", prompt: "Give me 3 more versions to choose from." },
  { label: "More professional", prompt: "Make the tone more professional." },
  { label: "More fun", prompt: "Make it more fun and casual." },
  { label: "In Spanish", prompt: "Translate everything into Spanish." },
  { label: "Turn into a video script", prompt: "Turn this into a 30-second video script." },
];

export default async function Thread({ params, searchParams }: PageProps<"/dashboard/agents/[id]">) {
  await connection();
  const { id } = await params;
  const { error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/agents");
  const [{ data: thread }, { data: profile }] = await Promise.all([
    supabase.from("agent_threads").select("*, sites(name)").eq("id", id).maybeSingle(),
    supabase.from("profiles").select("agent_name").eq("id", user.id).single(),
  ]);
  if (!thread) notFound();
  const label = profile?.agent_name ?? "Your agent";
  const messages = thread.messages as { role: "user" | "assistant"; content: string; skills?: string[]; at: string }[];
  const siteName = (thread.sites as { name: string } | null)?.name;

  return (
    <DashboardShell>
      <Link href="/dashboard/agents" className="text-sm text-slate-400 hover:text-white">← {label}</Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">{thread.title}</h1>
          <p className="text-sm text-slate-400">
            {label} <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-xs text-emerald">AI agent</span>
            {siteName && <> · for {siteName}</>}
          </p>
        </div>
        <form action={deleteThread}>
          <input type="hidden" name="thread_id" value={thread.id} />
          <button className="text-sm text-slate-400 hover:text-red-300">Delete</button>
        </form>
      </div>

      <div className="mt-6">
        <Notice error={typeof error === "string" ? error : null} />
      </div>

      <div className="space-y-4">
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-auto max-w-2xl whitespace-pre-wrap rounded-2xl bg-emerald/10 px-4 py-3 text-slate-100">{m.content}</div>
          ) : (
            <div key={i} id={i === messages.length - 1 ? "latest" : undefined} className={`${card} scroll-mt-24`}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-emerald">
                  {label}
                  {m.skills?.length ? (
                    <span className="text-xs font-normal text-slate-400">
                      used {m.skills.map((k) => getSkill(k)?.label ?? k).join(" + ")}
                    </span>
                  ) : null}
                </span>
                <CopyButton text={m.content} />
              </div>
              <RichText text={m.content} />
            </div>
          ),
        )}
      </div>

      <form action={replyThread} className={`${card} mt-6 space-y-3`}>
        <input type="hidden" name="thread_id" value={thread.id} />
        <p className="text-sm text-slate-300">Want changes? Pick one or type your own.</p>
        <PromptBox starters={FOLLOW_UPS} placeholder="e.g. Make the second ad about our free delivery" rows={3} required maxLength={6000} label="Your reply" />
        <button className={primaryBtn}>Send</button>
        <AgentWorking agentName={label} doing="working on it" usually="about a minute" />
      </form>
    </DashboardShell>
  );
}
