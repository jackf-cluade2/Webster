import Link from "next/link";
import { PLANS } from "@/lib/plans";

export function PricingCards({ claim }: { claim?: string | null } = {}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-6 lg:grid-cols-4">
        {PLANS.map((plan) => {
          const highlight = plan.badge === "Best value";
          const trial = plan.trialDays > 0;
          return (
            <div
              key={plan.id}
              className={`reveal flex flex-col rounded-2xl border p-3 sm:p-6 ${
                trial
                  ? "border-emerald bg-charcoal shadow-[0_0_48px_-8px] shadow-emerald/60 ring-1 ring-emerald"
                  : highlight
                    ? "border-emerald/60 bg-charcoal"
                    : "border-white/10 bg-charcoal/60"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
                {plan.badge && !trial && (
                  <span className="shrink-0 rounded-full bg-emerald/15 px-3 py-1 text-xs font-medium text-emerald">{plan.badge}</span>
                )}
              </div>
              {plan.audience && <p className="mt-2 text-sm font-medium text-amber-300">{plan.audience}</p>}
              {trial && (
                <div data-trial className="mt-4 rounded-xl bg-emerald p-3 text-obsidian sm:p-4">
                  <p className="text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl">{plan.trialDays} days free</p>
                  <p className="mt-1 text-sm leading-snug font-semibold">$0 today. Cancel before day {plan.trialDays + 1} and pay nothing.</p>
                </div>
              )}
              <p className="mt-4 text-4xl font-bold text-white">
                {trial && <span className="mr-2 align-middle text-base font-medium text-slate-300">then</span>}${plan.price}
              </p>
              <p className="mt-1 text-sm text-slate-400">{plan.priceLabel}</p>
              {plan.spotlight && (
                <div className="mt-4 rounded-xl border border-emerald/40 bg-emerald/10 p-3">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald">
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current"><path d="M12 2l2.4 6.9H22l-6 4.6 2.3 7.1L12 16.3l-6.3 4.3L8 13.5 2 8.9h7.6z" /></svg>
                    {plan.spotlight.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{plan.spotlight.text}</p>
                </div>
              )}
              <ul className="mt-6 flex-1 space-y-2 text-sm text-slate-300 max-sm:mt-4 max-sm:text-xs">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="text-emerald">✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href={`/checkout/${plan.id}${claim ? `?claim=${encodeURIComponent(claim)}` : ""}`}
                className={`mt-6 block w-full rounded-full px-2 py-2.5 text-center font-medium max-sm:text-sm sm:px-4 transition ${
                  trial || highlight ? "bg-emerald text-obsidian hover:bg-emerald-dark" : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {plan.trialDays ? `Start ${plan.trialDays}-day free trial` : `Get ${plan.name}`}
              </Link>
              <p className="mt-3 min-h-[3.75rem] text-center text-xs leading-relaxed text-slate-400">{plan.terms}</p>
            </div>
          );
        })}
      </div>

    </>
  );
}
