"use client";
import { useEffect, useRef, useState } from "react";
import { blanksIn, blanksOf, type Idea, type IdeaGroup } from "@/lib/prompt-ideas";

/**
 * The request box used everywhere a customer talks to their agent. Ready-made ideas fill it in one click;
 * the parts in [brackets] are blanks: the first is selected, Tab jumps to the next, and the form won't send
 * until they're filled in. Ctrl or Cmd + Enter sends.
 */
export function PromptBox({
  name = "request",
  label = "Your request",
  starters,
  groups,
  placeholder,
  defaultValue = "",
  rows = 4,
  maxLength,
  required,
  onIdea,
  onText,
  children,
}: {
  name?: string;
  label?: string;
  starters?: Idea[];
  /** Ideas in groups, shown one group at a time. */
  groups?: IdeaGroup[];
  placeholder: string;
  defaultValue?: string;
  rows?: number;
  maxLength?: number;
  required?: boolean;
  onIdea?: (idea: Idea) => void;
  onText?: (text: string) => void;
  /** Goes between the box and the ideas, so the send button stays close to what was typed. */
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const known = useRef<string[]>([]);
  const [blanks, setBlanks] = useState<string[]>([]);
  const [group, setGroup] = useState(0);
  const ideas = groups ? (groups[group]?.starters ?? []) : (starters ?? []);

  const select = (blank: string) => {
    const box = ref.current;
    if (!box) return;
    const at = box.value.indexOf(blank);
    if (at < 0) return;
    box.focus();
    box.setSelectionRange(at, at + blank.length);
  };

  // Grows with the text, keeps count of the blanks and stops the form from sending while one is left.
  const update = () => {
    const box = ref.current;
    if (!box) return;
    const left = blanksIn(box.value, known.current);
    setBlanks(left);
    box.setCustomValidity(left.length ? `Fill in ${left[0]} first, or delete it.` : "");
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight + 2, 360)}px`;
    onText?.(box.value);
  };

  useEffect(() => {
    const box = ref.current;
    if (!box?.value) return;
    // Text carried over from another box (or a link) may still hold an idea's blanks.
    known.current = [...(starters ?? []), ...(groups ?? []).flatMap((g) => g.starters)].flatMap((i) => blanksOf(i.prompt));
    update();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only for the text the box starts with
  }, []);

  const use = (idea: Idea) => {
    const box = ref.current;
    if (!box) return;
    known.current = blanksOf(idea.prompt);
    box.value = idea.prompt;
    update();
    onIdea?.(idea);
    if (known.current.length) select(known.current[0]);
    else {
      box.focus();
      box.setSelectionRange(box.value.length, box.value.length);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const box = e.currentTarget;
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      box.form?.requestSubmit();
      return;
    }
    if (e.key === "Tab" && !e.shiftKey && blanks.length) {
      const after = blanks.map((b) => box.value.indexOf(b, box.selectionEnd)).filter((i) => i >= 0);
      if (!after.length) return; // nothing further on: Tab leaves the box as usual
      const at = Math.min(...after);
      e.preventDefault();
      box.setSelectionRange(at, box.value.indexOf("]", at) + 1);
    }
  };

  return (
    <div>
      <div className="rounded-xl border border-white/10 bg-obsidian transition focus-within:border-emerald">
        <textarea
          ref={ref}
          name={name}
          aria-label={label}
          rows={rows}
          defaultValue={defaultValue}
          maxLength={maxLength}
          required={required}
          placeholder={placeholder}
          onChange={update}
          onKeyDown={onKeyDown}
          className="block w-full resize-none bg-transparent px-4 py-3 text-white outline-none placeholder:text-slate-500"
        />
        {blanks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 px-4 py-2 text-xs text-slate-400" data-blanks>
            Type over:
            {blanks.map((b) => (
              <button key={b} type="button" onClick={() => select(b)} className="rounded-md bg-amber-400/10 px-2 py-1 text-amber-200 hover:bg-amber-400/20">
                {b.slice(1, -1)}
              </button>
            ))}
          </div>
        )}
      </div>

      {children && <div className="mt-3">{children}</div>}

      {(ideas.length > 0 || groups) && (
        <div className="mt-4" role="group" aria-label="Ready-made requests">
          {groups && groups.length > 1 && (
            <div className="mb-2 flex flex-wrap gap-1 text-sm">
              {groups.map((g, i) => (
                <button
                  key={g.label}
                  type="button"
                  aria-pressed={i === group}
                  onClick={() => setGroup(i)}
                  className={`rounded-lg px-2.5 py-1 transition ${i === group ? "bg-white/10 font-medium text-white" : "text-slate-400 hover:text-white"}`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {ideas.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => use(s)}
                className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-200 transition hover:border-emerald/50 hover:text-emerald"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
