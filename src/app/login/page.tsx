import Link from "next/link";
import { Logo } from "@/components/Logo";
import { signIn, signUp } from "./actions";

export const metadata = { title: "Sign in · Webster" };

// Reads the signed-in session or URL on every request, so this page renders on the server each time.
export const instant = false;

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const signup = sp.mode === "signup";
  const next = typeof sp.next === "string" ? sp.next : "/dashboard";
  const error = typeof sp.error === "string" ? sp.error : null;

  return (
    <main className="flex flex-1 items-center justify-center px-6 py-20">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-charcoal/60 p-8">
        <Logo />
        <h1 className="mt-6 text-2xl font-bold text-white">{signup ? "Create your account" : "Welcome back"}</h1>
        {sp.check === "email" && (
          <p className="mt-4 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">Check your email to confirm your account.</p>
        )}
        {error && <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        <form action={signup ? signUp : signIn} className="mt-6 space-y-4">
          <input type="hidden" name="next" value={next} />
          <label className="block text-sm text-slate-300">
            Email
            <input name="email" type="email" required autoComplete="email"
              className="mt-1 w-full rounded-lg border border-white/10 bg-obsidian px-3 py-2 text-white outline-none focus:border-emerald" />
          </label>
          <label className="block text-sm text-slate-300">
            Password
            <input name="password" type="password" required minLength={8}
              autoComplete={signup ? "new-password" : "current-password"}
              className="mt-1 w-full rounded-lg border border-white/10 bg-obsidian px-3 py-2 text-white outline-none focus:border-emerald" />
          </label>
          <button className="w-full rounded-full bg-emerald px-4 py-2.5 font-medium text-obsidian transition hover:bg-emerald-dark">
            {signup ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-400">
          {signup ? "Already have an account? " : "New to Webster? "}
          <Link href={signup ? `/login?next=${next}` : `/login?mode=signup&next=${next}`} className="text-emerald hover:underline">
            {signup ? "Sign in" : "Create one"}
          </Link>
        </p>
      </div>
    </main>
  );
}
