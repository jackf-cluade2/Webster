import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DashboardShell, Notice, card, ghostBtn, input, primaryBtn } from "@/components/DashboardShell";
import { hasActivePlan } from "@/lib/billing";
import { publicSiteUrl } from "@/lib/domains";
import { createClient } from "@/lib/supabase/server";
import {
  cancelTransfer,
  deleteSite,
  removeCustomDomain,
  restoreVersion,
  setCustomDomain,
  startTransfer,
} from "../../actions";

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

// Reads the signed-in session or URL on every request, so this page renders on the server each time.
export const instant = false;

export default async function SitePage({ params, searchParams }: PageProps<"/dashboard/sites/[id]">) {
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

  const active = hasActivePlan(profile);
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
        <span className="rounded-full bg-white/5 px-3 py-1 text-sm text-slate-300">{site.status}</span>
      </div>

      <div className="mt-6">
        <Notice error={str(sp.error)} saved={str(sp.saved)} />
        {link && (
          <p className="mb-6 rounded-lg bg-white/5 p-3 text-sm text-slate-300">
            Email isn&apos;t set up yet, so send this link to your client yourself: <code className="break-all text-emerald">{link}</code>
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className={`${card} lg:col-span-2`}>
          <h2 className="text-xl font-semibold text-white">{profile.agent_name}</h2>
          <form action={`/api/sites/${site.id}/build`} method="post" className="mt-4 space-y-3">
            {site.html && (
              <textarea name="notes" rows={3} className={input}
                placeholder={`Tell ${profile.agent_name} what to change: new menu items, a holiday sale, a different color…`} />
            )}
            <button className={primaryBtn} disabled={!active}>
              {site.html ? "Update my site" : "Build my site"}
            </button>
            <p className="text-xs text-slate-500">
              {active ? "This takes a minute or two. Keep this tab open." : "Pick a plan to build and update sites."}
            </p>
          </form>

          <div className="mt-6 overflow-hidden rounded-xl border border-white/10 bg-white">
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
                <button className={primaryBtn}>Connect domain</button>
                <p className="text-xs text-slate-500">Advanced plan and up.</p>
              </form>
            )}
          </section>

          <section className={card}>
            <h2 className="font-semibold text-white">Hand over to a client</h2>
            <p className="mt-1 text-sm text-slate-400">Free on every plan. Your client accepts by email.</p>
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
                <button className={primaryBtn}>Send transfer</button>
              </form>
            )}
          </section>

          <section className={card}>
            <h2 className="font-semibold text-white">History</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {versions?.map((v, i) => (
                <li key={v.id} className="flex items-center justify-between gap-2 text-slate-300">
                  <span>
                    {new Date(v.created_at).toLocaleDateString()} · {v.reason}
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

          <form action={deleteSite}>
            <input type="hidden" name="site_id" value={site.id} />
            <button className="text-sm text-red-400 hover:underline">Delete this site</button>
          </form>
        </div>
      </div>
    </DashboardShell>
  );
}
