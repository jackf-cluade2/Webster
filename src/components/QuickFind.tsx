"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

type Item = { label: string; hint: string; href: string; words?: string };

const PAGES: Item[] = [
  { label: "My sites", hint: "Home", href: "/dashboard" },
  { label: "New website", hint: "Build", href: "/dashboard/new", words: "add create site" },
  { label: "AI agent", hint: "Build", href: "/dashboard/agents", words: "ask ads scripts marketing seo posts emails rename name" },
  { label: "Online store", hint: "Build", href: "/dashboard/store", words: "products orders sell shop payouts" },
  { label: "Bookings", hint: "Build", href: "/dashboard/bookings", words: "calendar appointments reservations hours services" },
  { label: "Domains", hint: "Build", href: "/dashboard/domains", words: "web address url" },
  { label: "Growth", hint: "Grow", href: "/dashboard/growth", words: "visits results stats traffic tip" },
  { label: "Leads", hint: "Grow", href: "/dashboard/leads", words: "messages inbox reviews forms" },
  { label: "Customers", hint: "Grow", href: "/dashboard/customers", words: "list csv download emails" },
  { label: "Clients", hint: "Grow", href: "/dashboard/clients", words: "agency check-in" },
  { label: "Free preview", hint: "Grow", href: "/preview", words: "win client demo" },
  { label: "Website ownership", hint: "Account", href: "/dashboard/account#ownership", words: "hand over transfer client" },
  { label: "Billing", hint: "Account", href: "/dashboard/account", words: "cancel plan refund card receipts payment extra sites" },
  { label: "Plans", hint: "Account", href: "/pricing", words: "upgrade price" },
  { label: "Settings", hint: "Account", href: "/dashboard/settings", words: "password name email company export data" },
  { label: "Help center", hint: "Account", href: "/help", words: "support contact question" },
];

/** Jump to any page or site, or hand what was typed to the agent. Opens from the sidebar or with Ctrl/Cmd + K. */
export function QuickFind({ sites, agentName }: { sites: { id: string; name: string }[]; agentName: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const siteItems = sites.flatMap((s): Item[] => [
      { label: s.name, hint: "Edit site", href: `/dashboard/sites/${s.id}` },
      ...(q
        ? [
            { label: `${s.name}: photos and pages`, hint: "Site", href: `/dashboard/sites/${s.id}#content`, words: "logo pictures gallery" },
            { label: `${s.name}: business and brand`, hint: "Site", href: `/dashboard/sites/${s.id}#brand`, words: "colors fonts details brand kit" },
            { label: `${s.name}: words and pictures`, hint: "Site", href: `/dashboard/sites/${s.id}#fix-words`, words: "edit text typo change photo swap link" },
            { label: `${s.name}: Google and sharing`, hint: "Site", href: `/dashboard/sites/${s.id}#google`, words: "seo search title description social" },
            { label: `${s.name}: settings`, hint: "Site", href: `/dashboard/sites/${s.id}#settings`, words: "offline unpublish hide delete domain hand over" },
            { label: `${s.name}: history`, hint: "Site", href: `/dashboard/sites/${s.id}#history`, words: "restore undo versions" },
          ]
        : []),
    ]);
    if (!q) return [...siteItems.slice(0, 5), ...PAGES];
    const words = q.split(/\s+/);
    const found = [...PAGES, ...siteItems]
      .filter((i) => words.every((w) => `${i.label} ${i.words ?? ""}`.toLowerCase().includes(w)))
      .sort((a, b) => Number(b.label.toLowerCase().startsWith(q)) - Number(a.label.toLowerCase().startsWith(q)))
      .slice(0, 8);
    return [...found, { label: `Ask ${agentName}: “${query.trim()}”`, hint: "AI agent", href: `/dashboard?ask=${encodeURIComponent(query.trim().slice(0, 500))}` }];
  }, [query, sites, agentName]);

  const go = (item?: Item) => {
    if (!item) return;
    setOpen(false);
    router.push(item.href);
  };

  return (
    <>
      <button
        type="button"
        data-find-button
        onClick={() => setOpen(true)}
        className="rail-stack mb-4 flex w-full items-center gap-3 rounded-lg border border-white/10 bg-obsidian/60 px-3 py-2 text-sm text-slate-400 transition hover:border-white/25 hover:text-white"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current stroke-2" strokeLinecap="round"><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" /></svg>
        <span className="rail-text">Find anything</span>
        <kbd className="ml-auto hidden md:block font-sans text-xs text-slate-400">Ctrl K</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Find anything"
        onClose={() => {
          setOpen(false);
          setQuery("");
          setAt(0);
        }}
        onClick={(e) => e.target === dialog.current && setOpen(false)}
        className="mx-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] rounded-2xl border border-white/10 bg-charcoal p-0 text-slate-200 shadow-2xl backdrop:bg-obsidian/70 backdrop:backdrop-blur-sm"
      >
        {open && (
          <div>
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setAt(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  setAt((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  go(items[at]);
                }
              }}
              role="combobox"
              aria-expanded="true"
              aria-controls="quick-find-list"
              aria-activedescendant={`quick-find-${at}`}
              aria-label="Find a page or site, or ask your agent"
              placeholder={`Find a page or site, or ask ${agentName}`}
              className="w-full border-b border-white/10 bg-transparent px-5 py-4 text-lg text-white outline-none placeholder:text-slate-500"
            />
            <ul id="quick-find-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
              {items.map((item, i) => (
                <li
                  key={item.href + item.label}
                  id={`quick-find-${i}`}
                  role="option"
                  aria-selected={i === at}
                  ref={(el) => {
                    if (i === at) el?.scrollIntoView({ block: "nearest" });
                  }}
                  onMouseMove={() => setAt(i)}
                  onClick={() => go(item)}
                  className={`flex cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2.5 ${i === at ? "bg-emerald/15 text-white" : ""}`}
                >
                  <span className="truncate">{item.label}</span>
                  <span className="shrink-0 text-xs text-slate-400">{item.hint}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </dialog>
    </>
  );
}
