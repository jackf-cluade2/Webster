import { Logo } from "@/components/Logo";
import { signOut } from "@/app/login/actions";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-white/5">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Logo href="/dashboard" />
          <form action={signOut}>
            <button className="text-sm text-slate-400 hover:text-white">Sign out</button>
          </form>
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

export function Notice({ error, saved }: { error?: string | null; saved?: string | null }) {
  if (error) return <p className="mb-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>;
  if (saved) return <p className="mb-6 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">Saved.</p>;
  return null;
}
