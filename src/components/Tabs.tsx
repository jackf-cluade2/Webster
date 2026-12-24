"use client";
import { useEffect, useRef, useState } from "react";

export type Tab = { id: string; label: string; badge?: string | number | null; /** Links to these #anchors open this tab. */ anchors?: string[]; content: React.ReactNode };

/**
 * Tabs that keep every panel on the page, so half-typed text survives switching.
 * A link to #something opens the tab that holds it, which keeps links in emails working.
 */
export function Tabs({ tabs, initial, label }: { tabs: Tab[]; initial?: string; label: string }) {
  const [current, setCurrent] = useState(initial ?? tabs[0].id);
  const latest = useRef(tabs);
  useEffect(() => {
    latest.current = tabs;
  });

  useEffect(() => {
    const open = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!hash) return;
      const tab = latest.current.find((t) => t.id === hash || t.anchors?.includes(hash));
      if (!tab) return;
      setCurrent(tab.id);
      if (tab.id !== hash) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView());
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  const pick = (id: string) => {
    setCurrent(id);
    window.history.replaceState(window.history.state, "", `#${id}`); // reloading stays on this tab
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === current);
    const next = tabs[(i + step + tabs.length) % tabs.length];
    pick(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  return (
    <>
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex flex-wrap border-b sm:flex-nowrap sm:gap-1 sm:overflow-x-auto border-white/10">
        {tabs.map((t) => {
          const on = t.id === current;
          return (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`panel-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => pick(t.id)}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-2.5 py-2.5 text-sm font-medium transition sm:px-4 sm:py-3 ${
                on ? "border-emerald text-white" : "border-transparent text-slate-400 hover:text-white"
              }`}
            >
              {t.label}
              {t.badge ? <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-xs text-emerald">{t.badge}</span> : null}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={t.id !== current} className="pt-6">
          {t.content}
        </div>
      ))}
    </>
  );
}
