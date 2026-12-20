"use client";
import { useMemo, useState } from "react";
import type { HelpTopic } from "@/lib/help";

/** Searchable list of every help article, grouped by topic. */
export function HelpSearch({ topics }: { topics: HelpTopic[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return topics;
    return topics
      .map((t) => ({
        ...t,
        articles: t.articles.filter((a) => {
          const hay = `${t.title} ${a.q} ${a.a.join(" ")}`.toLowerCase();
          return words.every((w) => hay.includes(w));
        }),
      }))
      .filter((t) => t.articles.length);
  }, [q, topics]);
  const count = shown.reduce((n, t) => n + t.articles.length, 0);

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Search help articles</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 fill-none stroke-slate-400 stroke-2" strokeLinecap="round">
          <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5" />
        </svg>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search for help, e.g. cancel, domain, rename agent"
          className="w-full rounded-full border border-white/10 bg-obsidian py-3 pl-12 pr-4 text-white outline-none focus:border-emerald"
        />
      </label>

      {!q && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {topics.map((t) => (
            <a key={t.id} href={`#${t.id}`} className="rounded-2xl border border-white/10 bg-charcoal/60 p-5 transition hover:border-emerald/50">
              <p className="font-semibold text-white">{t.title}</p>
              <p className="mt-1 text-sm text-slate-400">{t.blurb}</p>
              <p className="mt-3 text-xs text-emerald">{t.articles.length} articles</p>
            </a>
          ))}
        </div>
      )}

      {q && <p className="mt-6 text-sm text-slate-400" role="status">{count ? `${count} result${count === 1 ? "" : "s"}` : "No articles match. Try other words, or contact us below."}</p>}

      <div className="mt-10 space-y-10">
        {shown.map((t) => (
          <section key={t.id} id={t.id} className="scroll-mt-24">
            <h2 className="text-xl font-semibold text-white">{t.title}</h2>
            <div className="mt-4 divide-y divide-white/5 rounded-2xl border border-white/10 bg-charcoal/60">
              {t.articles.map((a) => (
                <details key={a.id} id={a.id} open={!!q} className="group px-5 py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-white [&::-webkit-details-marker]:hidden">
                    {a.q}
                    <span aria-hidden="true" className="text-slate-500 transition group-open:rotate-45">+</span>
                  </summary>
                  <div className="mt-3 space-y-2 text-sm leading-relaxed text-slate-300">
                    {a.a.map((p) => <p key={p}>{p}</p>)}
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
