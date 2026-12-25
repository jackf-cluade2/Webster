import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, input, primaryBtn } from "@/components/DashboardShell";
import { SubmitButton } from "@/components/SubmitButton";
import { SuggestInput } from "@/components/SuggestInput";
import { sitesCountedFor } from "@/lib/access";
import { hasActivePlan, siteLimitFor } from "@/lib/billing";
import { PAGE_OPTIONS } from "@/lib/pages";
import { extraSitesPrice, getPlan } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { createSite } from "../actions";

export const metadata = { title: "New website · Webster" };
export const instant = false;

export default async function NewSite({ searchParams }: PageProps<"/dashboard/new">) {
  await connection();
  const { error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/new");
  const [{ data: profile }, count] = await Promise.all([supabase.from("profiles").select("*").eq("id", user.id).single(), sitesCountedFor(user.id)]);
  if (!profile) redirect("/login");

  const active = hasActivePlan(profile);
  const plan = getPlan(profile.plan ?? "");
  const limit = siteLimitFor(profile);
  const canAdd = active && (limit === null || count < limit);

  return (
    <DashboardShell>
      <Link href="/dashboard" className="text-sm text-slate-400 hover:text-white">← All sites</Link>
      <h1 className="mt-3 text-2xl sm:text-3xl font-bold text-white">New website</h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        Tell {profile.agent_name} about the business. Only the first two questions are needed, and you can change every answer later.
      </p>
      <div className="mt-6"><Notice error={typeof error === "string" ? error : null} /></div>

      {!canAdd ? (
        <p className={`${card} text-slate-300`}>
          {!active ? (
            <>Pick a plan to start building. <Link href="/pricing" className="text-emerald hover:underline">See plans</Link></>
          ) : plan?.extraSites ? (
            <>You&apos;re using all {limit} active sites. Add more for {extraSitesPrice(plan.extraSites)}. <Link href="/dashboard/account#add-ons" className="text-emerald hover:underline">Add sites</Link></>
          ) : (
            <>You&apos;ve used all {limit} sites on your plan. <Link href="/pricing" className="text-emerald hover:underline">See plans</Link></>
          )}
        </p>
      ) : (
        <form action={createSite} className="max-w-3xl space-y-6">
          <section className={`${card} space-y-6`}>
            <h2 className="text-xl font-semibold text-white">The business</h2>
            <label className="block font-medium text-white">
              Business name
              <input name="name" required maxLength={80} className={`${input} mt-2 font-normal`} placeholder="Rosa's Bakery" />
            </label>
            <label className="block font-medium text-white">
              What do you do?
              <span className="mt-0.5 block text-sm font-normal text-slate-400">
                Write it like you&apos;d tell a new customer. Good to include: what you sell, where you are, opening hours and email.
              </span>
              <textarea
                name="description"
                required
                rows={5}
                maxLength={2000}
                className={`${input} mt-2 font-normal`}
                placeholder="Family bakery in Austin. Sourdough, custom cakes and weekend brunch. Open Tuesday to Sunday, 7am to 3pm. Order cakes 3 days ahead."
              />
            </label>
            <SuggestInput
              name="industry"
              label="Type of business"
              className={input}
              placeholder="Bakery"
              suggestions={["Restaurant", "Bakery", "Salon", "Home services", "Auto", "Clinic", "Gym", "Shop", "Real estate"]}
            />
            <div className="grid gap-6 sm:grid-cols-2">
              <label className="block font-medium text-white">
                Phone number <span className="font-normal text-slate-400">(optional)</span>
                <span className="mt-0.5 block text-sm font-normal text-slate-400">Customers tap it on your site to call you.</span>
                <input name="phone" type="tel" maxLength={30} pattern="\+?[0-9\s\(\)\.\-]{6,30}" title="Digits, like (512) 555-0142" className={`${input} mt-2 font-normal`} placeholder="(512) 555-0142" />
              </label>
              <label className="block font-medium text-white">
                Google review link <span className="font-normal text-slate-400">(optional)</span>
                <span className="mt-0.5 block text-sm font-normal text-slate-400">Adds a Leave a review button to your site.</span>
                <input name="google_review_url" type="url" maxLength={1000} pattern="https://.+" title="A link starting with https://" className={`${input} mt-2 font-normal`} placeholder="https://g.page/r/..." />
              </label>
            </div>
          </section>

          <section className={`${card} space-y-6`}>
            <h2 className="text-xl font-semibold text-white">
              The website <span className="text-base font-normal text-slate-400">(optional)</span>
            </h2>
            <SuggestInput
              name="goals"
              label="What should it do for you?"
              className={input}
              placeholder="Get more cake orders"
              add
              suggestions={["Get more calls", "Take bookings", "Sell products", "Bring people to our location", "Show our work"]}
            />
            <SuggestInput
              name="style"
              label="Look and feel"
              className={input}
              placeholder="Warm, cozy, modern"
              add
              suggestions={["Modern", "Warm", "Bold", "Luxury", "Playful", "Calm", "Dark", "Lots of animation"]}
            />
            <fieldset>
              <legend className="font-medium text-white">Pages besides the home page</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {PAGE_OPTIONS.filter((p) => p.id !== "shop" && p.id !== "book").map((p) => (
                  <label key={p.id} className="flex items-start gap-3 rounded-xl border border-white/10 p-3 text-sm transition hover:border-white/20 has-[:checked]:border-emerald has-[:checked]:bg-emerald/10">
                    <input type="checkbox" name="pages" value={p.id} className="mt-0.5 h-4 w-4 accent-emerald" />
                    <span>
                      <span className="block font-medium text-white">{p.label}</span>
                      <span className="text-slate-400">{p.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </section>

          <div className="flex flex-wrap items-center gap-4">
            <SubmitButton pendingText="Creating…" className={`${primaryBtn} px-7 py-3 text-lg`}>Create site</SubmitButton>
            <p className="text-sm text-slate-400">Next, you can add photos, then {profile.agent_name} builds it.</p>
          </div>
        </form>
      )}
    </DashboardShell>
  );
}
