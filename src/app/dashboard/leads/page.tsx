import { Fragment } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card } from "@/components/DashboardShell";
import { SubmitButton } from "@/components/SubmitButton";
import { workableSites } from "@/lib/access";
import { readBrandKit } from "@/lib/brand";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { askForReview, setLeadStatus } from "./actions";

export const metadata = { title: "Leads · Webster" };
export const instant = false;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
const when = (d: string) => new Date(d).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
const KIND: Record<string, string> = { contact: "Message", booking: "Booking", order: "Order" };
const STATUS: Record<string, string> = { new: "New", replied: "Replied", done: "Done" };

export default async function LeadsPage({ searchParams }: PageProps<"/dashboard/leads">) {
  await connection();
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/leads");

  const sites = await workableSites(user.id);
  const siteFilter = str(sp.site);
  const statusFilter = str(sp.status);
  const ids = siteFilter && sites.some((s) => s.id === siteFilter) ? [siteFilter] : sites.map((s) => s.id);
  let query = createServiceClient().from("leads").select("*").in("site_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]).order("created_at", { ascending: false }).limit(200);
  if (statusFilter && STATUS[statusFilter]) query = query.eq("status", statusFilter);
  const { data: leads } = await query;
  const siteById = new Map(sites.map((s) => [s.id, s]));
  const newCount = (leads ?? []).filter((l) => l.status === "new").length;

  const filterLink = (next: { site?: string | null; status?: string | null }) => {
    const q = new URLSearchParams();
    const site = next.site === undefined ? siteFilter : next.site;
    const status = next.status === undefined ? statusFilter : next.status;
    if (site) q.set("site", site);
    if (status) q.set("status", status);
    return `/dashboard/leads${q.size ? `?${q}` : ""}`;
  };
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-sm ${active ? "border-emerald bg-emerald/15 text-emerald" : "border-white/10 text-slate-300 hover:border-white/30"}`;

  return (
    <DashboardShell>
      <h1 className="text-2xl sm:text-3xl font-bold text-white">Leads</h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        Every message, booking request and order from your websites&apos; forms lands here. Each person gets an instant thank-you email in your business&apos;s name, and you get an email too.
      </p>
      <div className="mt-6"><Notice saved={str(sp.saved)} /></div>

      <div className="flex flex-wrap gap-2">
        <Link href={filterLink({ status: null })} className={chip(!statusFilter)}>All</Link>
        {Object.entries(STATUS).map(([k, v]) => (
          <Link key={k} href={filterLink({ status: k })} className={chip(statusFilter === k)}>{v}{k === "new" && newCount > 0 && !statusFilter ? ` (${newCount})` : ""}</Link>
        ))}
        {sites.length > 1 && <span className="mx-2 border-l border-white/10" />}
        {sites.length > 1 && <Link href={filterLink({ site: null })} className={chip(!siteFilter)}>All sites</Link>}
        {sites.length > 1 && sites.map((s) => <Link key={s.id} href={filterLink({ site: s.id })} className={chip(siteFilter === s.id)}>{s.name}</Link>)}
      </div>

      <div className="mt-6 space-y-4">
        {(leads ?? []).map((l) => {
          const site = siteById.get(l.site_id);
          const reviewReady = !!readBrandKit(site?.brand_kit).google_review_url;
          const extra = Object.entries((l.fields ?? {}) as Record<string, string>);
          return (
            <article key={l.id} className={card} data-lead-row>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-semibold text-white">{l.name || l.email || l.phone || "Website visitor"}</p>
                  <p className="text-sm text-slate-400">
                    {KIND[l.kind]} on {site?.name ?? "your site"} · {when(l.created_at)}
                    {l.auto_replied_at && " · Instant reply sent"}
                    {l.review_requested_at && " · Review requested"}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${l.status === "new" ? "bg-emerald/15 text-emerald" : "bg-white/5 text-slate-400"}`}>{STATUS[l.status]}</span>
              </div>
              <dl className="mt-3 grid grid-cols-[5rem_1fr] gap-1 text-sm text-slate-300 sm:grid-cols-[110px_1fr]">
                {l.email && (<><dt className="text-slate-400">Email</dt><dd><a href={`mailto:${l.email}`} className="text-emerald hover:underline">{l.email}</a></dd></>)}
                {l.phone && (<><dt className="text-slate-400">Phone</dt><dd><a href={`tel:${l.phone}`} className="text-emerald hover:underline">{l.phone}</a></dd></>)}
                {l.message && (<><dt className="text-slate-400">Message</dt><dd className="whitespace-pre-wrap">{l.message}</dd></>)}
                {extra.map(([k, v]) => (<Fragment key={k}><dt className="text-slate-400 capitalize">{k.replace(/[_-]/g, " ")}</dt><dd>{v}</dd></Fragment>))}
              </dl>
              <div className="mt-4 flex flex-wrap gap-1.5 sm:gap-2">
                {(["new", "replied", "done"] as const).filter((s) => s !== l.status).map((s) => (
                  <form key={s} action={setLeadStatus}>
                    <input type="hidden" name="lead_id" value={l.id} />
                    <input type="hidden" name="status" value={s} />
                    <SubmitButton pendingText="Saving…" className="rounded-full border border-white/15 px-2 py-1 text-xs sm:text-sm text-white hover:bg-white/5 sm:px-3">Mark {STATUS[s].toLowerCase()}</SubmitButton>
                  </form>
                ))}
                {l.email && !l.review_requested_at && (
                  <form action={askForReview}>
                    <input type="hidden" name="lead_id" value={l.id} />
                    <SubmitButton pendingText="Sending…" className="rounded-full bg-emerald px-2 py-1 text-xs sm:text-sm font-semibold sm:px-3 text-obsidian hover:bg-emerald/90" title={reviewReady ? "Emails them your Google review link" : "Add your Google review link in the site's brand kit first"}>
                      Ask for a Google review
                    </SubmitButton>
                  </form>
                )}
              </div>
            </article>
          );
        })}
        {(leads ?? []).length === 0 && (
          <div className={`${card} text-center text-slate-400`}>
            No leads yet. When someone fills in a form on one of your sites, it shows up here right away.
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
