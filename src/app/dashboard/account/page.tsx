import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, ghostBtn, input, primaryBtn } from "@/components/DashboardShell";
import { HandoverOptions } from "@/components/HandoverOptions";
import { SubmitButton } from "@/components/SubmitButton";
import { hasActivePlan } from "@/lib/billing";
import { getPlan } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { handoverChecks, displayStatus, isExpired, transferLink, TRANSFER_DAYS } from "@/lib/transfers";
import { cancelHandover, cancelPlan, requestRefund, resendHandover, resumePlan, sendHandover } from "./actions";

export const metadata = { title: "Billing and settings · Webster" };

// Reads the signed-in session on every request.
export const instant = false;

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-US", { dateStyle: "long" }) : "");
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

const SAVED: Record<string, string> = {
  canceled: "Your plan is canceled. You won't be charged again, and you keep access until the date shown below.",
  resumed: "Your plan will continue as normal.",
  refund: "We've received your refund request and will reply within 2 business days.",
  handover: "Handover sent. We'll email you when your client accepts.",
  resent: "Handover resent. The link is good for another 7 days.",
  "handover-canceled": "Handover canceled. The website stays with you.",
};

export default async function AccountPage({ searchParams }: PageProps<"/dashboard/account">) {
  await connection(); // per-request page: wait for the request before reading session data
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/account");
  const [{ data: profile }, { data: sites }, { data: transfers }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("sites").select("id, name, html, pending_html, custom_domain").eq("owner_id", user.id).order("name"),
    supabase
      .from("site_transfers")
      .select("id, site_id, site_name, to_email, from_owner, message, token, status, created_at, expires_at, accepted_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  if (!profile) redirect("/login");
  const outgoing = (transfers ?? []).filter((t) => t.from_owner === user.id);
  const waiting = outgoing.filter((t) => t.status === "pending" && !isExpired(t));
  const history = outgoing.filter((t) => t.status !== "pending" || isExpired(t)).slice(0, 15);
  const incoming = (transfers ?? []).filter(
    (t) => t.from_owner !== user.id && t.status === "pending" && !isExpired(t) && t.to_email.toLowerCase() === (user.email ?? "").toLowerCase(),
  );
  const pendingSiteIds = new Set(waiting.map((t) => t.site_id));
  const shownLinks = str(sp.links)?.split(" ").filter(Boolean) ?? [];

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

      <section id="ownership" className={`${card} mt-6 scroll-mt-24`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-white">Website ownership</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">
              Hand websites to your clients for free, on every plan. Everything moves with them: the pages, the full version history and any
              connected domain, with no downtime. Your client previews the site before accepting, and you can cancel any time until they do.
            </p>
          </div>
        </div>

        {shownLinks.length > 0 && (
          <div className="mt-4 rounded-lg bg-white/5 p-3 text-sm text-slate-300">
            <p>Email isn&apos;t switched on yet, so copy {shownLinks.length > 1 ? "these links" : "this link"} and send {shownLinks.length > 1 ? "them" : "it"} to your client:</p>
            {shownLinks.map((l) => (
              <code key={l} className="mt-1 block break-all text-emerald">{l}</code>
            ))}
          </div>
        )}

        {incoming.length > 0 && (
          <div className="mt-6 rounded-xl border border-emerald/40 bg-emerald/5 p-4">
            <h3 className="font-semibold text-white">Websites waiting for you</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {incoming.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-slate-300"><strong className="text-white">{t.site_name}</strong> · expires {fmt(t.expires_at)}</span>
                  <Link href={`/transfer/${t.token}`} className={primaryBtn}>Preview and accept</Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          <form action={sendHandover} className="space-y-4 lg:col-span-3">
            <h3 className="font-semibold text-white">Hand over websites</h3>
            {sites?.length ? (
              <fieldset className="max-h-80 space-y-2 overflow-y-auto pr-1">
                <legend className="mb-2 text-sm text-slate-400">Choose one or several. Agencies can hand over a whole client portfolio at once.</legend>
                {sites.map((site) => (
                  <label key={site.id} className="flex cursor-pointer gap-3 rounded-lg border border-white/10 bg-obsidian/40 p-3 hover:border-emerald/40">
                    <input type="checkbox" name="site_ids" value={site.id} className="mt-1 accent-emerald" />
                    <span className="flex-1">
                      <span className="font-medium text-white">{site.name}</span>
                      {pendingSiteIds.has(site.id) && <span className="ml-2 text-xs text-amber-300">Handover already waiting; sending again replaces it</span>}
                      <span className="mt-1 block space-y-0.5 text-xs">
                        {handoverChecks(site).map((c) => (
                          <span key={c.text} className={`block ${c.tone === "warn" ? "text-amber-300" : "text-slate-500"}`}>
                            {c.tone === "warn" ? "! " : "✓ "}
                            {c.text}
                          </span>
                        ))}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="text-sm text-slate-500">You don&apos;t have any websites to hand over yet.</p>
            )}
            <label className="block text-sm text-slate-300">
              Client&apos;s email
              <input name="email" type="email" required placeholder="owner@theirbusiness.com" className={input} />
            </label>
            <label className="block text-sm text-slate-300">
              Personal note (optional)
              <textarea name="message" rows={2} maxLength={1000} className={input} placeholder="Here's your new website. It was great working with you!" />
            </label>
            <HandoverOptions canPay={active} />
            <SubmitButton pendingText="Sending…" className={primaryBtn} disabled={!sites?.length}>
              Send handover
            </SubmitButton>
            <p className="text-xs text-slate-500">
              Your client gets an email with a preview link. They don&apos;t need a Webster account yet; they can create a free one when they accept.
              Links last {TRANSFER_DAYS} days and we remind them before it runs out.
            </p>
          </form>

          <div className="space-y-6 lg:col-span-2">
            <div>
              <h3 className="font-semibold text-white">Waiting for your client</h3>
              {waiting.length ? (
                <ul className="mt-3 space-y-3 text-sm">
                  {waiting.map((t) => (
                    <li key={t.id} className="rounded-lg border border-white/10 bg-obsidian/40 p-3">
                      <p className="font-medium text-white">{t.site_name}</p>
                      <p className="text-slate-400">To {t.to_email} · link expires {fmt(t.expires_at)}</p>
                      <details className="mt-1 text-xs text-slate-500">
                        <summary className="cursor-pointer">Show link</summary>
                        <code className="mt-1 block break-all text-emerald">{transferLink(t.token)}</code>
                      </details>
                      <div className="mt-2 flex gap-3">
                        <form action={resendHandover}>
                          <input type="hidden" name="transfer_id" value={t.id} />
                          <SubmitButton pendingText="Resending…" className="text-emerald hover:underline">Resend</SubmitButton>
                        </form>
                        <form action={cancelHandover}>
                          <input type="hidden" name="transfer_id" value={t.id} />
                          <SubmitButton pendingText="Canceling…" className="text-slate-400 hover:text-white">Cancel</SubmitButton>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">Nothing waiting.</p>
              )}
            </div>
            <div>
              <h3 className="font-semibold text-white">History</h3>
              {history.length ? (
                <ul className="mt-3 space-y-1.5 text-sm text-slate-400">
                  {history.map((t) => (
                    <li key={t.id} className="flex justify-between gap-2">
                      <span className="truncate">{t.site_name} → {t.to_email}</span>
                      <span className={`shrink-0 ${t.status === "accepted" ? "text-emerald" : ""}`}>
                        {displayStatus(t)} {t.accepted_at ? fmt(t.accepted_at) : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">No past handovers.</p>
              )}
            </div>
          </div>
        </div>
      </section>
    </DashboardShell>
  );
}
