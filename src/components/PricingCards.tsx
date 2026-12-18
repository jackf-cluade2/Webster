import Link from "next/link";
import { PLANS } from "@/lib/plans";

export function PricingCards() {
  return (
    <>
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
      {PLANS.map((plan) => {
        const highlight = plan.badge === "Best value";
        return (
          <div
            key={plan.id}
            className={`reveal flex flex-col rounded-2xl border p-6 ${
              highlight ? "border-emerald bg-charcoal shadow-[0_0_40px_-10px] shadow-emerald/40" : "border-white/10 bg-charcoal/60"
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
              {plan.badge && (
                <span className="rounded-full bg-emerald/15 px-3 py-1 text-xs font-medium text-emerald">{plan.badge}</span>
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
            <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">{plan.terms}</p>
          </div>
        );
      })}
    </div>
    <p className="mt-8 text-center text-sm text-slate-500">
      Prices in US dollars. Taxes may apply. See our{" "}
      <Link href="/refunds" className="underline hover:text-white">refund policy</Link> and{" "}
      <Link href="/terms" className="underline hover:text-white">terms</Link>.
    </p>
    </>
  );
}
