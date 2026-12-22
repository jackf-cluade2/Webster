import { Logo } from "@/components/Logo";
import { QuickFind } from "@/components/QuickFind";
import { SideNav } from "@/components/SideNav";
import { Suspense } from "react";
import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { workableSites } from "@/lib/access";
import { displayName } from "@/lib/agent-name";
import { createClient } from "@/lib/supabase/server";

/** The sidebar, with the agent's name for its slide-out. */
async function SideNavWithAgent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [{ data: profile }, sites] = user
    ? await Promise.all([supabase.from("profiles").select("agent_name").eq("id", user.id).single(), workableSites(user.id)])
    : [{ data: null }, []];
  return (
    <>
      {user && <QuickFind sites={sites.map((s) => ({ id: s.id, name: s.name }))} agentName={profile?.agent_name ?? "your agent"} />}
      <SideNav agentName={profile?.agent_name ?? null} />
    </>
  );
}

/** Bottom of the sidebar: who is signed in, with Settings and Sign out. */
async function AccountCard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).single();
  const name = displayName(profile?.full_name, user.email);
  return (
    <div className="flex items-center gap-3">
      <Link href="/dashboard/settings" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 hover:bg-white/5" title="Settings">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald/15 text-emerald">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6 8-6s8 2 8 6" />
          </svg>
        </span>
        <span className="min-w-0">
          <span className="block truncate text-base font-semibold text-white">{name}</span>
          <span className="block truncate text-xs text-slate-400">{user.email}</span>
        </span>
      </Link>
      <form action={signOut}>
        <button aria-label="Sign out" title="Sign out" className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </svg>
          <span className="sr-only">Sign out</span>
        </button>
      </form>
    </div>
  );
}

/** `wide` gives a page the whole screen, for work beside a preview. */
export function DashboardShell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-screen w-full flex-1 flex-col md:flex-row">
      <aside className="border-b border-white/5 bg-charcoal/40 md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-5 py-4 md:py-6">
          <Logo href="/dashboard" />
          <form action={signOut} className="md:hidden">
            <button className="text-sm text-slate-400 hover:text-white">Sign out</button>
          </form>
        </div>
        <div className="px-3 pb-3 md:flex-1 md:overflow-y-auto md:pb-6">
          <Suspense fallback={<SideNav />}>
            <SideNavWithAgent />
          </Suspense>
        </div>
        <div className="hidden border-t border-white/5 px-3 py-4 md:block">
          <Suspense fallback={<div className="h-12" />}>
            <AccountCard />
          </Suspense>
        </div>
      </aside>
      <main className={`mx-auto w-full min-w-0 flex-1 px-5 py-8 md:px-8 ${wide ? "max-w-[1700px]" : "max-w-6xl md:py-10"}`}>{children}</main>
    </div>
  );
}

export const input =
  "mt-1 w-full rounded-lg border border-white/10 bg-obsidian px-3 py-2 text-white outline-none transition placeholder:text-slate-500 focus:border-emerald";
export const primaryBtn =
  "rounded-full bg-emerald px-5 py-2 font-medium text-obsidian transition hover:bg-emerald-dark";
export const ghostBtn = "rounded-full border border-white/15 px-5 py-2 text-white transition hover:bg-white/5";
export const card = "rounded-2xl border border-white/10 bg-charcoal/60 p-6";

const SAVED: Record<string, string> = {
  updated: "Your site is updated and live.",
  words: "Saved. Your change is live.",
  draft: "Your new version is ready below. Visitors still see the old one until you publish it.",
  "draft-edited": "Saved to your draft. Visitors still see the old version until you publish it.",
  "draft-published": "Published. Your new version is live.",
  "draft-discarded": "Draft thrown away. Your live site stays as it was.",
  seo: "Saved. Google can take a few days to show the new wording.",
  offline: "Your site is offline. Visitors can stop seeing it within about 10 minutes.",
  online: "Your site is back online.",
  undone: "Undone. Your site is back to how it was before the last change.",
  redone: "The change is back on your site.",
  details: "Business details saved. Your agent uses them the next time you update the site.",
  agent: "Your agent's new name is saved.",
  password: "Your password has been changed.",
  restored: "That version is live again.",
  domain: "Domain settings saved.",
  transfer: "Handover sent. We'll move the site once your client accepts.",
  "transfer-canceled": "Transfer canceled. The site stays with you.",
  accepted: "The site is now yours.",
  published: "This month's refresh is live.",
  discarded: "Refresh discarded. Your site stays as it was.",
  deleted: "Deleted.",
  "access-removed": "Access removed.",
  checkin: "Check-in saved. We'll remind you again next month.",
  "billing-stopped": "You've stopped paying for that site. We've let the owner know.",
  claimed: "The preview is now one of your sites.",
  brand: "Brand kit saved. Your agent will use it from now on.",
  "review-sent": "Review request sent.",
  "review-missing": "Add your Google review link to this site's brand kit first.",
  "lead-updated": "Lead updated.",
  company: "Company name saved.",
  pages: "Pages saved. Your agent adds or removes them the next time you update the site.",
  photo: "Photo saved. Your agent can use it the next time you update the site.",
  "photo-removed": "Photo removed.",
  redesign: "Your new design is ready. Look it over below, then publish it or keep your current site.",
  "redesign-published": "Your new design is live.",
  "store-on": "The store is on. Update your site and your agent adds a Shop page.",
  "store-off": "The store is off. Products no longer show on your site.",
  "bookings-on": "Bookings are on. Update your site and your agent adds a Book page.",
  "bookings-off": "Bookings are off. Customers can't book new times.",
  product: "Product saved.",
  "product-deleted": "Product deleted.",
  order: "Order updated.",
  "booking-settings": "Services and hours saved.",
  "booking-canceled": "Booking canceled.",
  "next-refresh": "Approved. Your agent will use your wishes in next month's refresh, and you'll still review it before it goes live.",
};

export function Notice({ error, saved }: { error?: string | null; saved?: string | null }) {
  if (error) return <p role="alert" className="mb-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>;
  if (saved) return <p role="status" className="mb-6 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">{SAVED[saved] ?? "Saved."}</p>;
  return null;
}
