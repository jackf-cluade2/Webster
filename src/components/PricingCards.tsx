import Link from "next/link";
import { AGENCY_PLAN, CORE_PLANS } from "@/lib/plans";

export function PricingCards() {
  const agency = AGENCY_PLAN;
  return (
    <>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {CORE_PLANS.map((plan) => {
          const highlight = plan.badge === "Best value";
          return (
            <div
              key={plan.id}
              className={`reveal flex flex-col rounded-2xl border p-6 ${
                highlight ? "border-emerald bg-charcoal shadow-[0_0_40px_-10px] shadow-emerald/40" : "border-white/10 bg-charcoal/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
                {plan.badge && (
                  <span className="shrink-0 rounded-full bg-emerald/15 px-3 py-1 text-xs font-medium text-emerald">{plan.badge}</span>
                )}
              </div>
              <p className="mt-4 text-4xl font-bold text-white">${plan.price}</p>
              <p className="mt-1 text-sm text-slate-400">{plan.priceLabel}</p>
              <ul className="mt-6 flex-1 space-y-2 text-sm text-slate-300">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="text-emerald">✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href={`/checkout/${plan.id}`}
                className={`mt-6 block w-full rounded-full px-4 py-2.5 text-center font-medium transition ${
                  highlight ? "bg-emerald text-obsidian hover:bg-emerald-dark" : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {plan.trialDays ? `Start ${plan.trialDays}-day free trial` : `Get ${plan.name}`}
              </Link>
              <p className="mt-3 min-h-[3.75rem] text-center text-xs leading-relaxed text-slate-500">{plan.terms}</p>
            </div>
          );
        })}
      </div>

      <div
        id="agency"
        className="reveal mt-8 scroll-mt-24 overflow-hidden rounded-3xl border border-amber-300/30 bg-gradient-to-br from-charcoal via-charcoal to-amber-300/10 p-8 lg:flex lg:items-center lg:gap-10"
      >
        <div className="lg:flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-2xl font-bold text-white">{agency.name}</h3>
            <span className="rounded-full bg-amber-300/15 px-3 py-1 text-xs font-medium text-amber-300">{agency.badge}</span>
          </div>
          <p className="mt-2 font-medium text-amber-300">{agency.requiredFor}.</p>
          <p className="mt-3 max-w-xl text-slate-300">
            Built for teams that sell and run websites for many businesses. Get the best of Webster for every client, every month, under your own brand.
          </p>
          <ul className="mt-5 grid gap-2 text-sm text-slate-300 sm:grid-cols-2">
            {agency.features.map((f) => (
              <li key={f} className="flex gap-2">
                <span className="text-amber-300">✓</span>
                {f}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-8 shrink-0 text-center lg:mt-0 lg:w-64">
          <p className="text-5xl font-bold text-white">${agency.price}</p>
          <p className="mt-1 text-sm text-slate-400">{agency.priceLabel}</p>
          <Link
            href={`/checkout/${agency.id}`}
            className="mt-6 block rounded-full bg-amber-300 px-4 py-3 font-medium text-obsidian transition hover:bg-amber-200"
          >
            Get Agency
          </Link>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">{agency.terms}</p>
        </div>
      </div>

      <p className="mt-8 text-center text-sm text-slate-500">
        Prices in US dollars. Taxes may apply. See our{" "}
        <Link href="/refunds" className="underline hover:text-white">refund policy</Link> and{" "}
        <Link href="/terms" className="underline hover:text-white">terms</Link>.
      </p>
    </>
  );
}
