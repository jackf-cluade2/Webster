import { connection } from "next/server";
import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { SiteHeader } from "@/components/SiteHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { getPlan } from "@/lib/plans";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { claimPreview } from "../actions";

// Previews are private links: keep them out of search engines.
export const metadata = { title: "Your website preview", robots: { index: false, follow: false } };
export const instant = false;

/** The business's current page, shown as "Before": links and images load from their site, scripts never run. */
function beforeDoc(html: string, url: string) {
  const base = `<base href="${url.replace(/"/g, "%22")}" target="_blank">`;
  const noScripts = html.replace(/<script[\s\S]*?<\/script>/gi, "");
  return /<head[^>]*>/i.test(noScripts) ? noScripts.replace(/<head[^>]*>/i, (m) => `${m}${base}`) : base + noScripts;
}

export default async function PreviewResult({ params, searchParams }: PageProps<"/preview/[token]">) {
  await connection();
  const { token } = await params;
  const sp = await searchParams;
  const view = sp.view === "before" || sp.view === "side" ? sp.view : "after";
  const db = createServiceClient();
  const [{ data: p }, { data: auth }] = await Promise.all([
    db
      .from("previews")
      .select("id, token, source_url, business_name, html, source_html, status, created_by, claimed_site_id, open_count, first_opened_at, created_at")
      .eq("token", token)
      .maybeSingle(),
    (await createClient()).auth.getUser(),
  ]);
  const viewer = auth.user;
  const isCreator = !!p?.created_by && viewer?.id === p.created_by;

  // Agency branding: previews made on a white-label plan show the agency's name instead of Webster's.
  let brand: string | null = null;
  if (p?.created_by) {
    const { data: maker } = await db.from("profiles").select("company_name, plan").eq("id", p.created_by).single();
    if (maker?.company_name && getPlan(maker.plan ?? "")?.whiteLabel) brand = maker.company_name;
  }

  // Count opens by anyone except the person who made it, so an agency knows when the business owner looked.
  if (p?.html && !isCreator) {
    const now = new Date().toISOString();
    await db.from("previews").update({ open_count: (p.open_count ?? 0) + 1, last_opened_at: now, first_opened_at: p.first_opened_at ?? now }).eq("id", p.id);
  }

  const link = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/preview/${token}`;
  const maker = brand ?? "Webster AI";
  const tab = (v: string, label: string) => (
    <Link
      href={`/preview/${token}${v === "after" ? "" : `?view=${v}`}`}
      className={`rounded-full px-4 py-1.5 text-sm ${view === v ? "bg-emerald text-obsidian" : "text-slate-300 hover:text-white"}`}
      aria-current={view === v ? "page" : undefined}
    >
      {label}
    </Link>
  );
  const frame = (title: string, doc: string, scripts: boolean, h = "h-[75vh]") => (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-white">
      {/* No allow-same-origin: neither page can touch Webster's cookies. */}
      <iframe title={title} srcDoc={doc} sandbox={scripts ? "allow-scripts" : ""} className={`${h} w-full`} />
    </div>
  );
  const hasBefore = !!p?.source_html;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-10">
        {!p?.html ? (
          <div className="py-20 text-center">
            <h1 className="text-2xl font-bold text-white">This preview isn&apos;t available</h1>
            <p className="mt-2 text-slate-400">It may have expired. Previews are kept for 30 days.</p>
            <Link href="/preview" className="mt-6 inline-block rounded-full bg-emerald px-6 py-2.5 font-medium text-obsidian">Make a new preview</Link>
          </div>
        ) : (
          <>
            {sp.paid === "1" && (
              <p role="status" className="mb-6 rounded-lg border border-emerald/30 bg-emerald/10 p-3 text-sm text-emerald">
                You&apos;re all set. Click &quot;Claim this site&quot; to add it to your sites.
              </p>
            )}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-widest text-emerald">{brand ? `A website preview from ${brand}` : "Free AI preview"}</p>
                <h1 className="mt-1 text-3xl font-bold text-white">{p.business_name || "Your new website"}</h1>
                <p className="mt-1 text-sm text-slate-400">
                  Rebuilt by {maker} from <span className="text-slate-300">{p.source_url}</span>. Not published anywhere.
                </p>
                {isCreator && (
                  <p className="mt-2 text-sm text-slate-300" data-opens>
                    {p.open_count
                      ? `Opened ${p.open_count} ${p.open_count === 1 ? "time" : "times"} by others, first on ${new Date(p.first_opened_at!).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.`
                      : "Not opened by anyone else yet. Send them the link."}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <CopyButton text={link} label="Copy link to share" />
                {p.claimed_site_id ? (
                  <span className="rounded-full bg-white/5 px-5 py-2.5 text-sm text-slate-300">Already claimed</span>
                ) : (
                  <form action={claimPreview}>
                    <input type="hidden" name="token" value={token} />
                    <SubmitButton pendingText="Setting it up…" className="rounded-full bg-emerald px-6 py-2.5 font-semibold text-obsidian hover:bg-emerald-dark">
                      Claim this site
                    </SubmitButton>
                  </form>
                )}
              </div>
            </div>
            {typeof sp.error === "string" && <p role="alert" className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{sp.error}</p>}

            {hasBefore && (
              <nav aria-label="Compare" className="mt-6 inline-flex rounded-full border border-white/10 bg-charcoal/60 p-1">
                {tab("after", "New site")}
                {tab("before", "Current site")}
                {tab("side", "Side by side")}
              </nav>
            )}
            <div className="mt-4">
              {view === "side" && hasBefore ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-medium text-slate-400">Before: their current site</p>
                    {frame("Current website", beforeDoc(p.source_html!, p.source_url), false, "h-[70vh]")}
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium text-emerald">After: the new site</p>
                    {frame("New website preview", p.html, true, "h-[70vh]")}
                  </div>
                </div>
              ) : view === "before" && hasBefore ? (
                frame("Current website", beforeDoc(p.source_html!, p.source_url), false)
              ) : (
                frame("Website preview", p.html, true)
              )}
            </div>

            {!p.claimed_site_id && (
              <div className="mt-8 rounded-2xl border border-emerald/30 bg-emerald/5 p-6 text-center">
                <h2 className="text-xl font-semibold text-white">Like it? Make it yours.</h2>
                <p className="mx-auto mt-2 max-w-xl text-slate-300">
                  Claim this site, pick a plan, and it goes live on your own address. Your AI agent keeps it fresh every month, and you approve every change.
                </p>
                <form action={claimPreview} className="mt-4">
                  <input type="hidden" name="token" value={token} />
                  <SubmitButton pendingText="Setting it up…" className="rounded-full bg-emerald px-8 py-3 font-semibold text-obsidian hover:bg-emerald-dark">
                    Claim this site
                  </SubmitButton>
                </form>
              </div>
            )}
            <p className="mt-3 text-center text-xs text-slate-500">
              Written by AI from the public website. Check names, prices, hours and contact details before using it. Text in [brackets] is a placeholder.
            </p>
          </>
        )}
      </main>
    </>
  );
}
