import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, ghostBtn, input, primaryBtn } from "@/components/DashboardShell";
import { SubmitButton } from "@/components/SubmitButton";
import { hasActivePlan } from "@/lib/billing";
import { getPlan } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { cancelPlan, requestRefund, resumePlan } from "./actions";

export const metadata = { title: "Billing and settings · Webster" };

// Reads the signed-in session on every request.
export const instant = false;

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-US", { dateStyle: "long" }) : "");
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

const SAVED: Record<string, string> = {
  canceled: "Your plan is canceled. You won't be charged again, and you keep access until the date shown below.",
  resumed: "Your plan will continue as normal.",
  refund: "We've received your refund request and will reply within 2 business days.",
};

export default async function AccountPage({ searchParams }: PageProps<"/dashboard/account">) {
  await connection(); // per-request page: wait for the request before reading session data
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/account");
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!profile) redirect("/login");

  const plan = getPlan(profile.plan ?? "");
  const active = hasActivePlan(profile);
  const monthly = plan?.billing === "monthly" && profile.stripe_subscription_id;
  const trialing = profile.plan_status === "trialing";
  const saved = str(sp.saved);

  let summary = "You don't have an active plan.";
  if (plan && active && monthly) {
    if (profile.cancel_at_period_end) {
      summary = `Canceled. You won't be charged again. Access ends on ${fmt(trialing ? profile.trial_ends_at : profile.current_period_end)}.`;
    } else if (trialing) {
      summary = `Free trial until ${fmt(profile.trial_ends_at)}. After that, $${plan.price} every month until you cancel.`;
    } else {
      summary = `$${plan.price} per month. Next charge on ${fmt(profile.current_period_end)}.`;
    }
  } else if (plan && active) {
    summary = `Paid once. Active until ${fmt(profile.plan_expires_at)}. Doesn't renew automatically.`;
  } else if (profile.plan_status === "past_due") {
    summary = "Your last payment didn't go through. Update your card to keep your sites updating.";
  }

  return (
    <DashboardShell>
      <h1 className="text-3xl font-bold text-white">Billing and settings</h1>
      <div className="mt-6">
        {saved && SAVED[saved] ? (
          <p role="status" className="mb-6 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">{SAVED[saved]}</p>
        ) : (
          <Notice error={str(sp.error)} />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section id="billing" className={card}>
          <h2 className="text-xl font-semibold text-white">Billing</h2>
          <p className="mt-4 text-sm uppercase tracking-widest text-slate-500">Your plan</p>
          <p className="mt-1 text-lg font-semibold text-white">{plan?.name ?? "No plan"}</p>
          <p className="mt-1 text-slate-400">{summary}</p>

          <div className="mt-6 flex flex-wrap gap-3">
            {!active && (
              <Link href="/pricing" className={primaryBtn}>Choose a plan</Link>
            )}
            {monthly && active && !profile.cancel_at_period_end && (
              <details className="w-full">
                <summary className={`${ghostBtn} inline-block cursor-pointer list-none`}>Cancel plan</summary>
                <form action={cancelPlan} className="mt-3 rounded-lg border border-white/10 bg-obsidian/60 p-4 text-sm text-slate-300">
                  <p>
                    {trialing
                      ? "You won't be charged. Your trial stays active until it ends."
                      : `You won't be charged again. You keep full access until ${fmt(profile.current_period_end)}.`}
                  </p>
                  <SubmitButton pendingText="Canceling…" className="mt-3 rounded-full bg-red-500/80 px-4 py-1.5 text-white hover:bg-red-500">
                    Yes, cancel my plan
                  </SubmitButton>
                </form>
              </details>
            )}
            {monthly && active && profile.cancel_at_period_end && (
              <form action={resumePlan}>
                <SubmitButton pendingText="Saving…" className={primaryBtn}>Keep my plan</SubmitButton>
              </form>
            )}
            {profile.stripe_customer_id && (
              <form action="/api/billing/portal" method="post">
                <button className={ghostBtn}>Update card and see receipts</button>
              </form>
            )}
          </div>

          {plan && (
            <details className="mt-8 border-t border-white/10 pt-6">
              <summary className="cursor-pointer font-medium text-white">Request a refund</summary>
              <p className="mt-2 text-sm text-slate-400">
                One-time plans can be fully refunded within 14 days of purchase. See the{" "}
                <Link href="/refunds" className="text-emerald hover:underline">Refund Policy</Link> for everything else.
              </p>
              <form action={requestRefund} className="mt-3 space-y-3">
                <textarea name="reason" rows={3} className={input} placeholder="Tell us briefly what happened (optional)" />
                <SubmitButton pendingText="Sending…" className={ghostBtn}>Send refund request</SubmitButton>
              </form>
            </details>
          )}
        </section>

        <section id="settings" className={card}>
          <h2 className="text-xl font-semibold text-white">Settings</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="text-white">{user.email}</dd>
            </div>
          </dl>
          <div className="mt-6 space-y-4">
            <div>
              <h3 className="font-medium text-white">Export your data</h3>
              <p className="mt-1 text-sm text-slate-400">Download your account details, every site and its full version history as one file.</p>
              <a href="/api/account/export" className={`${ghostBtn} mt-3 inline-block`}>Download my data</a>
            </div>
            <div>
              <h3 className="font-medium text-white">Password</h3>
              <Link href="/dashboard/password" className={`${ghostBtn} mt-3 inline-block`}>Change password</Link>
            </div>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
