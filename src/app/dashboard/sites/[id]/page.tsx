import { connection } from "next/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DashboardShell, Notice, card, ghostBtn, input, primaryBtn } from "@/components/DashboardShell";
import { canBuild } from "@/lib/access";
import { hasActivePlan } from "@/lib/billing";
import { publicSiteUrl } from "@/lib/domains";
import { UNDO_NOTE, statusOf } from "@/lib/site-status";
import { changesFromHtml } from "@/lib/agent";
import { BRAND_FIELDS, readBrandKit } from "@/lib/brand";
import { change, count, monthName, monthOf, pageLabel, siteStats } from "@/lib/reports";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { removeAccess } from "../../account/actions";
import { HandoverOptions } from "@/components/HandoverOptions";
import { PhotoUploader } from "@/components/PhotoUploader";
import { PAGE_OPTIONS, homeHtml, pageAt, pagePaths } from "@/lib/pages";
import { loadMedia } from "@/lib/media";
import { nextRedesignAt, planHasRedesign } from "@/lib/redesign";
import { planHasStore } from "@/lib/store";
import { SubmitButton } from "@/components/SubmitButton";
import { Tabs } from "@/components/Tabs";
import { AgentWorking, RefreshWhileBuilding } from "@/components/AgentWorking";
import { CopyButton } from "@/components/CopyButton";
import { AgentEditor } from "@/components/AgentEditor";
import { withPinScript } from "@/lib/pins";
import { editablePage, pageHash } from "@/lib/page-edit";
import { siteCheckup } from "@/lib/site-checkup";
import { pageSeo, readSeo } from "@/lib/seo";
import { SeoForm } from "@/components/SeoForm";
import {
  cancelTransfer,
  deleteSite,
  discardRefresh,
  publishRefresh,
  removeCustomDomain,
  restoreVersion,
  approveNextRefresh,
  deleteMedia,
  saveBrandKit,
  saveDetails,
  saveMediaLabel,
  savePages,
  savePageEdits,
  saveSeo,
  setOffline,
  setCustomDomain,
  startTransfer,
  undoLastChange,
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
    supabase.from("site_versions").select("id, reason, note, created_at").eq("site_id", id).order("created_at", { ascending: false }).limit(10),
    supabase.from("site_transfers").select("to_email, created_at").eq("site_id", id).eq("status", "pending").maybeSingle(),
  ]);
  if (!site || !profile) notFound();

  const isOwner = site.owner_id === user.id;
  const db = createServiceClient();
  const [{ data: helpers }, { data: people }] = await Promise.all([
    db.from("site_collaborators").select("user_id, last_checkin_at, profiles!site_collaborators_user_id_fkey(email)").eq("site_id", id),
    db.from("profiles").select("id, email").in("id", [site.owner_id, site.billed_to].filter(Boolean)),
  ]);
  const wanted = str(sp.report);
  const [{ data: reports }, statsNow, { count: newLeads }] = await Promise.all([
    db.from("site_reports").select("*").eq("site_id", id).order("month", { ascending: false }).limit(12),
    siteStats([id], monthOf()),
    db.from("leads").select("id", { count: "exact", head: true }).eq("site_id", id).eq("status", "new"),
  ]);
  const report = reports?.find((r) => r.month === wanted) ?? reports?.[0] ?? null;
  const live = statsNow.get(id)!;
  const kit = readBrandKit(site.brand_kit);
  const pendingChanges = site.pending_html ? changesFromHtml(site.pending_html) : [];
  const emailOf = (uid: string | null) => people?.find((p) => p.id === uid)?.email ?? "someone";
  const active = await canBuild(site, profile);
  const canPay = hasActivePlan(profile);
  const url = publicSiteUrl(site.slug, site.custom_domain);
  const link = str(sp.link);
  const [media, hasRedesign, hasStore] = await Promise.all([loadMedia(id), planHasRedesign(site), planHasStore(site)]);
  const photos = media.filter((m) => m.kind === "photo");
  const logo = media.find((m) => m.kind === "logo" && m.url === kit.logo_url) ?? null;
  const redesignAt = nextRedesignAt(site);
  const redesignReady = hasRedesign && redesignAt <= new Date();
  const isRedesign = site.pending_kind === "redesign";
  // Which page of the site the previews show.
  const paths = pagePaths(site.pending_kind === "edit" && site.pending_html ? site.pending_html : site.html);
  // A change the owner asked to see first. The editor works on it until it's published or thrown away.
  const draft: string | null = site.pending_kind === "edit" ? site.pending_html : null;
  const waiting: string | null = draft ? null : site.pending_html; // a refresh or redesign to review
  const working: string | null = draft ?? site.html;
  const seo = readSeo(site.seo);
  const checkup = siteCheckup(working, seo);
  const pendingPaths = pagePaths(site.pending_html);
  const view = str(sp.page) ?? "/";
  const pageName = (p: string) => (p === "/" ? "Home" : PAGE_OPTIONS.find((o) => o.path === p)?.label ?? p.slice(1));
  const tabs = (list: string[], hash: string) =>
    list.length > 1 && (
      <nav aria-label="Pages" className="mb-3 flex flex-wrap gap-1.5">
        {list.map((p) => (
          <Link
            key={p}
            href={`/dashboard/sites/${site.id}?page=${encodeURIComponent(p)}${hash}`}
            scroll={false}
            aria-current={p === view ? "page" : undefined}
            className={`rounded-full px-3 py-1 text-xs ${p === view ? "bg-emerald text-obsidian" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}
          >
            {pageName(p)}
          </Link>
        ))}
      </nav>
    );
  const shown = (bundle: string | null) => (view === "/" ? homeHtml(bundle) : (pageAt(bundle, view) ?? homeHtml(bundle)));

  const pageHtml = shown(working);
  const editable = editablePage(pageHtml);

  const undone = versions?.[0]?.note === UNDO_NOTE;
  // After an update, say what the agent did, in its own words.
  const justChanged = str(sp.saved) === "draft" ? pendingChanges : str(sp.saved) === "updated" ? (versions?.[0]?.note ?? "").split(" | ").filter((n: string) => n && !/^(You asked|Pinned): /.test(n)) : [];

  const editTab = site.html ? (
    <>
      {checkup.length > 0 && (
        <details className="group mb-6 rounded-xl border border-amber-400/25 bg-amber-400/5" data-checkup>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-white [&::-webkit-details-marker]:hidden">
            <span>Checkup: {count(checkup.length, "thing", "things")} to improve on your site</span>
            <span aria-hidden="true" className="text-slate-400 transition group-open:rotate-180">⌄</span>
          </summary>
          <ul className="divide-y divide-white/5 border-t border-white/5 px-4">
            {checkup.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm text-slate-300">
                <span className="min-w-0 flex-1 basis-60">{c.text}</span>
                <a href={c.href ?? `/dashboard/sites/${site.id}?ask=${encodeURIComponent(c.ask!)}#agent-form`} className="text-emerald hover:underline">
                  {c.href ? (c.id === "blanks" ? "Fill in" : "Open") : `Ask ${profile.agent_name}`}
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
      {waiting && (
        <div id="refresh" className="mb-8 scroll-mt-24 rounded-xl border border-emerald/40 bg-emerald/5 p-4">
          <h2 className="font-semibold text-white">{isRedesign ? "Your new quarterly design is ready" : "This month's refresh is ready"}</h2>
          <p className="mt-1 text-sm text-slate-300">
            {isRedesign
              ? `${profile.agent_name} gave your site a brand-new look, keeping your business details. Nothing changes on your live site until you publish it.`
              : `${profile.agent_name} prepared a fresh version. Nothing changes on your live site until you publish it.`}
          </p>
          {pendingChanges.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-sm text-slate-300">
              {pendingChanges.map((c) => <li key={c}>{c}</li>)}
            </ul>
          )}
          <div className="mt-3">{tabs(pendingPaths, "#refresh")}</div>
          <div className="overflow-hidden rounded-lg border border-white/10 bg-white">
            <iframe title={isRedesign ? "New design preview" : "Refresh preview"} srcDoc={shown(waiting)} sandbox="allow-scripts" className="h-[520px] w-full" />
          </div>
          <div className="mt-3 flex flex-wrap gap-3">
            <form action={publishRefresh}>
              <input type="hidden" name="site_id" value={site.id} />
              <SubmitButton pendingText="Publishing…" className={primaryBtn}>{isRedesign ? "Publish new design" : "Publish refresh"}</SubmitButton>
            </form>
            <form action={discardRefresh}>
              <input type="hidden" name="site_id" value={site.id} />
              <SubmitButton pendingText="Discarding…" className={ghostBtn}>Keep my current site</SubmitButton>
            </form>
          </div>
        </div>
      )}
      <AgentEditor
        key={`${pageHash(pageHtml)} ${str(sp.ask) ?? ""}`}
        isDraft={!!draft}
        canReview={!waiting}
        items={editable.items}
        version={pageHash(pageHtml)}
        pages={paths.map((p) => ({ path: p, label: pageName(p) }))}
        photos={photos.map((m) => ({ url: m.url, label: m.label }))}
        saveEdits={savePageEdits}
        review={
          draft && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-amber-400/5 p-3" data-draft>
              <p className="text-sm text-slate-200"><strong className="text-white">Draft.</strong> Visitors still see your current site.</p>
              <div className="flex flex-wrap gap-2">
                <form action={discardRefresh}>
                  <input type="hidden" name="site_id" value={site.id} />
                  <SubmitButton pendingText="One moment…" className={`${ghostBtn} text-sm`}>Throw away</SubmitButton>
                </form>
                <form action={publishRefresh}>
                  <input type="hidden" name="site_id" value={site.id} />
                  <SubmitButton pendingText="Publishing…" className={`${primaryBtn} text-sm`}>Publish</SubmitButton>
                </form>
              </div>
            </div>
          )
        }
        siteId={site.id}
        agentName={profile.agent_name}
        active={active}
        page={view}
        pageLabel={pageName(view)}
        previewHtml={withPinScript(editable.html)}
        defaultNotes={str(sp.ask)?.slice(0, 2000) ?? ""}
        tabs={tabs(paths, "#preview")}
        toolbar={
          !draft && (versions?.length ?? 0) > 1 && (
            <form action={undoLastChange}>
              <input type="hidden" name="site_id" value={site.id} />
              <SubmitButton pendingText="One moment…" className={`${ghostBtn} text-sm`} title={undone ? "Bring back the change you just undid" : "Go back to how the site was before the last change"}>
                {undone ? "Redo" : "Undo"}
              </SubmitButton>
            </form>
          )
        }
        inputClass={input}
        primaryClass={primaryBtn}
        ghostClass={ghostBtn}
      />
      {site.html && hasRedesign && !site.pending_html && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-obsidian/40 p-4">
          <div>
            <p className="font-medium text-white">Quarterly redesign</p>
            <p className="text-sm text-slate-400">
              {redesignReady
                ? "A brand-new design is ready to make whenever you are. You'll review it before anything goes live."
                : `Your next new design is ready on ${redesignAt.toLocaleDateString("en-US", { dateStyle: "long" })}. We'll make it and email you.`}
            </p>
          </div>
          {redesignReady && (
            <form action={`/api/sites/${site.id}/build`} method="post">
              <input type="hidden" name="mode" value="redesign" />
              <SubmitButton className={ghostBtn} disabled={!active} pendingText="Designing… (about 2–3 minutes)">Get my new design</SubmitButton>
            </form>
          )}
        </div>
      )}
    </>
  ) : (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className={`${card} flex flex-col items-start`}>
        <h2 className="text-xl font-semibold text-white">Ready to build</h2>
        <p className="mt-2 text-slate-300">
          {profile.agent_name} designs the pages and writes the wording from what you told us. You can change anything afterwards.
        </p>
        <form action={`/api/sites/${site.id}/build`} method="post" className="mt-6">
          <SubmitButton className={`${primaryBtn} px-7 py-3 text-lg`} disabled={!active} pendingText="Building…">
            Build my site
          </SubmitButton>
          <AgentWorking agentName={profile.agent_name} doing="building your site" usually="a few minutes" />
        </form>
        <p className="mt-3 text-sm text-slate-400">{active ? "Takes a few minutes. Keep the tab open while it works." : "Pick a plan to build and update sites."}</p>
      </section>
      <section className={card}>
        <h2 className="text-xl font-semibold text-white">Make the first version better</h2>
        <p className="mt-2 text-slate-300">Optional, but it helps. You can also do these later.</p>
        <ul className="mt-4 space-y-3">
          {[
            ["#photos", "Add your logo and photos", photos.length || logo ? "Added" : null],
            ["#pages", "Choose your pages", (site.pages ?? []).length ? `${site.pages.length} chosen` : null],
            ["#details", "Check your business details", null],
          ].map(([href, label, done]) => (
            <li key={href}>
              <a href={href!} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-4 py-3 text-white transition hover:border-emerald/50">
                {label}
                <span className={done ? "text-sm text-emerald" : "text-slate-400"}>{done ?? "→"}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );

  const contentTab = (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <section id="photos" className={`${card} scroll-mt-24`}>
        <h2 className="font-semibold text-white">Photos and logo</h2>
        <p className="mt-1 text-sm text-slate-400">Add your own pictures. Say what each one shows and {profile.agent_name} puts it in the right place.</p>
        <div className="mt-3">
          <p className="mb-2 text-sm font-medium text-white">Logo</p>
          {logo || kit.logo_url ? (
            <div className="mb-2 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- owner's uploaded logo */}
              <img src={kit.logo_url} alt="Your logo" className="h-12 max-w-[8rem] rounded bg-white/90 object-contain p-1" />
              {logo && (
                <form action={deleteMedia}>
                  <input type="hidden" name="site_id" value={site.id} />
                  <input type="hidden" name="media_id" value={logo.id} />
                  <button className="text-xs text-slate-400 hover:text-red-300">Remove</button>
                </form>
              )}
            </div>
          ) : null}
          <PhotoUploader siteId={site.id} kind="logo" label={kit.logo_url ? "Replace logo" : "Upload your logo"} />
        </div>
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium text-white">Photos <span className="font-normal text-slate-400">({photos.length})</span></p>
          <PhotoUploader siteId={site.id} label="Add photos" />
          {photos.some((m) => m.label.startsWith("AI picture:")) && (
            <p className="mt-2 text-xs text-slate-400" data-ai-pictures>
              Pictures labelled &quot;AI picture&quot; were made by AI to set the look. They don&apos;t show your business. Add your own photos and ask {profile.agent_name} to swap them in.
            </p>
          )}
          {photos.length > 0 && (
            <ul className="mt-3 space-y-3">
              {photos.map((m) => (
                <li key={m.id} className="flex gap-3" data-photo-row>
                  {/* eslint-disable-next-line @next/next/no-img-element -- owner's uploaded photo */}
                  <img src={m.url} alt={m.label || "Uploaded photo"} className="h-16 w-16 shrink-0 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <form action={saveMediaLabel} className="flex gap-2">
                      <input type="hidden" name="site_id" value={site.id} />
                      <input type="hidden" name="media_id" value={m.id} />
                      <input name="label" defaultValue={m.label} placeholder="What's in it? e.g. our shop front" aria-label="What the photo shows" className={`${input} !mt-0 text-sm`} />
                      <button className="shrink-0 text-xs text-emerald hover:underline">Save</button>
                    </form>
                    <form action={deleteMedia} className="mt-1">
                      <input type="hidden" name="site_id" value={site.id} />
                      <input type="hidden" name="media_id" value={m.id} />
                      <button className="text-xs text-slate-400 hover:text-red-300">Remove</button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <section id="pages" className={`${card} scroll-mt-24`}>
        <h2 className="font-semibold text-white">Pages</h2>
        <p className="mt-1 text-sm text-slate-400">Your home page is always there. Pick any others you want, then update the site.</p>
        <form action={savePages} className="mt-3 space-y-2">
          <input type="hidden" name="site_id" value={site.id} />
          {PAGE_OPTIONS.filter((p) => p.id !== "shop" && p.id !== "book").map((p) => (
            <label key={p.id} className="flex items-start gap-2 text-sm text-slate-300">
              <input type="checkbox" name="pages" value={p.id} defaultChecked={(site.pages ?? []).includes(p.id)} className="mt-1 accent-emerald" />
              <span><span className="text-white">{p.label}</span> <span className="text-slate-400">· {p.hint}</span></span>
            </label>
          ))}
          <SubmitButton pendingText="Saving…" className={primaryBtn}>Save pages</SubmitButton>
        </form>
        <div className="mt-4 space-y-1 border-t border-white/10 pt-3 text-sm">
          <Link href={`/dashboard/store?site=${site.id}`} className="flex justify-between text-slate-300 hover:text-white">
            <span>Shop page</span>
            <span className={site.store_enabled ? "text-emerald" : "text-slate-400"}>{site.store_enabled ? "On" : hasStore ? "Off · set up" : "Professional and up"}</span>
          </Link>
          <Link href={`/dashboard/bookings?site=${site.id}`} className="flex justify-between text-slate-300 hover:text-white">
            <span>Book page</span>
            <span className={site.bookings_enabled ? "text-emerald" : "text-slate-400"}>{site.bookings_enabled ? "On" : hasStore ? "Off · set up" : "Professional and up"}</span>
          </Link>
        </div>
      </section>
    </div>
  );

  const brandTab = (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <section id="details" className={`${card} scroll-mt-24`}>
        <h2 className="font-semibold text-white">Business details</h2>
        <p className="mt-1 text-sm text-slate-400">What {profile.agent_name} knows about this business. Changes show on the site the next time you update it.</p>
        <form action={saveDetails} className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
          <input type="hidden" name="site_id" value={site.id} />
          <label className="block text-sm text-slate-300">
            Business name
            <input name="name" required maxLength={80} defaultValue={site.name} className={input} />
          </label>
          <label className="block text-sm text-slate-300">
            Industry
            <input name="industry" maxLength={80} defaultValue={site.industry ?? ""} className={input} />
          </label>
          <label className="block text-sm text-slate-300 col-span-2">
            What you do
            <textarea name="description" rows={5} maxLength={2000} defaultValue={site.description ?? ""} className={input} placeholder="What you sell, where you are, opening hours, phone and email" />
          </label>
          <label className="block text-sm text-slate-300">
            Main goal
            <input name="goals" maxLength={1000} defaultValue={site.goals ?? ""} className={input} placeholder="Get more bookings" />
          </label>
          <label className="block text-sm text-slate-300">
            Look and feel
            <input name="style" maxLength={500} defaultValue={site.style ?? ""} className={input} placeholder="Warm, modern" />
          </label>
          <div className="col-span-2"><SubmitButton pendingText="Saving…" className={primaryBtn}>Save details</SubmitButton></div>
        </form>
      </section>
      <section id="brand-kit" className={`${card} scroll-mt-24`}>
        <h2 className="font-semibold text-white">Brand kit</h2>
        <p className="mt-1 text-sm text-slate-400">{profile.agent_name} follows this on every build, refresh and request for this site.</p>
        <form action={saveBrandKit} className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
          <input type="hidden" name="site_id" value={site.id} />
          {BRAND_FIELDS.map((f) => (
            <label key={f.key} className={`block text-sm text-slate-300 ${f.long ? "col-span-2" : ""}`}>
              {f.label}
              {f.long ? (
                <textarea name={f.key} rows={2} defaultValue={kit[f.key] ?? ""} placeholder={f.hint} className={`${input} mt-1`} />
              ) : (
                <input name={f.key} defaultValue={kit[f.key] ?? ""} placeholder={f.hint} className={`${input} mt-1`} />
              )}
            </label>
          ))}
          <div className="col-span-2"><SubmitButton pendingText="Saving…" className={primaryBtn}>Save brand kit</SubmitButton></div>
        </form>
      </section>
    </div>
  );

  const settingsTab = (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      {site.html && (
        <section id="google" className={`${card} min-w-0 scroll-mt-24 lg:col-span-2`}>
          <h2 className="font-semibold text-white">Google and sharing</h2>
          <p className="mt-1 text-sm text-slate-400">What people see before they open your site. Leave a box empty to use what {profile.agent_name} wrote.</p>
          <SeoForm
            siteId={site.id}
            action={saveSeo}
            address={url.replace(/^https?:\/\//, "")}
            saved={seo}
            fallback={{ ...pageSeo(homeHtml(site.html)), title: pageSeo(homeHtml(site.html)).title || site.name }}
            photos={photos.map((m) => ({ url: m.url, label: m.label }))}
            inputClass={input}
            primaryClass={primaryBtn}
          />
        </section>
      )}
      {isOwner && (
        <section id="domain" className={`${card} scroll-mt-24`}>
          <h2 className="font-semibold text-white">Custom domain</h2>
          {site.custom_domain ? (
            <>
              <p className="mt-2 text-sm text-slate-300">{site.custom_domain}</p>
              <p className="mt-2 text-xs text-slate-400">
                At your domain provider, add two records: an A record for @ pointing to 76.76.21.21, and a CNAME for www pointing to cname.vercel-dns.com.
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
              <p className="text-xs text-slate-400">Advanced plan and up.</p>
            </form>
          )}
        </section>
      )}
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
          <p className="mt-2 text-sm text-slate-400">Only you can work on this site.</p>
        )}
      </section>
      {isOwner && (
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
      )}
      {isOwner && site.html && (
        <section id="offline" className={`${card} scroll-mt-24`}>
          <h2 className="font-semibold text-white">{site.offline ? "Your site is offline" : "Take the site offline"}</h2>
          <p className="mt-1 text-sm text-slate-400">
            {site.offline ? "Visitors see a short note that it isn't available. Everything is kept." : "Closed for a while? Visitors won't see the site until you put it back. Nothing is deleted."}
          </p>
          <form action={setOffline} className="mt-3">
            <input type="hidden" name="site_id" value={site.id} />
            <input type="hidden" name="offline" value={site.offline ? "0" : "1"} />
            <SubmitButton pendingText="One moment…" className={site.offline ? primaryBtn : ghostBtn}>{site.offline ? "Put it back online" : "Take offline"}</SubmitButton>
          </form>
        </section>
      )}
      {isOwner && <details className="text-sm lg:col-span-2">
        <summary className="cursor-pointer text-red-400 hover:underline">Delete this site</summary>
        <form action={deleteSite} className="mt-3 rounded-lg border border-red-500/20 bg-red-500/5 p-4">
          <input type="hidden" name="site_id" value={site.id} />
          <p className="text-slate-300">This removes the site, its history and its domain. It can&apos;t be undone.</p>
          <button className="mt-3 rounded-full bg-red-500/80 px-4 py-1.5 text-white hover:bg-red-500">Yes, delete it</button>
        </form>
      </details>}
    </div>
  );

  const resultsTab = site.html ? (
    <div id="results" className="scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold text-white">Results</h2>
        <Link href={`/dashboard/leads?site=${site.id}`} className="text-sm text-emerald hover:underline">
          Leads inbox{newLeads ? ` (${newLeads} new)` : ""}
        </Link>
      </div>
      <p className="mt-1 text-sm text-slate-400">So far in {monthName(monthOf())}</p>
      <div className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
        {[
          ["Visits", live.visits],
          ["Leads", live.leads],
          ["Bookings", live.bookings],
          ["Sales", live.orders],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-white/10 bg-obsidian/50 p-3 text-center">
            <p className="text-2xl font-bold text-white">{value}</p>
            <p className="text-xs text-slate-400">{label}</p>
          </div>
        ))}
      </div>
      {report ? (
        <div className="mt-5 rounded-xl border border-white/10 bg-obsidian/40 p-4" data-report>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-white">Monthly report: {monthName(report.month)}</h3>
            {reports && reports.length > 1 && (
              <div className="flex flex-wrap gap-1 text-xs">
                {reports.slice(0, 6).map((r) => (
                  <Link key={r.month} href={`/dashboard/sites/${site.id}?report=${r.month}#results`} className={`rounded-full px-2 py-0.5 ${r.month === report.month ? "bg-emerald/15 text-emerald" : "text-slate-400 hover:text-white"}`}>
                    {monthName(r.month).split(" ")[0].slice(0, 3)}
                  </Link>
                ))}
              </div>
            )}
          </div>
          <p className="mt-2 text-sm text-slate-300">
            {count(report.visits, "visit", "visits")}
            {change(report.visits, report.visits_before) !== null && (
              <span className={change(report.visits, report.visits_before)! >= 0 ? "text-emerald" : "text-red-300"}>
                {" "}({change(report.visits, report.visits_before)! >= 0 ? "up" : "down"} {Math.abs(change(report.visits, report.visits_before)!)}%)
              </span>
            )}
            , {count(report.leads, "lead", "leads")}, {count(report.bookings + report.orders, "booking or sale", "bookings and sales")}. Most viewed: {pageLabel(report.top_page)}.
          </p>
          <p className="mt-3 text-sm font-medium text-white">What changed</p>
          {report.changes.length ? (
            <ul className="mt-1 list-inside list-disc text-sm text-slate-300">{report.changes.map((c: string) => <li key={c}>{c}</li>)}</ul>
          ) : (
            <p className="text-sm text-slate-400">No changes published that month.</p>
          )}
          <p className="mt-3 text-sm font-medium text-white">One thing to do next</p>
          <p className="text-sm text-slate-300">{report.suggestion}</p>
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-400">Your first monthly report arrives by email at the start of next month.</p>
      )}

      <form id="next-refresh" action={approveNextRefresh} className="mt-5 scroll-mt-24 rounded-xl border border-emerald/30 bg-emerald/5 p-4">
        <input type="hidden" name="site_id" value={site.id} />
        <h3 className="font-semibold text-white">Next month&apos;s refresh</h3>
        {site.refresh_approved_at ? (
          <p className="mt-1 text-sm text-emerald">Approved on {new Date(site.refresh_approved_at).toLocaleDateString("en-US", { dateStyle: "medium" })}. You can still change your wishes.</p>
        ) : (
          <p className="mt-1 text-sm text-slate-300">Tell {profile.agent_name} anything you want in it, then approve. You&apos;ll still see it before it goes live.</p>
        )}
        <textarea name="wishes" rows={2} defaultValue={site.refresh_notes} className={`${input} mt-3`} placeholder="For example: feature the spring menu, add a gift card section" />
        <SubmitButton pendingText="Saving…" className={`${primaryBtn} mt-3`}>Approve next refresh</SubmitButton>
      </form>
    </div>
  ) : (
    <p className="text-slate-400">Visits, leads and sales show up here once your site is built.</p>
  );

  return (
    <DashboardShell wide>
      <Link href="/dashboard" className="text-sm text-slate-400 hover:text-white">← All sites</Link>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xl sm:text-3xl font-bold text-white">
            {site.name}
            <span className={`rounded-full px-2 py-0.5 text-sm font-normal max-sm:text-xs sm:px-3 sm:py-1 ${statusOf(site.status, site.offline).className}`}>{statusOf(site.status, site.offline).label}</span>
          </h1>
          {site.html && <p className="mt-1 truncate text-sm text-slate-400">{url.replace(/^https?:\/\//, "")}</p>}
        </div>
        {site.html && (
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <CopyButton text={url} label="Copy link" />
            {site.offline ? (
              <a href="#offline" className={`${ghostBtn} text-sm max-sm:px-3 max-sm:py-1.5 max-sm:text-xs`}>Put back online</a>
            ) : (
              <a href={url} target="_blank" rel="noreferrer" className={`${ghostBtn} text-sm max-sm:px-3 max-sm:py-1.5 max-sm:text-xs`}>View live site ↗</a>
            )}
          </div>
        )}
      </div>

      <div className="mt-6">
        {justChanged.length > 0 && !sp.error ? (
          <div role="status" className="mb-6 rounded-xl bg-emerald/10 p-4 text-sm text-emerald" data-just-changed>
            <p className="font-medium">{str(sp.saved) === "draft" ? "Your new version is ready below. Visitors still see the old one until you publish it." : site.offline ? "Your site is updated. It's still offline." : "Your site is updated and live."}</p>
            <ul className="mt-1 list-inside list-disc text-slate-200">{justChanged.map((c: string) => <li key={c}>{c}</li>)}</ul>
          </div>
        ) : (
          <Notice error={str(sp.error)} saved={str(sp.saved)} />
        )}
        {site.status === "building" && (
          <p role="status" className="mb-6 rounded-lg bg-amber-400/10 p-3 text-sm text-amber-200">
            <RefreshWhileBuilding />
            {profile.agent_name} is working on this site. This page updates by itself when it&apos;s done. If nothing changes after 15 minutes, send your request again.
          </p>
        )}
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

      <Tabs
        label="Site sections"
        tabs={[
          { id: "edit", label: site.html ? "Edit site" : "Build", badge: draft ? "Draft" : waiting ? "Review" : null, anchors: ["refresh", "preview", "agent-form", "fix-words"], content: editTab },
          { id: "content", label: "Photos and pages", anchors: ["photos", "pages"], content: contentTab },
          { id: "brand", label: "Business and brand", anchors: ["details", "brand-kit"], content: brandTab },
          { id: "stats", label: "Results", badge: newLeads ? `${newLeads} new` : null, anchors: ["results", "next-refresh"], content: resultsTab },
          { id: "history", label: "History", content: (
            <section className={card}>
              <h2 className="font-semibold text-white">History</h2>
              <p className="mt-1 text-sm text-slate-400">Every version is saved. Look at any of them, then restore the one you want and it goes live again.</p>
              <ul className="mt-4 divide-y divide-white/5 text-sm">
                {versions?.map((v, i) => (
                  <li key={v.id} className="flex items-center justify-between gap-4 py-3 text-slate-300">
                    <span>
                      {new Date(v.created_at).toLocaleDateString("en-US", { dateStyle: "medium" })} · {{ build: "First build", refresh: "Monthly refresh", redesign: "Quarterly redesign", edit: "Your changes", customize: "New look you asked for" }[v.reason as string] ?? v.reason}
                      {v.note && <span className="block text-xs text-slate-400">{v.note.split(" | ").slice(0, 3).join(", ")}</span>}
                      {i === 0 && <span className="text-emerald"> (current)</span>}
                    </span>
                    {i > 0 && (
                      <span className="flex shrink-0 items-center gap-3">
                      <a href={`/api/sites/${site.id}/versions/${v.id}`} target="_blank" rel="noreferrer" className="text-emerald hover:underline">Look</a>
                      <form action={restoreVersion}>
                        <input type="hidden" name="site_id" value={site.id} />
                        <input type="hidden" name="version_id" value={v.id} />
                        <button className={`${ghostBtn} text-sm`}>Restore</button>
                      </form>
                      </span>
                    )}
                  </li>
                ))}
                {!versions?.length && <li className="text-slate-400">Nothing yet.</li>}
              </ul>
            </section>
          ) },
          { id: "settings", label: "Settings", anchors: ["google", "domain", "offline"], content: settingsTab },
        ]}
      />
    </DashboardShell>
  );
}
