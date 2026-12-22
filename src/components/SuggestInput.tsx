"use client";
import { useRef } from "react";

/** A text field with one-tap suggestions under it. With `add`, each tap adds to what's there instead of replacing it. */
export function SuggestInput({
  name,
  label,
  hint,
  placeholder,
  suggestions,
  add,
  className,
}: {
  name: string;
  label: string;
  hint?: string;
  placeholder?: string;
  suggestions: string[];
  add?: boolean;
  className: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const pick = (s: string) => {
    const box = ref.current;
    if (!box) return;
    const have = box.value.split(",").map((v) => v.trim()).filter(Boolean);
    if (!add) box.value = s;
    else if (!have.some((h) => h.toLowerCase() === s.toLowerCase())) box.value = [...have, s].join(", ");
    box.focus();
  };
  return (
    <div>
      <label className="block font-medium text-white">
        {label}
        {hint && <span className="mt-0.5 block text-sm font-normal text-slate-400">{hint}</span>}
        <input ref={ref} name={name} placeholder={placeholder} className={`${className} mt-2 font-normal`} />
      </label>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`Suggestions for ${label.toLowerCase()}`}>
        {suggestions.map((s) => (
          <button key={s} type="button" onClick={() => pick(s)} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-slate-300 transition hover:border-emerald/50 hover:text-emerald">
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
