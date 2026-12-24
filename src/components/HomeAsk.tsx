"use client";
import { useState } from "react";
import { AgentWorking } from "@/components/AgentWorking";
import { PromptBox } from "@/components/PromptBox";
import { SITE_IDEAS, type IdeaGroup } from "@/lib/prompt-ideas";

type Kind = "site" | "write";

/** The ask box on the home screen: change a website, or have the agent write something, without finding the right page first. */
export function HomeAsk({
  agentName,
  sites,
  writeIdeas,
  startThread,
  initialText = "",
  inputClass,
  primaryClass,
}: {
  agentName: string;
  sites: { id: string; name: string }[];
  writeIdeas: IdeaGroup[];
  startThread: (form: FormData) => Promise<void>;
  initialText?: string;
  inputClass: string;
  primaryClass: string;
}) {
  const [kind, setKind] = useState<Kind>("site");
  const [siteId, setSiteId] = useState(sites[0].id);
  const [mode, setMode] = useState<"edit" | "customize">("edit");
  const [text, setText] = useState(initialText); // keeps what was typed when switching between the two
  const siteName = sites.find((s) => s.id === siteId)?.name;

  // The site picker and send button, right under the box.
  const send = (footer: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      {sites.length > 1 && (
        <label className="flex items-center gap-2 text-sm text-slate-300">
          For
          <select name="site_id" value={siteId} onChange={(e) => setSiteId(e.target.value)} className={`${inputClass} !mt-0 !w-auto max-w-[14rem]`}>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
      {sites.length === 1 && <input type="hidden" name="site_id" value={siteId} />}
      {footer}
    </div>
  );

  return (
    <section aria-label={`Ask ${agentName}`} className="rounded-2xl border border-emerald/25 bg-charcoal/60 p-4 sm:p-6" data-home-ask>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-white">What should {agentName} do?</h2>
        <div role="group" aria-label="What kind of help" className="flex gap-1 rounded-xl bg-obsidian p-1 text-sm">
          {([["site", "Change my website"], ["write", "Write something"]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`rounded-lg px-3 py-1.5 font-medium transition ${kind === k ? "bg-charcoal text-white shadow" : "text-slate-400 hover:text-white"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {kind === "site" ? (
        <form key="site" action={`/api/sites/${siteId}/build`} method="post" className="mt-4">
          <input type="hidden" name="mode" value={mode} />
          <PromptBox
            name="notes"
            label={`What should ${agentName} change on your website?`}
            rows={3}
            maxLength={2000}
            required
            defaultValue={text}
            groups={SITE_IDEAS}
            onIdea={(i) => setMode(i.mode ?? "edit")}
            onText={(t) => {
              setText(t);
              if (!t.trim()) setMode("edit");
            }}
            placeholder="Say it in your own words. For example: add our holiday hours, closed Dec 24 to 26."
          >
            {send(
              <>
                <button className={primaryClass}>Update {sites.length === 1 ? siteName : "this site"}</button>
                <AgentWorking agentName={agentName} doing={mode === "edit" ? `updating ${siteName}` : `redesigning ${siteName}`} usually="1 to 2 minutes" />
                <p className="text-sm text-slate-400">
                  {mode === "edit" ? (
                    "Goes live when it's ready. You can undo it in one click."
                  ) : (
                    <>
                      This reworks your whole look.{" "}
                      <button type="button" onClick={() => setMode("edit")} className="text-emerald hover:underline">Only change what I ask</button>
                    </>
                  )}
                </p>
              </>,
            )}
          </PromptBox>
        </form>
      ) : (
        <form key="write" action={startThread} className="mt-4">
          <PromptBox
            rows={3}
            required
            label={`What should ${agentName} write?`}
            defaultValue={text}
            groups={writeIdeas}
            onText={setText}
            placeholder="Ads, posts, emails, video scripts. For example: 3 Instagram posts about our weekend special."
          >
            {send(
              <>
                <button className={primaryClass}>Ask {agentName}</button>
                <AgentWorking agentName={agentName} doing="writing" usually="about a minute" />
                <p className="text-sm text-slate-400">You get text to copy and use. Your website doesn&apos;t change.</p>
              </>,
            )}
          </PromptBox>
        </form>
      )}
    </section>
  );
}
