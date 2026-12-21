import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, input, primaryBtn } from "@/components/DashboardShell";
import { sitesCountedFor } from "@/lib/access";
import { hasActivePlan, siteLimitFor } from "@/lib/billing";
import { publicSiteUrl } from "@/lib/domains";
import { extraSitesPrice, getPlan } from "@/lib/plans";
import { statusOf } from "@/lib/site-status";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/SubmitButton";
import { createSite, renameAgent } from "./actions";
import { PAGE_OPTIONS } from "@/lib/pages";
import { InstallBanner } from "@/components/AppInstall";

export const metadata = { title: "Dashboard · Webster" };

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

// Reads the signed-in session or URL on every request, so this page renders on the server each time.
export const instant = false;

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
    supabase.from("sites").select("id, name, slug, status, custom_domain, updated_at, pending_html, pending_kind").eq("owner_id", user.id).order("created_at", { ascending: false }),
  ]);
  const [{ data: helping }, counted] = await Promise.all([
    createServiceClient().from("site_collaborators").select("sites(id, name, pending_html, pending_kind)").eq("user_id", user.id),
    sitesCountedFor(user.id),
  ]);
  const clientSites = (helping ?? []).map((h) => h.sites as unknown as { id: string; name: string; pending_html: string | null; pending_kind: string } | null).filter(Boolean);
  if (!profile) redirect("/login");

  const active = hasActivePlan(profile);
  const plan = getPlan(profile.plan ?? "");
  const limit = siteLimitFor(profile);
  const count = counted;
  const canAdd = active && (limit === null || count < limit);

  return (
    <DashboardShell>
      <Notice error={str(sp.error)} saved={str(sp.saved)} />
      {sp.checkout === "success" && (
        <p className="mb-6 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">
          Thank you! Your payment went through. Your plan turns on within a few seconds; refresh this page if you don&apos;t see it yet.
        </p>
      )}

      {(active || sp.checkout === "success") && <InstallBanner welcome={sp.checkout === "success"} />}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Your sites</h1>
          <p className="mt-1 text-slate-400">
            {active && plan
              ? `${plan.name} plan${profile.plan_status === "trialing" ? " · free trial" : ""} · ${count} of ${limit ?? "unlimited"} sites used`
              : profile.plan_status === "past_due"
                ? "Your last payment didn't go through. Update your card under Billing to keep your sites updating."
                : "You don't have an active plan yet."}
            {profile.plan_expires_at && active && ` · Active until ${new Date(profile.plan_expires_at).toLocaleDateString("en-US", { dateStyle: "medium" })}`}
          </p>
        </div>
        {!active && (
          <Link href="/pricing" className={primaryBtn}>
            Pick a plan
          </Link>
        )}
      </div>

      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sites?.map((s) => (
          <Link key={s.id} href={`/dashboard/sites/${s.id}`} className={`${card} transition hover:border-emerald/50`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-white">{s.name}</h2>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${statusOf(s.status).className}`}>{statusOf(s.status).label}</span>
            </div>
            <p className="mt-2 truncate text-sm text-slate-500">{publicSiteUrl(s.slug, s.custom_domain)}</p>
            {s.pending_html && <p className="mt-2 text-sm text-emerald">{s.pending_kind === "redesign" ? "New quarterly design ready to review" : "New monthly refresh ready to review"}</p>}
          </Link>
        ))}
        {!sites?.length && (
          <div className={`${card} md:col-span-2 lg:col-span-3`}>
            <h2 className="font-semibold text-white">Let&apos;s build your first website</h2>
            <ol className="mt-3 list-inside list-decimal space-y-1 text-slate-400">
              <li>Fill in the short form below about the business.</li>
              <li>Open the site and press &ldquo;Build my site&rdquo;. It takes a minute or two.</li>
              <li>Check the details, ask for any changes, then share your link.</li>
            </ol>
          </div>
        )}
      </div>

      {clientSites.length > 0 && (
        <div className="mt-10">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-white">Client sites you help with</h2>
            <Link href="/dashboard/clients" className="text-sm text-emerald hover:underline">Check-ins →</Link>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {clientSites.map((s) => (
              <Link key={s!.id} href={`/dashboard/sites/${s!.id}`} className={`${card} transition hover:border-emerald/50`}>
                <h3 className="font-semibold text-white">{s!.name}</h3>
                <p className="mt-1 text-sm text-slate-500">{s!.pending_html ? (s!.pending_kind === "redesign" ? "New design ready" : "Monthly refresh ready") : "Owned by your client"}</p>
              </Link>
            ))}
          </div>
        </div>
      )}

      <Link href="/dashboard/agents" className={`${card} mt-10 flex flex-wrap items-center justify-between gap-4 border-emerald/30 transition hover:border-emerald/60`}>
        <span>
          <span className="block text-lg font-semibold text-white">{profile.agent_name} does more than websites</span>
          <span className="text-sm text-slate-400">Ask for ads, video and call scripts, social posts, emails or SEO. It picks the right skill on its own.</span>
        </span>
        <span className={primaryBtn}>Ask {profile.agent_name}</span>
      </Link>

      <div className="mt-12 grid gap-6 lg:grid-cols-3">
        <section className={`${card} lg:col-span-2`}>
          <h2 className="text-xl font-semibold text-white">Add a website</h2>
          <p className="mt-1 text-sm text-slate-400">The more you tell your agent, the better the first version will be.</p>
          {canAdd ? (
            <form action={createSite} className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm text-slate-300">
                Business name
                <input name="name" required className={input} placeholder="Rosa's Bakery" />
              </label>
              <label className="text-sm text-slate-300">
                Industry
                <input name="industry" className={input} placeholder="Bakery" />
              </label>
              <label className="text-sm text-slate-300 sm:col-span-2">
                What do you do?
                <textarea name="description" required rows={3} className={input} placeholder="Family bakery in Austin. Sourdough, custom cakes and weekend brunch. Open Tue–Sun, 7am–3pm." />
                <span className="mt-1 block text-xs text-slate-500">Include products or services, location, hours and contact details you want shown.</span>
              </label>
              <label className="text-sm text-slate-300">
                Main goal
                <input name="goals" className={input} placeholder="Get more cake orders" />
              </label>
              <label className="text-sm text-slate-300">
                Look and feel
                <input name="style" className={input} placeholder="Warm, cozy, modern" />
              </label>
              <fieldset className="sm:col-span-2">
                <legend className="text-sm text-slate-300">Pages besides the home page <span className="text-slate-500">(optional, you can change this later)</span></legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {PAGE_OPTIONS.filter((p) => p.id !== "shop" && p.id !== "book").map((p) => (
                    <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-sm text-slate-300 has-[:checked]:border-emerald has-[:checked]:bg-emerald/10 has-[:checked]:text-emerald">
                      <input type="checkbox" name="pages" value={p.id} className="accent-emerald" /> {p.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="sm:col-span-2">
                <SubmitButton pendingText="Creating…" className={primaryBtn}>Create site</SubmitButton>
              </div>
            </form>
          ) : (
            <p className="mt-3 text-slate-400">
              {!active ? (
                <>Pick a plan to start building. <Link href="/pricing" className="text-emerald hover:underline">See plans</Link></>
              ) : plan?.extraSites ? (
                <>You&apos;re using all {limit} active sites. Add more for {extraSitesPrice(plan.extraSites)}. <Link href="/dashboard/account#add-ons" className="text-emerald hover:underline">Add sites</Link></>
              ) : (
                <>You&apos;ve used all {limit} sites on your plan. <Link href="/pricing" className="text-emerald hover:underline">See plans</Link></>
              )}
            </p>
          )}
        </section>

        <section className={card}>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-white">
            {profile.agent_name}
            <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-xs font-medium text-emerald">AI agent</span>
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {profile.agent_name} is an AI, not a person. It builds and updates your sites. Give it any name you like.
          </p>
          <form action={renameAgent} className="mt-4 space-y-3">
            <input name="agent_name" defaultValue={profile.agent_name} maxLength={24} className={input} />
            <SubmitButton pendingText="Saving…" className={primaryBtn}>Save name</SubmitButton>
          </form>
        </section>
      </div>
    </DashboardShell>
  );
}
