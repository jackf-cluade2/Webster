import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, Notice, card, ghostBtn, input } from "@/components/DashboardShell";
import { SubmitButton } from "@/components/SubmitButton";
import { displayName } from "@/lib/agent-name";
import { getPlan } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { deleteAccount, saveCompany, saveName } from "./actions";
import { NotificationSettings } from "@/components/AppInstall";

export const metadata = { title: "Settings · Webster" };

// Reads the signed-in session on every request.
export const instant = false;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

export default async function SettingsPage({ searchParams }: PageProps<"/dashboard/settings">) {
  await connection();
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/settings");
  const { data: profile } = await supabase.from("profiles").select("full_name, company_name, agent_name, plan, created_at").eq("id", user.id).single();
  if (!profile) redirect("/login");
  const plan = getPlan(profile.plan ?? "");
  const name = displayName(profile.full_name, user.email);
  const row = "flex items-center justify-between gap-4 border-t [&>a]:shrink-0 border-white/5 py-5 first:border-t-0 first:pt-0 last:pb-0";

  return (
    <DashboardShell>
      <h1 className="text-2xl sm:text-3xl font-bold text-white">Settings</h1>
      <p className="mt-2 text-slate-400">Your profile, sign-in and data.</p>
      <div className="mt-6">
        <Notice error={str(sp.error)} saved={str(sp.saved)} />
      </div>

      <div className="space-y-6">
        <section className={card}>
          <h2 className="text-xl font-semibold text-white">Profile</h2>
          <div className="mt-5 flex items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald/15 text-emerald">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-7 w-7 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6 8-6s8 2 8 6" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="truncate text-xl font-semibold text-white">{name}</p>
              <p className="truncate text-sm text-slate-400">{user.email}</p>
            </div>
          </div>
          <form action={saveName} className="mt-6 flex items-end gap-3 [&>button]:shrink-0">
            <label className="block w-full max-w-sm text-sm text-slate-300">
              Your name
              <input name="full_name" defaultValue={profile.full_name ?? ""} required maxLength={60} autoComplete="name" className={input} />
            </label>
            <SubmitButton pendingText="Saving…" className="rounded-full bg-emerald px-5 py-2 font-medium text-obsidian transition hover:bg-emerald-dark">Save name</SubmitButton>
          </form>
          <p className="mt-3 text-xs text-slate-400">Shown in your sidebar and in emails we send to clients when you hand a site over.</p>
          <form id="company" action={saveCompany} className="mt-6 flex scroll-mt-24 items-end gap-3 [&>button]:shrink-0 border-t border-white/10 pt-6">
            <label className="block w-full max-w-sm text-sm text-slate-300">
              Company or agency name
              <input name="company_name" defaultValue={profile.company_name ?? ""} maxLength={60} autoComplete="organization" className={input} />
            </label>
            <SubmitButton pendingText="Saving…" className="rounded-full border border-white/15 px-5 py-2 text-white hover:bg-white/5">Save company</SubmitButton>
          </form>
          <p className="mt-3 text-xs text-slate-400">
            {getPlan(profile.plan ?? "")?.whiteLabel
              ? "Monthly reports and free previews show this name instead of Webster."
              : "On Professional and Webster Unlimited, monthly reports and free previews show this name instead of Webster."}
          </p>
        </section>

        <section id="notifications" className={`${card} scroll-mt-20`}>
          <h2 className="text-xl font-semibold text-white">Notifications</h2>
          <p className="mt-1 text-slate-400">Get a ping on this phone or computer the moment someone books or buys. Turn it on for each device you use.</p>
          <div className="mt-5">
            <NotificationSettings vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
          </div>
          <p className="mt-4 text-sm text-slate-500">
            On iPhone, add Webster to your Home Screen first (iOS 16.4 or later). <Link href="/app" className="text-emerald hover:underline">How to get the app</Link>
          </p>
        </section>

        <section className={card}>
          <h2 className="text-xl font-semibold text-white">Account</h2>
          <div className="mt-5">
            <div className={row}>
              <div>
                <p className="font-medium text-white">Email</p>
                <p className="text-sm text-slate-400">{user.email}</p>
              </div>
            </div>
            <div className={row}>
              <div>
                <p className="font-medium text-white">Password</p>
                <p className="text-sm text-slate-400">Use at least 8 characters.</p>
              </div>
              <Link href="/dashboard/password" className={ghostBtn}>Change password</Link>
            </div>
            <div className={row}>
              <div>
                <p className="font-medium text-white">Plan</p>
                <p className="text-sm text-slate-400">{plan ? plan.name : "No plan yet"}</p>
              </div>
              <Link href="/dashboard/account" className={ghostBtn}>Manage billing</Link>
            </div>
            <div className={row}>
              <div>
                <p className="font-medium text-white">AI agent</p>
                <p className="text-sm text-slate-400">Called {profile.agent_name}</p>
              </div>
              <Link href="/dashboard/agents" className={ghostBtn}>Rename agent</Link>
            </div>
          </div>
        </section>

        <section className={card}>
          <h2 className="text-xl font-semibold text-white">Your data</h2>
          <div className="mt-5">
            <div className={row}>
              <div className="max-w-xl">
                <p className="font-medium text-white">Export your data</p>
                <p className="text-sm text-slate-400">Download your account details, every site and its full version history as one file.</p>
              </div>
              <a href="/api/account/export" className={ghostBtn}>Download my data</a>
            </div>
            <div className={row}>
              <div className="max-w-xl">
                <p className="font-medium text-white">Help</p>
                <p className="text-sm text-slate-400">Answers to common questions, or send us a message.</p>
              </div>
              <Link href="/help" className={ghostBtn}>Open help center</Link>
            </div>
            <div className={row}>
              <div className="max-w-xl">
                <p className="font-medium text-white">Legal</p>
                <p className="text-sm text-slate-400">
                  <Link href="/terms" className="text-emerald hover:underline">Terms of Service</Link> ·{" "}
                  <Link href="/privacy" className="text-emerald hover:underline">Privacy Policy</Link> ·{" "}
                  <Link href="/refunds" className="text-emerald hover:underline">Refund Policy</Link>
                </p>
              </div>
            </div>
            <div className={row}>
              <details className="w-full">
                <summary className="cursor-pointer font-medium text-white">Delete my account</summary>
                <form action={deleteAccount} className="mt-3 max-w-xl space-y-3 rounded-lg border border-red-500/30 bg-red-500/5 p-4 text-sm text-slate-300">
                  <p>This takes all your websites offline and deletes them, your customers list and your agent&apos;s conversations. It stops every charge. It can&apos;t be undone, and unused time isn&apos;t refunded, so download your data or hand over your websites first.</p>
                  <label className="block">
                    Type DELETE to confirm
                    <input name="confirm" required autoComplete="off" className={input} />
                  </label>
                  <SubmitButton pendingText="Deleting…" className="rounded-full bg-red-500/80 px-4 py-1.5 text-white hover:bg-red-500">Delete my account for good</SubmitButton>
                </form>
              </details>
            </div>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
