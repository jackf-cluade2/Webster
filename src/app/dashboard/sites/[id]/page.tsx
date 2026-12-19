import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DashboardShell, Notice, card, ghostBtn, input, primaryBtn } from "@/components/DashboardShell";
import { canBuild } from "@/lib/access";
import { hasActivePlan } from "@/lib/billing";
import { publicSiteUrl } from "@/lib/domains";
import { statusOf } from "@/lib/site-status";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { removeAccess } from "../../account/actions";
import { HandoverOptions } from "@/components/HandoverOptions";
import { SubmitButton } from "@/components/SubmitButton";
import {
  cancelTransfer,
  deleteSite,
  discardRefresh,
  publishRefresh,
  removeCustomDomain,
  restoreVersion,
  setCustomDomain,
  startTransfer,
} from "../../actions";

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

// Reads the signed-in session or URL on every request, so this page renders on the server each time.
export const instant = false;

export default async function SitePage({ params, searchParams }: PageProps<"/dashboard/sites/[id]">) {
  await connection(); // per-request page: wait for the request before reading session data
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: site }, { data: profile }, { data: versions }, { data: transfer }] = await Promise.all([
    supabase.from("sites").select("*").eq("id", id).single(),
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("site_versions").select("id, reason, created_at").eq("site_id", id).order("created_at", { ascending: false }).limit(10),
    supabase.from("site_transfers").select("to_email, created_at").eq("site_id", id).eq("status", "pending").maybeSingle(),
  ]);
  if (!site || !profile) notFound();

  const isOwner = site.owner_id === user.id;
  const db = createServiceClient();
  const [{ data: helpers }, { data: people }] = await Promise.all([
    db.from("site_collaborators").select("user_id, last_checkin_at, profiles!site_collaborators_user_id_fkey(email)").eq("site_id", id),
    db.from("profiles").select("id, email").in("id", [site.owner_id, site.billed_to].filter(Boolean)),
  ]);
  const emailOf = (uid: string | null) => people?.find((p) => p.id === uid)?.email ?? "someone";
  const active = await canBuild(site, profile);
  const canPay = hasActivePlan(profile);
  const url = publicSiteUrl(site.slug, site.custom_domain);
  const link = str(sp.link);

  return (
    <DashboardShell>
      <Link href="/dashboard" className="text-sm text-slate-400 hover:text-white">← All sites</Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">{site.name}</h1>
          {site.html && (
            <a href={url} target="_blank" rel="noreferrer" className="text-sm text-emerald hover:underline">{url}</a>
          )}
        </div>
        <span className={`rounded-full px-3 py-1 text-sm ${statusOf(site.status).className}`}>{statusOf(site.status).label}</span>
      </div>

      <div className="mt-6">
        <Notice error={str(sp.error)} saved={str(sp.saved)} />
        {!isOwner && (
          <p className="mb-6 rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-slate-300">
            You&apos;re helping with this client site. It&apos;s owned by {emailOf(site.owner_id)}. You can update it and publish refreshes; the owner controls the domain and who has access.
          </p>
        )}
        {link && (
          <p className="mb-6 rounded-lg bg-white/5 p-3 text-sm text-slate-300">
            Copy this link and send it to your client. They&apos;ll use it to accept the site: <code className="break-all text-emerald">{link}</code>
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className={`${card} lg:col-span-2`}>
          {site.pending_html && (
            <div className="mb-6 rounded-xl border border-emerald/40 bg-emerald/5 p-4">
              <h2 className="font-semibold text-white">This month&apos;s refresh is ready</h2>
              <p className="mt-1 text-sm text-slate-300">
                {profile.agent_name} prepared a fresh version. Nothing changes on your live site until you publish it.
              </p>
              <div className="mt-3 overflow-hidden rounded-lg border border-white/10 bg-white">
                <iframe title="Refresh preview" srcDoc={site.pending_html} sandbox="allow-scripts" className="h-[420px] w-full" />
              </div>
              <div className="mt-3 flex flex-wrap gap-3">
                <form action={publishRefresh}>
                  <input type="hidden" name="site_id" value={site.id} />
                  <SubmitButton pendingText="Publishing…" className={primaryBtn}>Publish refresh</SubmitButton>
                </form>
                <form action={discardRefresh}>
                  <input type="hidden" name="site_id" value={site.id} />
                  <SubmitButton pendingText="Discarding…" className={ghostBtn}>Keep my current site</SubmitButton>
                </form>
              </div>
            </div>
          )}
          <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold text-white">
            {site.html ? `Ask ${profile.agent_name} for changes` : `Build with ${profile.agent_name}`}
            <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-xs font-medium text-emerald">AI agent</span>
          </h2>
          {!site.html && (
            <p className="mt-1 text-sm text-slate-400">Your agent will design the pages and write the wording from your description.</p>
          )}
          <form action={`/api/sites/${site.id}/build`} method="post" className="mt-4 space-y-3">
            {site.html && (
              <textarea name="notes" rows={3} className={input}
                placeholder={`Tell ${profile.agent_name} what to change: new menu items, a holiday sale, a different color…`} />
            )}
            <SubmitButton
              className={primaryBtn}
              disabled={!active}
              pendingText={`${profile.agent_name} is working on it… (about 1–2 minutes)`}
            >
              {site.html ? "Update my site" : "Build my site"}
            </SubmitButton>
            <p className="text-xs text-slate-500">
              {active ? "Keep this tab open while your agent works." : "Pick a plan to build and update sites."}
            </p>
          </form>

          {site.html && (
            <p className="mt-6 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-sm text-amber-200">
              Your agent writes this content with AI. Before you share the site, check that names, prices, hours and contact details are correct, and fill in anything shown in [brackets].
            </p>
          )}
          <div className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-white">
            {site.html ? (
              // sandbox without allow-same-origin: the preview can't touch Webster's cookies.
              <iframe title="Site preview" srcDoc={site.html} sandbox="allow-scripts" className="h-[640px] w-full" />
            ) : (
              <div className="flex h-64 items-center justify-center bg-obsidian text-slate-500">No preview yet</div>
            )}
          </div>
        </section>

        <div className="space-y-6">
          <section className={card}>
            <h2 className="font-semibold text-white">People and billing</h2>
            <p className="mt-2 text-sm text-slate-300">
              Paid for by {site.billed_to ? emailOf(site.billed_to) : isOwner ? "you (your plan)" : emailOf(site.owner_id)}
            </p>
            {helpers?.length ? (
              <ul className="mt-3 space-y-2 text-sm">
                {helpers.map((h) => (
                  <li key={h.user_id} className="flex items-center justify-between gap-2 text-slate-300">
                    <span className="truncate">{(h.profiles as unknown as { email: string } | null)?.email} can help with updates</span>
                    {isOwner && (
                      <form action={removeAccess}>
                        <input type="hidden" name="site_id" value={site.id} />
                        <input type="hidden" name="user_id" value={h.user_id} />
                        <button className="text-xs text-slate-400 hover:text-red-300">Remove</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Only you can work on this site.</p>
            )}
          </section>

          {isOwner && (
            <>
          <section className={card}>
            <h2 className="font-semibold text-white">Custom domain</h2>
            {site.custom_domain ? (
              <>
                <p className="mt-2 text-sm text-slate-300">{site.custom_domain}</p>
                <p className="mt-2 text-xs text-slate-500">
                  At your domain provider, add an A record for @ pointing to 76.76.21.21, or a CNAME for www pointing to cname.vercel-dns.com.
                </p>
                <form action={removeCustomDomain} className="mt-3">
                  <input type="hidden" name="site_id" value={site.id} />
                  <button className={ghostBtn}>Remove</button>
                </form>
              </>
            ) : (
              <form action={setCustomDomain} className="mt-3 space-y-3">
                <input type="hidden" name="site_id" value={site.id} />
                <input name="domain" placeholder="mybusiness.com" className={input} />
                <SubmitButton pendingText="Connecting…" className={primaryBtn}>Connect domain</SubmitButton>
                <p className="text-xs text-slate-500">Advanced plan and up.</p>
              </form>
            )}
          </section>

          <section className={card}>
            <h2 className="font-semibold text-white">Hand over to a client</h2>
            <p className="mt-1 text-sm text-slate-400">
              Built this for a client? Send it to them for free. They get an email, accept, and the site moves to their own account.
            </p>
            {transfer ? (
              <>
                <p className="mt-3 text-sm text-slate-300">Waiting for {transfer.to_email} to accept.</p>
                <form action={cancelTransfer} className="mt-3">
                  <input type="hidden" name="site_id" value={site.id} />
                  <button className={ghostBtn}>Cancel transfer</button>
                </form>
              </>
            ) : (
              <form action={startTransfer} className="mt-3 space-y-3">
                <input type="hidden" name="site_id" value={site.id} />
                <input name="email" type="email" required placeholder="client@business.com" className={input} />
                <textarea name="message" rows={2} maxLength={1000} placeholder="Personal note (optional)" className={input} />
                <HandoverOptions canPay={canPay} />
                <SubmitButton pendingText="Sending…" className={primaryBtn}>Send handover</SubmitButton>
                <Link href="/dashboard/account#ownership" className="block text-xs text-slate-400 hover:text-white">
                  Handing over several sites? Use Website ownership →
                </Link>
              </form>
            )}
          </section>

            </>
          )}

          <section className={card}>
            <h2 className="font-semibold text-white">History</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {versions?.map((v, i) => (
                <li key={v.id} className="flex items-center justify-between gap-2 text-slate-300">
                  <span>
                    {new Date(v.created_at).toLocaleDateString("en-US", { dateStyle: "medium" })} · {{ build: "First build", refresh: "Monthly refresh", edit: "Your changes" }[v.reason as string] ?? v.reason}
                    {i === 0 && <span className="text-emerald"> (current)</span>}
                  </span>
                  {i > 0 && (
                    <form action={restoreVersion}>
                      <input type="hidden" name="site_id" value={site.id} />
                      <input type="hidden" name="version_id" value={v.id} />
                      <button className="text-emerald hover:underline">Restore</button>
                    </form>
                  )}
                </li>
              ))}
              {!versions?.length && <li className="text-slate-500">Nothing yet.</li>}
            </ul>
          </section>

          {isOwner && <details className="text-sm">
            <summary className="cursor-pointer text-red-400 hover:underline">Delete this site</summary>
            <form action={deleteSite} className="mt-3 rounded-lg border border-red-500/20 bg-red-500/5 p-4">
              <input type="hidden" name="site_id" value={site.id} />
              <p className="text-slate-300">This removes the site, its history and its domain. It can&apos;t be undone.</p>
              <button className="mt-3 rounded-full bg-red-500/80 px-4 py-1.5 text-white hover:bg-red-500">Yes, delete it</button>
            </form>
          </details>}
        </div>
      </div>
    </DashboardShell>
  );
}
