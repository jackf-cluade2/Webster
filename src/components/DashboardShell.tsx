import Link from "next/link";
import { Logo } from "@/components/Logo";
import { signOut } from "@/app/login/actions";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-white/5">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Logo href="/dashboard" />
          <nav className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2 text-sm text-slate-400">
            <Link href="/dashboard" className="hover:text-white">My sites</Link>
            <Link href="/dashboard/agents" className="hover:text-white">AI team</Link>
            <Link href="/dashboard/clients" className="hover:text-white">Clients</Link>
            <Link href="/dashboard/account" className="hover:text-white">Billing and settings</Link>
            <form action={signOut}>
              <button className="hover:text-white">Sign out</button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">{children}</main>
    </>
  );
}

export const input =
  "mt-1 w-full rounded-lg border border-white/10 bg-obsidian px-3 py-2 text-white outline-none focus:border-emerald";
export const primaryBtn =
  "rounded-full bg-emerald px-5 py-2 font-medium text-obsidian transition hover:bg-emerald-dark";
export const ghostBtn = "rounded-full border border-white/15 px-5 py-2 text-white transition hover:bg-white/5";
export const card = "rounded-2xl border border-white/10 bg-charcoal/60 p-6";

const SAVED: Record<string, string> = {
  agent: "Your agent's new name is saved.",
  password: "Your password has been changed.",
  restored: "That version is live again.",
  domain: "Domain settings saved.",
  transfer: "Handover sent. We'll move the site once your client accepts.",
  "transfer-canceled": "Transfer canceled. The site stays with you.",
  accepted: "The site is now yours.",
  published: "This month's refresh is live.",
  discarded: "Refresh discarded. Your site stays as it was.",
  team: "Your AI team is saved.",
  deleted: "Deleted.",
  "access-removed": "Access removed.",
  checkin: "Check-in saved. We'll remind you again next month.",
  "billing-stopped": "You've stopped paying for that site. We've let the owner know.",
  claimed: "The preview is now one of your sites.",
};

export function Notice({ error, saved }: { error?: string | null; saved?: string | null }) {
  if (error) return <p role="alert" className="mb-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>;
  if (saved) return <p role="status" className="mb-6 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">{SAVED[saved] ?? "Saved."}</p>;
  return null;
}
