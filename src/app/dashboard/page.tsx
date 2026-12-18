import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, input, primaryBtn } from "@/components/DashboardShell";
import { hasActivePlan, siteLimitFor } from "@/lib/billing";
import { publicSiteUrl } from "@/lib/domains";
import { getPlan } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { createSite, renameAgent } from "./actions";

export const metadata = { title: "Dashboard · Webster" };

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

// Reads the signed-in session or URL on every request, so this page renders on the server each time.
export const instant = false;

export default async function Dashboard({ searchParams }: PageProps<"/dashboard">) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: sites }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("sites").select("id, name, slug, status, custom_domain, updated_at").order("created_at", { ascending: false }),
  ]);
  if (!profile) redirect("/login");

  const active = hasActivePlan(profile);
  const plan = getPlan(profile.plan ?? "");
  const limit = siteLimitFor(profile);
  const count = sites?.length ?? 0;
  const canAdd = active && (limit === null || count < limit);

  return (
    <DashboardShell>
      <Notice error={str(sp.error)} saved={str(sp.saved)} />
      {sp.checkout === "success" && (
        <p className="mb-6 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">Payment received. Your plan is being activated.</p>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Your sites</h1>
          <p className="mt-1 text-slate-400">
            {active && plan
              ? `${plan.name} plan${profile.plan_status === "trialing" ? " (free trial)" : ""} · ${count} of ${limit ?? "unlimited"} sites`
              : "No active plan"}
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
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-white">{s.name}</h2>
              <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-slate-400">{s.status}</span>
            </div>
            <p className="mt-2 truncate text-sm text-slate-500">{publicSiteUrl(s.slug, s.custom_domain)}</p>
          </Link>
        ))}
        {count === 0 && <p className="text-slate-400">No sites yet. Describe your business below and your agent will build one.</p>}
      </div>

      <div className="mt-12 grid gap-6 lg:grid-cols-3">
        <section className={`${card} lg:col-span-2`}>
          <h2 className="text-xl font-semibold text-white">New site</h2>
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
                <textarea name="description" required rows={3} className={input} placeholder="Family bakery in Austin. Sourdough, custom cakes, weekend brunch." />
              </label>
              <label className="text-sm text-slate-300">
                Goals
                <input name="goals" className={input} placeholder="More cake orders online" />
              </label>
              <label className="text-sm text-slate-300">
                Style
                <input name="style" className={input} placeholder="Warm, cozy, modern" />
              </label>
              <div className="sm:col-span-2">
                <button className={primaryBtn}>Create site</button>
              </div>
            </form>
          ) : (
            <p className="mt-3 text-slate-400">
              {active ? `You've used all ${limit} sites on your plan. ` : "Pick a plan to start building. "}
              <Link href="/pricing" className="text-emerald hover:underline">See plans</Link>
            </p>
          )}
        </section>

        <section className={card}>
          <h2 className="text-xl font-semibold text-white">Your agent</h2>
          <p className="mt-1 text-sm text-slate-400">Give your AI agent a name.</p>
          <form action={renameAgent} className="mt-4 space-y-3">
            <input name="agent_name" defaultValue={profile.agent_name} maxLength={24} className={input} />
            <button className={primaryBtn}>Save name</button>
          </form>
        </section>
      </div>
    </DashboardShell>
  );
}
