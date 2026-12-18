"use client";
import { useRef } from "react";

// The request box with one-click starters, so customers never face an empty prompt.
export function PromptBox({
  starters = [],
  groups,
  placeholder,
  defaultValue = "",
  rows = 4,
}: {
  starters?: { label: string; prompt: string }[];
  /** Starters grouped by skill, shown as labelled rows. */
  groups?: { label: string; starters: { label: string; prompt: string }[] }[];
  placeholder: string;
  defaultValue?: string;
  rows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fill = (prompt: string) => {
    if (!ref.current) return;
    ref.current.value = prompt;
    ref.current.focus();
  };
  return (
    <div>
      {groups && (
        <div className="mb-4 space-y-2" role="group" aria-label="Ready-made tasks">
          {groups.map((g) => (
            <div key={g.label} className="flex flex-wrap items-center gap-2">
              <span className="w-24 shrink-0 text-xs font-medium uppercase tracking-widest text-slate-500">{g.label}</span>
              {g.starters.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => fill(s.prompt)}
                  className="rounded-full border border-emerald/30 bg-emerald/5 px-3 py-1.5 text-sm text-emerald hover:bg-emerald/15"
                >
                  {s.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      {starters.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Ready-made tasks">
          {starters.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => fill(s.prompt)}
              className="rounded-full border border-emerald/30 bg-emerald/5 px-3 py-1.5 text-sm text-emerald hover:bg-emerald/15"
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
      <textarea
        ref={ref}
        name="request"
        rows={rows}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="w-full rounded-lg border border-white/10 bg-obsidian px-3 py-2 text-white outline-none focus:border-emerald"
      />
    </div>
  );
}
