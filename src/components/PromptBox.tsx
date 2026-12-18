"use client";
import { useRef } from "react";

// The request box with one-click starters, so customers never face an empty prompt.
export function PromptBox({
  starters,
  placeholder,
  defaultValue = "",
  rows = 4,
}: {
  starters: { label: string; prompt: string }[];
  placeholder: string;
  defaultValue?: string;
  rows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div>
      {starters.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Ready-made tasks">
          {starters.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => {
                if (!ref.current) return;
                ref.current.value = s.prompt;
                ref.current.focus();
              }}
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
