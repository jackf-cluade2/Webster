import Link from "next/link";

/** Chips to switch between the sites a page is showing. */
export function SitePicker({ sites, current, base }: { sites: { id: string; name: string }[]; current: string; base: string }) {
  if (sites.length < 2) return null;
  return (
    <nav aria-label="Choose a site" className="mt-6 flex flex-wrap gap-2">
      {sites.map((s) => (
        <Link
          key={s.id}
          href={`${base}?site=${s.id}`}
          aria-current={s.id === current ? "page" : undefined}
          className={`rounded-full border px-3 py-1 text-sm ${s.id === current ? "border-emerald bg-emerald/15 text-emerald" : "border-white/10 text-slate-300 hover:border-white/30"}`}
        >
          {s.name}
        </Link>
      ))}
    </nav>
  );
}

/** A friendly box when a feature needs a bigger plan. */
export function PlanGate({ what }: { what: string }) {
  return (
    <div className="mt-6 rounded-2xl border border-emerald/30 bg-emerald/5 p-6">
      <p className="font-semibold text-white">{what} come with Professional and Webster Unlimited.</p>
      <p className="mt-1 text-sm text-slate-300">Switch plans and you can turn them on here in one click. Your sites and settings stay as they are.</p>
      <Link href="/pricing" className="mt-4 inline-block rounded-full bg-emerald px-5 py-2 font-medium text-obsidian hover:bg-emerald-dark">See plans</Link>
    </div>
  );
}
