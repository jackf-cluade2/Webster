"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { MAX_PINS, type Pin } from "@/lib/pins";

type Mode = "edit" | "customize";

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "edit", label: "Update anytime", hint: "Small details: wording, prices, hours, a photo. Your design stays the same." },
  { id: "customize", label: "Customize everything", hint: "Rework the whole site or store: layout, colors, fonts and sections." },
];

/**
 * The "ask your agent" box and the site preview, together, so the owner can pin comments on exact spots.
 * Pins are kept for this browser tab while the owner switches pages, and are sent with the request.
 */
export function AgentEditor({
  siteId,
  agentName,
  active,
  page,
  pageLabel,
  previewHtml,
  tabs,
  inputClass,
  primaryClass,
  ghostClass,
}: {
  siteId: string;
  agentName: string;
  active: boolean;
  page: string;
  pageLabel: string;
  previewHtml: string;
  tabs: React.ReactNode;
  inputClass: string;
  primaryClass: string;
  ghostClass: string;
}) {
  const key = `webster-pins-${siteId}`;
  const frame = useRef<HTMLIFrameElement>(null);
  const [mode, setMode] = useState<Mode>("edit");
  const [pinning, setPinning] = useState(false);
  const [pins, setPins] = useState<Pin[]>([]);
  const [draft, setDraft] = useState<Omit<Pin, "comment"> | null>(null);
  const [comment, setComment] = useState("");
  const [loads, setLoads] = useState(0);

  // Pins survive switching between pages of the site (each switch reloads this page). They're read back
  // once the preview has loaded, and saved only after that, so an empty start never wipes them.
  const restored = useRef(false);
  const restore = useCallback(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      if (Array.isArray(saved) && saved.length) setPins(saved.slice(0, MAX_PINS));
    } catch {}
  }, [key]);
  useEffect(() => {
    const t = setTimeout(restore, 0); // in case the preview loaded before this page was ready
    return () => clearTimeout(t);
  }, [restore]);
  useEffect(() => {
    if (!restored.current) return;
    try {
      sessionStorage.setItem(key, JSON.stringify(pins));
    } catch {}
  }, [key, pins]);

  // Tell the preview which pins to draw on this page, and whether clicks pick a spot.
  useEffect(() => {
    const send = () =>
      frame.current?.contentWindow?.postMessage({ webster: "pins", on: pinning && !draft, list: [...pins.filter((p) => p.page === page), ...(draft ? [draft] : [])] }, "*");
    send();
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data || typeof e.data !== "object") return;
      if (e.data.webster === "pins-ready") {
        restore();
        send();
      }
      if (e.data.webster === "pin" && pinning && pins.length < MAX_PINS) {
        const d = e.data as Record<string, unknown>;
        const s = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
        const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0);
        setDraft({ page, tag: s(d.tag, 20), text: s(d.text, 120), section: s(d.section, 80), x: n(d.x), y: n(d.y) });
        setComment("");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [pins, draft, pinning, page, loads, restore]);

  const onFrameLoad = () => {
    restore();
    setLoads((n) => n + 1); // re-send the pins to the freshly loaded preview
  };

  const addPin = () => {
    if (!draft || !comment.trim()) return;
    restore();
    setPins((list) => [...list, { ...draft, comment: comment.trim().slice(0, 500) }]);
    setDraft(null);
    setComment("");
  };
  const numberOf = (p: Pin) => pins.filter((q) => q.page === p.page).indexOf(p) + 1;
  const full = pins.length >= MAX_PINS;

  return (
    <>
      <form
        id="agent-form"
        action={`/api/sites/${siteId}/build`}
        method="post"
        className="mt-4 space-y-3"
        onSubmit={() => {
          try {
            sessionStorage.removeItem(key);
          } catch {}
        }}
      >
        <div role="radiogroup" aria-label="What kind of change" className="grid gap-2 sm:grid-cols-2">
          {MODES.map((m) => (
            <label
              key={m.id}
              className={`cursor-pointer rounded-xl border p-3 text-sm ${mode === m.id ? "border-emerald bg-emerald/10" : "border-white/10 bg-obsidian/40 hover:border-white/20"}`}
            >
              <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} className="sr-only" />
              <span className="block font-semibold text-white">{m.label}</span>
              <span className="text-slate-400">{m.hint}</span>
            </label>
          ))}
        </div>
        <textarea
          name="notes"
          rows={3}
          className={inputClass}
          placeholder={
            mode === "edit"
              ? `Tell ${agentName} what to change: new prices, holiday hours, a new menu item… or pin a comment on the preview below.`
              : `Describe the new look: "make it feel like a modern café", "dark and bold", "put the shop first"…`
          }
        />
        <input type="hidden" name="pins" value={JSON.stringify(pins)} />
        {pins.length > 0 && (
          <div className="rounded-xl border border-white/10 bg-obsidian/40 p-3" data-pin-list>
            <p className="text-sm font-medium text-white">Pinned comments ({pins.length})</p>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
              {pins.map((p, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald text-[11px] font-bold text-obsidian">{numberOf(p)}</span>
                  <span className="min-w-0 flex-1">
                    {p.comment}
                    <span className="block truncate text-xs text-slate-500">
                      {p.page === "/" ? "Home" : p.page.slice(1)}
                      {p.text ? ` · “${p.text.slice(0, 60)}”` : ""}
                    </span>
                  </span>
                  <button type="button" onClick={() => setPins((list) => list.filter((_, j) => j !== i))} className="text-xs text-slate-400 hover:text-red-300">
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <SubmitButton className={primaryClass} disabled={!active} pendingText={`${agentName} is working on it… (about 1–2 minutes)`}>
          {mode === "edit" ? "Update my site" : "Customize my site"}
        </SubmitButton>
        <p className="text-xs text-slate-500">{active ? "Keep this tab open while your agent works." : "Pick a plan to build and update sites."}</p>
      </form>

      <p className="mt-6 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-sm text-amber-200">
        Your agent writes this content with AI. Before you share the site, check that names, prices, hours and contact details are correct, and fill in anything shown in [brackets].
      </p>

      <div id="preview" className="mt-4 scroll-mt-24">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>{tabs}</div>
          <button
            type="button"
            onClick={() => {
              setPinning((v) => !v);
              setDraft(null);
            }}
            disabled={full && !pinning}
            aria-pressed={pinning}
            className={`${pinning ? primaryClass : ghostClass} disabled:opacity-50`}
          >
            {pinning ? "Done commenting" : full ? `Up to ${MAX_PINS} pins` : "📍 Comment on a spot"}
          </button>
        </div>
        {pinning && !draft && (
          <p className="mb-2 rounded-lg bg-emerald/10 p-2 text-sm text-emerald">Click anywhere on your {pageLabel} page below to pin a comment there. {agentName} will see exactly where you mean.</p>
        )}
        {draft && (
          <div className="mb-2 rounded-xl border border-emerald/40 bg-emerald/5 p-3" data-pin-draft>
            <p className="text-sm text-slate-300">
              Comment on {draft.text ? <span className="text-white">“{draft.text.slice(0, 80)}”</span> : "this spot"}
            </p>
            <div className="mt-2 flex gap-2">
              <input
                autoFocus
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addPin();
                  }
                }}
                maxLength={500}
                placeholder="What should change here? e.g. make this button bigger"
                aria-label="Your comment for this spot"
                className={`${inputClass} !mt-0`}
              />
              <button type="button" onClick={addPin} disabled={!comment.trim()} className={`${primaryClass} shrink-0 disabled:opacity-50`}>Add pin</button>
              <button type="button" onClick={() => setDraft(null)} className={`${ghostClass} shrink-0`}>Cancel</button>
            </div>
          </div>
        )}
        <div className={`overflow-hidden rounded-xl border bg-white ${pinning ? "border-emerald ring-2 ring-emerald/40" : "border-white/10"}`}>
          {/* sandbox without allow-same-origin: the preview can't touch Webster's cookies. */}
          <iframe ref={frame} onLoad={onFrameLoad} title="Site preview" srcDoc={previewHtml} sandbox="allow-scripts" className="h-[640px] w-full" />
        </div>
      </div>
    </>
  );
}
