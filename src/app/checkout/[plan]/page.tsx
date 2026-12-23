import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { autoRenewalWording, START_NOW_WORDING } from "@/lib/consent";
import { switchSummaryFor } from "@/lib/extra-sites";
import { alreadyPaysMonthly, planChangeNote, termsFor, trialDaysFor } from "@/lib/billing";
import { getPlan } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Checkout · Webster" };

// Reads the URL on every request.
export const instant = false;

export default async function CheckoutPage({ params, searchParams }: PageProps<"/checkout/[plan]">) {
  const plan = getPlan((await params).plan);
  if (!plan) notFound();
  const { error, claim } = await searchParams;
  const claimToken = typeof claim === "string" && /^[\w-]{8,64}$/.test(claim) ? claim : null;

  // Signed in and switching plans: show what happens to extra sites under the new plan.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user ? await supabase.from("profiles").select("*").eq("id", user.id).single() : { data: null };
  const switching = profile ? await switchSummaryFor(profile, plan) : null;
  const trialDays = trialDaysFor(profile, plan);
  const change = planChangeNote(profile, plan);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl px-6 py-16">
        <Link href="/pricing" className="text-sm text-slate-400 hover:text-white">← All plans</Link>
        <div className="mt-4 rounded-2xl border border-white/10 bg-charcoal/60 p-8">
          <p className="text-sm uppercase tracking-widest text-emerald">Your plan</p>
          <h1 className="mt-1 text-3xl font-bold text-white">{plan.name}</h1>
          {plan.audience && <p className="mt-2 text-sm font-medium text-amber-300">{plan.audience}</p>}
          <p className="mt-2 text-2xl font-semibold text-white">
            ${plan.price}
            <span className="text-base font-normal text-slate-400"> {plan.billing === "monthly" ? "per month" : `once, for ${plan.months} months`}</span>
          </p>
          {plan.spotlight && (
            <div className="mt-4 rounded-xl border border-emerald/40 bg-emerald/10 p-3">
              <p className="text-sm font-semibold text-emerald">★ {plan.spotlight.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{plan.spotlight.text}</p>
            </div>
          )}
          <ul className="mt-6 space-y-2 text-sm text-slate-300">
            {plan.features.map((f) => (
              <li key={f} className="flex gap-2"><span className="text-emerald">✓</span>{f}</li>
            ))}
          </ul>

          <div className="mt-6 rounded-xl bg-obsidian/60 p-4 text-sm text-slate-300">
            <p className="font-medium text-white">What you&apos;ll pay</p>
            <p className="mt-1">{termsFor(plan, trialDays)}</p>
          </div>

          {change && (
            <div data-plan-change className="mt-4 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-slate-200">
              <p className="font-medium text-white">Your plan now</p>
              <p className="mt-1">{change}</p>
            </div>
          )}

          {switching && (
            <div data-switch className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 p-4 text-sm text-slate-200">
              <p className="font-medium text-white">Your extra sites</p>
              <p className="mt-1">{switching}</p>
            </div>
          )}

          {typeof error === "string" && (
            <p role="alert" className="mt-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>
          )}

          {alreadyPaysMonthly(profile, plan) ? (
            <div data-already-paying className="mt-6 rounded-xl bg-emerald/10 p-4 text-sm text-slate-200">
              <p className="font-medium text-white">You already have {plan.name}</p>
              <p className="mt-1">There&apos;s nothing more to buy. Update your card or cancel in Billing.</p>
              <Link href="/dashboard/account" className="mt-3 inline-block rounded-full bg-emerald px-5 py-2 font-medium text-obsidian transition hover:bg-emerald-dark">Go to Billing</Link>
            </div>
          ) : (
          <form action="/api/checkout" method="post" className="mt-6 space-y-4">
            <input type="hidden" name="plan" value={plan.id} />
            {claimToken && <input type="hidden" name="claim" value={claimToken} />}
            {plan.billing === "monthly" && (
              <label className="flex items-start gap-3 text-sm text-slate-300">
                <input type="checkbox" name="auto_renewal" required className="mt-1 shrink-0 self-start accent-emerald" />
                <span>{autoRenewalWording({ ...plan, trialDays })}</span>
              </label>
            )}
            <label className="flex items-start gap-3 text-sm text-slate-300">
              <input type="checkbox" name="start_now" required className="mt-1 shrink-0 self-start accent-emerald" />
              <span>{START_NOW_WORDING}</span>
            </label>
            <SubmitButton
              pendingText="Opening secure checkout…"
              className="w-full rounded-full bg-emerald px-4 py-3 font-medium text-obsidian transition hover:bg-emerald-dark"
            >
              {trialDays ? `Start my ${trialDays}-day free trial` : `Continue to payment`}
            </SubmitButton>
            <p className="text-center text-xs text-slate-500">
              Payments are processed securely by Stripe. See our{" "}
              <Link href="/terms" className="underline hover:text-white">Terms</Link>,{" "}
              <Link href="/refunds" className="underline hover:text-white">Refund Policy</Link> and{" "}
              <Link href="/privacy" className="underline hover:text-white">Privacy Policy</Link>.
            </p>
          </form>
          )}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
