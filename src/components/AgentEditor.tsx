"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AgentWorking } from "@/components/AgentWorking";
import { PromptBox } from "@/components/PromptBox";
import { SubmitButton } from "@/components/SubmitButton";
import { WordEditor } from "@/components/WordEditor";
import type { EditItem, PageEdit } from "@/lib/page-edit-types";
import { MAX_PINS, type Pin } from "@/lib/pins";
import { SITE_IDEAS } from "@/lib/prompt-ideas";

type Mode = "edit" | "customize";

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "edit", label: "Update anytime", hint: "Changes only what you ask for. Your design stays the same." },
  { id: "customize", label: "Customize everything", hint: "Reworks the whole look: layout, colors, fonts and sections." },
];

/** Preview sizes. The page is drawn at this width and scaled to fit, so "Computer" really shows the computer layout. */
const DEVICES = [
  { id: "computer", label: "Computer", width: 1280, icon: <path d="M3 5h18v11H3zM9 20h6M12 16v4" /> },
  { id: "tablet", label: "Tablet", width: 820, icon: <path d="M6 3h12v18H6zM11 18h2" /> },
  { id: "phone", label: "Phone", width: 390, icon: <path d="M8 3h8v18H8zM11 18h2" /> },
] as const;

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
  toolbar,
  isDraft,
  review,
  canReview,
  items,
  version,
  pages,
  photos,
  saveEdits,
  defaultNotes = "",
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
  /** Extra buttons beside the preview, like Undo. */
  toolbar?: React.ReactNode;
  /** The preview shows a draft that visitors can't see yet. */
  isDraft: boolean;
  /** Publish or throw away the draft. */
  review?: React.ReactNode;
  /** False while a refresh or redesign is already waiting: there's room for one unpublished version. */
  canReview: boolean;
  /** Every piece of this page the owner can change by clicking it, and which copy of the page they belong to. */
  items: EditItem[];
  version: string;
  pages: { path: string; label: string }[];
  photos: { url: string; label: string }[];
  saveEdits: (form: FormData) => Promise<void>;
  defaultNotes?: string;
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
  const [reset, setReset] = useState(0);
  const [device, setDevice] = useState<(typeof DEVICES)[number]["id"]>("computer");
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<{ id: number; link: number | null } | null>(null);
  const [edits, setEdits] = useState<Record<number, PageEdit>>({});
  const [showFirst, setShowFirst] = useState(false);
  const [pane, setPane] = useState<"ask" | "preview">("ask"); // phones show one at a time
  const changed = Object.values(edits);
  const stage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });

  // On a phone or small tablet, start with the phone preview: a shrunken computer page is unreadable there.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let first = true;
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width) return; // hidden in another tab
      if (first && width < 480) setDevice("phone");
      first = false;
      setBox({ width, height });
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const deviceWidth = DEVICES.find((d) => d.id === device)!.width;
  const scale = box.width ? Math.min(1, box.width / deviceWidth) : 1;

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

  // A link to the preview, a finished update or "fix the words" opens the right side on a phone.
  useEffect(() => {
    const open = () => {
      const hash = window.location.hash;
      if (hash === "#preview" || hash === "#fix-words" || /[?&]saved=(updated|draft|words|undone|redone)/.test(window.location.search)) setPane("preview");
      if (hash === "#fix-words") {
        setPinning(false);
        setDraft(null);
        setEditing(true);
      }
    };
    const t = setTimeout(open, 0);
    window.addEventListener("hashchange", open);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", open);
    };
  }, []);

  // Clicking words or a picture on the preview picks it; changes show there right away.
  const list = JSON.stringify(changed);
  const pickedId = picked?.id ?? null;
  useEffect(() => {
    frame.current?.contentWindow?.postMessage({ webster: "edit", on: editing, picked: pickedId, list: JSON.parse(list) }, "*");
  }, [editing, pickedId, list, loads]);
  useEffect(() => {
    if (!editing) return;
    const onPick = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.data?.webster !== "edit-pick") return;
      const id = Number(e.data.id);
      const link = e.data.link === null ? null : Number(e.data.link);
      if (items[id]) setPicked({ id, link: link !== null && items[link] ? link : null });
    };
    window.addEventListener("message", onPick);
    return () => window.removeEventListener("message", onPick);
  }, [editing, items]);
  const saving = useRef(false);
  const dirty = changed.length > 0;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!saving.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const stopEditing = () => {
    setEditing(false);
    setPicked(null);
    if (dirty) setReset((n) => n + 1); // draws the page again without the unsaved changes
    setEdits({});
    window.history.replaceState(window.history.state, "", "#preview");
  };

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
    <div className="grid gap-6 xl:grid-cols-[minmax(320px,380px)_minmax(0,1fr)] xl:items-start">
      <div role="group" aria-label="Show" className="grid grid-cols-2 gap-1 rounded-xl bg-charcoal/60 p-1 xl:hidden">
        {([["ask", `Ask ${agentName}`], ["preview", "Preview and edit"]] as const).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={pane === k} onClick={() => setPane(k)} className={`rounded-lg px-3 py-2.5 text-sm font-medium ${pane === k ? "bg-white/10 text-white" : "text-slate-400"}`}>
            {label}
          </button>
        ))}
      </div>
      {editing && (
        <form
          action={saveEdits}
          onSubmit={() => {
            saving.current = true;
          }}
          className="z-40 space-y-4 border-white/10 bg-charcoal p-5 max-xl:fixed max-xl:inset-x-0 max-xl:bottom-0 max-xl:max-h-[60vh] max-xl:overflow-y-auto max-xl:rounded-t-2xl max-xl:border-t max-xl:shadow-2xl xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto xl:rounded-2xl xl:border"
          data-edit-panel
        >
          <input type="hidden" name="site_id" value={siteId} />
          <input type="hidden" name="page" value={page} />
          <input type="hidden" name="version" value={version} />
          <input type="hidden" name="edits" value={list} />
          <h2 className="text-lg font-semibold text-white">Edit words and pictures</h2>
          {!picked && <p className="text-sm text-slate-300">Click any words, button or picture on your page to change it. It&apos;s instant and doesn&apos;t use the AI.</p>}
          <WordEditor siteId={siteId} items={items} edits={edits} picked={picked} pages={pages} photos={photos} inputClass={inputClass} onClose={() => setPicked(null)} onChange={(e) => setEdits((all) => ({ ...all, [e.id]: e }))} />
          <div className="flex flex-wrap gap-2">
            <SubmitButton pendingText="Saving…" disabled={!dirty || !active} className={`${primaryClass} disabled:cursor-not-allowed disabled:opacity-50`}>{isDraft ? "Save to draft" : "Save and publish"}</SubmitButton>
            <button type="button" onClick={stopEditing} className={ghostClass}>{dirty ? "Cancel" : "Done"}</button>
          </div>
        </form>
      )}
      <form
        id="agent-form"
        action={`/api/sites/${siteId}/build`}
        method="post"
        className={`${editing ? "hidden" : pane === "ask" ? "" : "max-xl:hidden"} space-y-4 rounded-2xl border border-white/10 bg-charcoal/60 p-5 xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto`}
        onSubmit={() => {
          try {
            sessionStorage.removeItem(key);
          } catch {}
        }}
      >
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-white">
          Ask {agentName} for changes
          <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-xs font-medium text-emerald">AI agent</span>
        </h2>

        <div>
          <div role="radiogroup" aria-label="What kind of change" className="grid grid-cols-2 gap-1 rounded-xl bg-obsidian p-1">
            {MODES.map((m) => (
              <label
                key={m.id}
                className={`rounded-lg px-2 py-2 text-center text-sm font-medium transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-emerald ${mode === m.id ? "bg-charcoal text-white shadow" : "text-slate-400 hover:text-white"}`}
              >
                <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} className="sr-only" />
                {m.label}
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-slate-400">{MODES.find((m) => m.id === mode)!.hint}</p>
        </div>

        <PromptBox
          name="notes"
          label={`What should ${agentName} change?`}
          rows={4}
          maxLength={2000}
          defaultValue={defaultNotes}
          groups={SITE_IDEAS}
          onIdea={(idea) => setMode(idea.mode ?? "edit")}
          placeholder={mode === "edit" ? "Say it in your own words, or pick an idea below." : "Describe the look you want, like \"dark and bold, menu first\"."}
        >
          <div className="space-y-3">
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
                        <span className="block truncate text-xs text-slate-400">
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
            {isDraft ? (
              <input type="hidden" name="review" value="1" />
            ) : canReview ? (
              <label className="flex items-start gap-2 text-sm text-slate-300">
                <input type="checkbox" name="review" value="1" checked={showFirst} onChange={(e) => setShowFirst(e.target.checked)} className="mt-1 accent-emerald" />
                Show me first, before it goes live
              </label>
            ) : null}
            <button className={`${primaryClass} w-full disabled:cursor-not-allowed disabled:opacity-60`} disabled={!active}>
              {isDraft ? "Update my draft" : mode === "edit" ? "Update my site" : "Customize my site"}
            </button>
            <AgentWorking agentName={agentName} doing={mode === "edit" ? "updating your site" : "redesigning your site"} usually="1 to 2 minutes" />
            <p className="text-xs text-slate-400">
              {active
                ? isDraft
                  ? "You're working on a draft. Visitors see it only after you publish."
                  : showFirst && canReview
                    ? "You'll see it here first. Your live site doesn't change until you publish."
                    : "Changes go live as soon as they're ready. If you don't like them, press Undo."
                : "Pick a plan to build and update sites."}
            </p>
          </div>
        </PromptBox>
      </form>

      <div id="preview" className={`${pane === "preview" ? "" : "max-xl:hidden"} min-w-0 scroll-mt-20 md:scroll-mt-6 ${editing ? "max-xl:pb-[45vh]" : ""}`}>
        {review}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Preview size" className="flex gap-1 rounded-xl bg-charcoal/60 p-1">
            {DEVICES.map((d) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={device === d.id}
                title={d.label}
                onClick={() => setDevice(d.id)}
                className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition ${device === d.id ? "bg-white/10 text-white" : "text-slate-400 hover:text-white"}`}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">{d.icon}</svg>
                <span className="hidden sm:inline">{d.label}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!editing && toolbar}
            {!editing && (
              <button
                type="button"
                disabled={!active}
                onClick={() => {
                  setPinning(false);
                  setDraft(null);
                  setEditing(true);
                }}
                className={`${ghostClass} text-sm disabled:opacity-50`}
              >
                Edit words and pictures
              </button>
            )}
            <button
              type="button"
              hidden={editing}
              onClick={() => {
                setPinning((v) => !v);
                setDraft(null);
              }}
              disabled={full && !pinning}
              aria-pressed={pinning}
              className={`${pinning ? primaryClass : ghostClass} text-sm disabled:opacity-50`}
            >
              {pinning ? "Done commenting" : full ? `Up to ${MAX_PINS} pins` : "Comment on a spot"}
            </button>
          </div>
        </div>
        {!editing && tabs}
        {pinning && !draft && (
          <p className="mb-2 rounded-lg bg-emerald/10 p-2 text-sm text-emerald">Click anywhere on your {pageLabel} page below to pin a comment there. {agentName} will see exactly where you mean.</p>
        )}
        {draft && (
          <div className="mb-2 rounded-xl border border-emerald/40 bg-emerald/5 p-3" data-pin-draft>
            <p className="text-sm text-slate-300">
              Comment on {draft.text ? <span className="text-white">“{draft.text.slice(0, 80)}”</span> : "this spot"}
            </p>
            <div className="mt-2 flex flex-wrap gap-2 sm:flex-nowrap">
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
        <div
          ref={stage}
          className={`h-[70vh] min-h-[460px] overflow-hidden rounded-xl border xl:h-[calc(100vh-13rem)] ${device === "computer" ? "bg-white" : "bg-charcoal/40"} ${pinning || editing ? "border-emerald ring-2 ring-emerald/40" : "border-white/10"}`}
        >
          {/* sandbox without allow-same-origin: the preview can't touch Webster's cookies. */}
          <iframe
            key={reset}
            ref={frame}
            onLoad={onFrameLoad}
            title="Site preview"
            srcDoc={previewHtml}
            sandbox="allow-scripts"
            className="block origin-top-left bg-white"
            style={{
              width: deviceWidth,
              height: box.height ? box.height / scale : "100%",
              transform: `translateX(${Math.max(0, (box.width - deviceWidth * scale) / 2)}px) scale(${scale})`,
            }}
          />
        </div>
        <p className="mt-3 text-sm text-slate-400">
          Your agent writes with AI. Before you share the site, check that names, prices, hours and contact details are correct, and fill in anything shown in [brackets].
        </p>
      </div>
    </div>
  );
}
