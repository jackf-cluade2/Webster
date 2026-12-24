import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, ghostBtn, input, primaryBtn } from "@/components/DashboardShell";
import { SubmitButton } from "@/components/SubmitButton";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { createPreview } from "@/app/preview/actions";
import { leaveSite, logCheckin, stopPaying } from "../account/actions";

export const metadata = { title: "Clients · Webster" };
export const instant = false;
// The preview form on this page builds a site, which can take a couple of minutes.
export const maxDuration = 800;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-US", { dateStyle: "medium" }) : "Never");
const DAY = 24 * 60 * 60 * 1000;
/** A client is due a check-in when it's been more than a month (or never). */
function due(d: string | null) {
  return !d || Date.now() - new Date(d).getTime() > 30 * DAY;
}

export default async function ClientsPage({ searchParams }: PageProps<"/dashboard/clients">) {
  await connection();
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/clients");

  const db = createServiceClient();
  const [{ data: helping }, { data: paying }, { data: previews }] = await Promise.all([
    db
      .from("site_collaborators")
      .select("site_id, last_checkin_at, checkin_note, sites(id, name, owner_id, billed_to, pending_html, status)")
      .eq("user_id", user.id),
    db.from("sites").select("id, name, owner_id").eq("billed_to", user.id),
    db.from("previews").select("token, business_name, source_url, status, created_at, claimed_site_id, open_count, last_opened_at").eq("created_by", user.id).order("created_at", { ascending: false }).limit(15),
  ]);

  type SiteLite = { id: string; name: string; owner_id: string; billed_to: string | null; pending_html: string | null; status: string };
  const clients = (helping ?? [])
    .map((h) => ({ ...h, site: h.sites as unknown as SiteLite | null }))
    .filter((h) => h.site);
  const ownerIds = [...new Set([...clients.map((c) => c.site!.owner_id), ...(paying ?? []).map((p) => p.owner_id)])];
  const { data: owners } = ownerIds.length ? await db.from("profiles").select("id, email").in("id", ownerIds) : { data: [] };
  const ownerEmail = (id: string) => owners?.find((o) => o.id === id)?.email ?? "";
  clients.sort((a, b) => Number(due(b.last_checkin_at)) - Number(due(a.last_checkin_at)));
  const paidOnly = (paying ?? []).filter((p) => !clients.some((c) => c.site!.id === p.id));

  return (
    <DashboardShell>
      <h1 className="text-2xl sm:text-3xl font-bold text-white">Clients</h1>
      <p className="mt-1 max-w-2xl text-slate-400">
        Win new clients with free previews, then keep them happy: check in every month, show them what&apos;s new, and ask what they want next.
      </p>
      <div className="mt-6">
        <Notice error={str(sp.error)} saved={str(sp.saved)} />
      </div>

      <section id="preview" className={`${card} scroll-mt-24`}>
        <h2 className="text-xl font-semibold text-white">Free AI preview from any website</h2>
        <p className="mt-1 text-sm text-slate-400">
          Paste a business&apos;s current web address. Webster builds a modern version in about two minutes, with a private link you can send before or during your call.
        </p>
        <form action={createPreview} className="mt-4 flex flex-wrap gap-2 sm:flex-nowrap sm:gap-3">
          <input type="hidden" name="from" value="clients" />
          <input name="url" required placeholder="theirbusiness.com" className={`${input} mt-0 min-w-36 flex-1`} aria-label="Website address" />
          <SubmitButton pendingText="Building preview… (about 2 minutes)" className={primaryBtn}>Build preview</SubmitButton>
        </form>
        {previews?.length ? (
          <ul className="mt-5 divide-y divide-white/5 text-sm">
            {previews.map((p) => (
              <li key={p.token} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="font-medium text-white">{p.business_name || p.source_url}</span>
                  <span className="block truncate text-xs text-slate-400">{p.source_url} · {fmt(p.created_at)}</span>
                  <span className={`block text-xs ${p.open_count ? "text-emerald" : "text-slate-400"}`}>
                    {p.open_count ? `Opened ${p.open_count}× · last ${fmt(p.last_opened_at)}` : "Not opened yet"}
                  </span>
                </span>
                {p.claimed_site_id ? (
                  <span className="text-xs text-emerald">Turned into a site</span>
                ) : p.status === "ready" ? (
                  <Link href={`/preview/${p.token}`} className="text-emerald hover:underline">Open and share</Link>
                ) : (
                  <span className="text-xs text-slate-400">{p.status === "error" ? "Didn't finish" : "Building"}</span>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className={`${card} mt-6`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-white">Monthly check-ins</h2>
            <p className="mt-1 text-sm text-slate-400">
              Client sites you kept access to after handing them over. We email you when a check-in is due and when a client&apos;s monthly refresh is ready.
            </p>
          </div>
          <Link href="/dashboard/agents?skill=scripts" className={ghostBtn}>Write a check-in call script</Link>
        </div>
        {clients.length ? (
          <ul className="mt-5 space-y-3">
            {clients.map((c) => (
              <li key={c.site_id} className="rounded-xl border border-white/10 bg-obsidian/40 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link href={`/dashboard/sites/${c.site!.id}`} className="font-semibold text-white hover:underline">{c.site!.name}</Link>
                    <p className="text-xs text-slate-400">
                      Owner {ownerEmail(c.site!.owner_id)} · {c.site!.billed_to === user.id ? "you pay for it" : "they pay for it"}
                    </p>
                  </div>
                  <div className="flex flex-col items-end text-right gap-2 text-xs sm:flex-row">
                    {due(c.last_checkin_at) ? (
                      <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-300">Check-in due</span>
                    ) : (
                      <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-emerald">Checked in {fmt(c.last_checkin_at)}</span>
                    )}
                    {c.site!.pending_html && <span className="rounded-full bg-white/10 px-2 py-0.5 text-slate-200">Refresh ready to show them</span>}
                  </div>
                </div>
                {c.checkin_note && <p className="mt-2 text-sm text-slate-400">Last note: {c.checkin_note}</p>}
                <form action={logCheckin} className="mt-3 flex gap-2">
                  <input type="hidden" name="site_id" value={c.site_id} />
                  <input name="note" className={`${input} mt-0 min-w-0 flex-1`} placeholder="What did they say? e.g. wants a holiday banner, happy with the refresh" />
                  <SubmitButton pendingText="Saving…" className={primaryBtn}>Log check-in</SubmitButton>
                </form>
                <div className="mt-3 flex flex-wrap gap-4 text-xs">
                  <Link href={`/dashboard/agents?skill=scripts&site=${c.site_id}`} className="text-emerald hover:underline">Call script for this client</Link>
                  <Link href={`/dashboard/agents?skill=growth&site=${c.site_id}`} className="text-emerald hover:underline">Monthly growth pack</Link>
                  {c.site!.billed_to === user.id && (
                    <form action={stopPaying}>
                      <input type="hidden" name="site_id" value={c.site_id} />
                      <button className="text-slate-400 hover:text-white">Stop paying for this site</button>
                    </form>
                  )}
                  <form action={leaveSite}>
                    <input type="hidden" name="site_id" value={c.site_id} />
                    <button className="text-slate-400 hover:text-red-300">Remove my access</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-slate-400">
            No client sites yet. When you hand a site over, leave &ldquo;Keep access&rdquo; ticked and it shows up here.
          </p>
        )}
      </section>

      {paidOnly.length > 0 && (
        <section className={`${card} mt-6`}>
          <h2 className="text-xl font-semibold text-white">Sites you pay for</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {paidOnly.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 text-slate-300">
                <span>{s.name} · owner {ownerEmail(s.owner_id)}</span>
                <form action={stopPaying}>
                  <input type="hidden" name="site_id" value={s.id} />
                  <button className="text-xs text-slate-400 hover:text-white">Stop paying</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </DashboardShell>
  );
}
