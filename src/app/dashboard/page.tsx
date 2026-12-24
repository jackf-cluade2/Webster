import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, ghostBtn, input, primaryBtn } from "@/components/DashboardShell";
import { HomeAsk } from "@/components/HomeAsk";
import { SiteThumb } from "@/components/SiteThumb";
import { sitesCountedFor } from "@/lib/access";
import { hasActivePlan, siteLimitFor } from "@/lib/billing";
import { publicSiteUrl } from "@/lib/domains";
import { homeHtml } from "@/lib/pages";
import { getPlan } from "@/lib/plans";
import { statusOf } from "@/lib/site-status";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { SKILLS } from "@/lib/team";
import { startThread } from "./agents/actions";
import { InstallBanner } from "@/components/AppInstall";

export const metadata = { title: "Dashboard · Webster" };

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

// Reads the signed-in session or URL on every request, so this page renders on the server each time.
export const instant = false;

// The ask box can have the agent write something, which can take a few minutes.
export const maxDuration = 800;

/** Sites that get a live picture of their home page. The rest show their name, so the page stays quick with many sites. */
const THUMBS = 6;

export default async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  await connection(); // per-request page: wait for the request before reading session data
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: sites }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("sites").select("id, name, slug, status, custom_domain, offline, updated_at, pending_html, pending_kind").eq("owner_id", user.id).order("created_at", { ascending: false }),
  ]);
  const [{ data: helping }, counted] = await Promise.all([
    createServiceClient().from("site_collaborators").select("sites(id, name, pending_kind, status, pending_html)").eq("user_id", user.id),
    sitesCountedFor(user.id),
  ]);
  const clientSites = (helping ?? []).map((h) => h.sites as unknown as { id: string; name: string; pending_html: string | null; pending_kind: string; status: string } | null).filter((s) => s !== null);
  if (!profile) redirect("/login");

  const active = hasActivePlan(profile);
  const plan = getPlan(profile.plan ?? "");
  const limit = siteLimitFor(profile);
  const count = counted;

  const all = [...(sites ?? []), ...clientSites];
  const built = all.filter((s) => s.status === "live" || s.status === "building");
  const db = createServiceClient();
  const [{ data: pictures }, { count: newLeads }] = await Promise.all([
    db.from("sites").select("id, html").in("id", (sites ?? []).slice(0, THUMBS).map((s) => s.id)),
    db.from("leads").select("id", { count: "exact", head: true }).in("site_id", all.map((s) => s.id)).eq("status", "new"),
  ]);
  const picture = new Map((pictures ?? []).map((p) => [p.id as string, homeHtml(p.html as string | null)]));
  const name = profile.agent_name as string;
  const firstName = (profile.full_name as string | null)?.trim().split(/\s+/)[0];

  // The few things that need the owner, most urgent first.
  const todo = [
    ...all.filter((s) => s.pending_html).map((s) => ({ key: `r-${s.id}`, text: s.pending_kind === "redesign" ? `A new design for ${s.name} is ready to review` : s.pending_kind === "edit" ? `Your draft of ${s.name} is waiting to be published` : `This month's refresh of ${s.name} is ready to review`, action: "Review", href: `/dashboard/sites/${s.id}${s.pending_kind === "edit" ? "#preview" : "#refresh"}` })),
    ...(newLeads ? [{ key: "leads", text: newLeads === 1 ? "1 new lead is waiting for a reply" : `${newLeads} new leads are waiting for a reply`, action: "Open leads", href: "/dashboard/leads?status=new" }] : []),
    ...(built.length ? (sites ?? []).filter((s) => s.status === "draft" || s.status === "error").map((s) => ({ key: `b-${s.id}`, text: s.status === "error" ? `${s.name} didn't finish building` : `${s.name} isn't built yet`, action: s.status === "error" ? "Try again" : "Build it", href: `/dashboard/sites/${s.id}` })) : []),
  ];

  const draft = sites?.[0];
  const steps = [
    { label: "Pick a plan", body: "Standard is free for 3 days.", done: active, href: "/pricing", action: "See plans" },
    { label: "Tell us about the business", body: "Two quick questions, plus a few optional ones.", done: !!draft, href: "/dashboard/new", action: "Start" },
    { label: `Let ${name} build your site`, body: "It takes a few minutes. Then ask for any change in plain words.", done: false, href: draft ? `/dashboard/sites/${draft.id}` : "/dashboard/new", action: "Build it" },
  ];
  const nextStep = steps.findIndex((s) => !s.done);

  return (
    <DashboardShell>
      <Notice error={str(sp.error)} saved={str(sp.saved)} />
      {sp.checkout === "success" && (
        <p className="mb-6 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">
          Thank you! Your payment went through. Your plan turns on within a few seconds; refresh this page if you don&apos;t see it yet.
        </p>
      )}

      {(active || sp.checkout === "success") && <InstallBanner welcome={sp.checkout === "success"} />}

      <div className="flex items-end justify-between gap-4 [&>a]:shrink-0">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">{firstName ? `Welcome, ${firstName}` : "My sites"}</h1>
          <p className="mt-1 text-slate-400">
            {active && plan
              ? `${plan.name} plan${profile.plan_status === "trialing" ? " · free trial" : ""} · ${count} of ${limit ?? "unlimited"} sites used`
              : profile.plan_status === "past_due"
                ? "Your last payment didn't go through. Update your card under Billing to keep your sites updating."
                : "You don't have an active plan yet."}
            {profile.plan_expires_at && active && ` · Active until ${new Date(profile.plan_expires_at).toLocaleDateString("en-US", { dateStyle: "medium" })}`}
          </p>
        </div>
        {active ? (
          <Link href="/dashboard/new" className={built.length ? ghostBtn : primaryBtn}>New website</Link>
        ) : (
          <Link href={profile.plan_status === "past_due" ? "/dashboard/account" : "/pricing"} className={primaryBtn}>
            {profile.plan_status === "past_due" ? "Update card" : "Pick a plan"}
          </Link>
        )}
      </div>

      {built.length === 0 && (
        <section className={`${card} mt-8`} data-first-steps>
          <h2 className="text-xl font-semibold text-white">Get your first website online</h2>
          <ol className="mt-4 divide-y divide-white/5">
            {steps.map((s, i) => (
              <li key={s.label} className="flex flex-wrap items-center gap-4 py-4">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${s.done ? "bg-emerald text-obsidian" : i === nextStep ? "border border-emerald text-emerald" : "border border-white/15 text-slate-400"}`}>
                  {s.done ? "✓" : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block font-medium ${s.done ? "text-slate-400" : "text-white"}`}>{s.label}{s.done && <span className="sr-only"> (done)</span>}</span>
                  {!s.done && <span className="text-sm text-slate-400">{s.body}</span>}
                </span>
                {i === nextStep && <Link href={s.href} className={primaryBtn}>{s.action}</Link>}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-sm text-slate-400">
            Your AI agent is called {name}. <Link href="/dashboard/agents" className="text-emerald hover:underline">Give it your own name</Link>
          </p>
        </section>
      )}

      {active && built.length > 0 && (
        <div className="mt-8">
          <HomeAsk
            agentName={name}
            sites={built.map((s) => ({ id: s.id, name: s.name }))}
            writeIdeas={SKILLS.map((s) => ({ label: s.label, starters: s.starters }))}
            startThread={startThread}
            initialText={str(sp.ask)?.slice(0, 500) ?? ""}
            key={str(sp.ask) ?? ""}
            inputClass={input}
            primaryClass={primaryBtn}
          />
        </div>
      )}

      {todo.length > 0 && (
        <section className="mt-8" data-needs-you>
          <h2 className="text-xl font-semibold text-white">Needs you</h2>
          <ul className="mt-3 divide-y divide-white/5 rounded-2xl border border-white/10 bg-charcoal/60 px-5">
            {todo.slice(0, 6).map((t) => (
              <li key={t.key} className="flex items-center justify-between gap-3 py-3 [&>a]:shrink-0">
                <span className="text-slate-200">{t.text}</span>
                <Link href={t.href} className="text-sm font-medium text-emerald hover:underline">{t.action}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!!sites?.length && (
        <section className="mt-10">
          <h2 className="text-xl font-semibold text-white">Your sites</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
            {sites.map((s, i) => (
              <Link key={s.id} href={`/dashboard/sites/${s.id}`} className="group overflow-hidden rounded-2xl border border-white/10 bg-charcoal/60 transition hover:border-emerald/50">
                {i < THUMBS && <SiteThumb html={picture.get(s.id) ?? ""} name={s.name} />}
                <div className="p-3 sm:p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate font-semibold text-white">{s.name}</h3>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${statusOf(s.status, s.offline).className}`}>{statusOf(s.status, s.offline).label}</span>
                  </div>
                  <p className="mt-1 truncate text-sm text-slate-400">{publicSiteUrl(s.slug, s.custom_domain).replace(/^https?:\/\//, "")}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {clientSites.length > 0 && (
        <section className="mt-10">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-white">Client sites you help with</h2>
            <Link href="/dashboard/clients" className="text-sm text-emerald hover:underline">Check-ins →</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {clientSites.map((s) => (
              <Link key={s.id} href={`/dashboard/sites/${s.id}`} className="rounded-2xl border border-white/10 bg-charcoal/60 p-4 transition hover:border-emerald/50">
                <h3 className="font-semibold text-white">{s.name}</h3>
                <p className="mt-1 text-sm text-slate-400">Owned by your client</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </DashboardShell>
  );
}
