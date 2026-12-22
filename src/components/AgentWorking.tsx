"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * Put inside a form that sends work to the agent. While the agent works, it covers the page with what it's
 * doing and how long it has been, so nobody wonders whether the button worked or presses it twice.
 * Works for server actions and for plain forms that post to an API route.
 */
export function AgentWorking({ agentName, doing, usually }: { agentName: string; doing: string; usually: string }) {
  const mark = useRef<HTMLSpanElement>(null);
  const { pending } = useFormStatus(); // server actions
  const [posted, setPosted] = useState(false); // plain forms

  useEffect(() => {
    const form = mark.current?.closest("form");
    if (!form) return;
    const onSubmit = () => {
      if (typeof form.getAttribute("action") === "string" && form.getAttribute("action")!.startsWith("/api/")) setPosted(true);
    };
    const onShow = () => setPosted(false); // back button: the page comes back as it was left
    form.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onShow);
    return () => {
      form.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  return (
    <>
      <span ref={mark} hidden />
      {(pending || posted) && <Panel agentName={agentName} doing={doing} usually={usually} />}
    </>
  );
}

function Panel({ agentName, doing, usually }: { agentName: string; doing: string; usually: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const t = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-obsidian/80 p-6 backdrop-blur-sm" data-agent-working>
      <div role="status" className="w-full max-w-md rounded-2xl border border-white/10 bg-charcoal p-8 text-center shadow-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/webster-mark.svg" alt="" width={56} height={56} className="mx-auto rounded-xl motion-safe:animate-pulse" />
        <p className="mt-5 text-xl font-semibold text-white">{agentName} is {doing}</p>
        <p className="mt-2 text-slate-300">This usually takes {usually}. Keep this tab open.</p>
        <div className="working-bar mt-6 h-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full w-1/3 rounded-full bg-emerald" /></div>
        <p className="mt-3 text-sm tabular-nums text-slate-400" aria-hidden="true">{clock(seconds)}</p>
      </div>
    </div>
  );
}

/** Reloads the page's data every few seconds while a site is being built somewhere else (another tab or person). */
export function RefreshWhileBuilding() {
  const router = useRouter();
  useEffect(() => {
    const started = Date.now();
    const t = setInterval(() => {
      if (Date.now() - started > 15 * 60_000) return clearInterval(t); // builds stop well before this
      router.refresh();
    }, 5000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
