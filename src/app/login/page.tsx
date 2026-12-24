import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SubmitButton } from "@/components/SubmitButton";
import { requestPasswordReset, signIn, signUp } from "./actions";

export const metadata = { title: "Sign in · Webster" };

const field =
  "mt-1 w-full rounded-lg border border-white/10 bg-obsidian px-3 py-2 text-white outline-none focus:border-emerald";
const button = "w-full rounded-full bg-emerald px-4 py-2.5 font-medium text-obsidian transition hover:bg-emerald-dark";

// Reads the URL on every request, so this page renders on the server each time.
export const instant = false;

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const mode = sp.mode === "signup" ? "signup" : sp.mode === "reset" ? "reset" : "signin";
  const next = typeof sp.next === "string" ? sp.next : "/dashboard";
  const error = typeof sp.error === "string" ? sp.error : null;
  const q = (m?: string) => `/login?${m ? `mode=${m}&` : ""}next=${encodeURIComponent(next)}`;

  const heading = {
    signin: "Welcome back",
    signup: "Create your Webster account",
    reset: "Reset your password",
  }[mode];

  return (
    <main className="flex flex-1 items-center justify-center px-6 py-20">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-charcoal/60 p-8">
        <Logo />
        <h1 className="mt-6 text-2xl font-bold text-white">{heading}</h1>
        {mode === "signup" && <p className="mt-1 text-sm text-slate-400">It takes less than a minute.</p>}

        {sp.check === "email" && (
          <p className="mt-4 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">
            Almost done. We sent you an email: click the link inside to confirm your account.
          </p>
        )}
        {sp.check === "link" && (
          <p className="mt-4 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">
            If you just confirmed your email, you&apos;re ready: sign in below. If that doesn&apos;t work, the link has expired, so create your account again to get a new one.
          </p>
        )}
        {sp.check === "deleted" && (
          <p role="status" className="mt-4 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">Your account is deleted, and you won&apos;t be charged again.</p>
        )}
        {sp.check === "reset" && (
          <p className="mt-4 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">
            If that email has a Webster account, a reset link is on its way.
          </p>
        )}
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}

        {mode === "reset" ? (
          <form action={requestPasswordReset} className="mt-6 space-y-4">
            <label className="block text-sm text-slate-300">
              Email
              <input name="email" type="email" required autoComplete="email" className={field} />
            </label>
            <SubmitButton pendingText="Sending…" className={button}>Send reset link</SubmitButton>
          </form>
        ) : (
          <form action={mode === "signup" ? signUp : signIn} className="mt-6 space-y-4">
            <input type="hidden" name="next" value={next} />
            {mode === "signup" && (
              <label className="block text-sm text-slate-300">
                Your name
                <input name="full_name" required maxLength={60} autoComplete="name" className={field} />
              </label>
            )}
            <label className="block text-sm text-slate-300">
              Email
              <input name="email" type="email" required autoComplete="email" className={field} />
            </label>
            <label className="block text-sm text-slate-300">
              Password
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                className={field}
              />
              {mode === "signup" && <span className="mt-1 block text-xs text-slate-500">At least 8 characters.</span>}
            </label>
            {mode === "signup" && (
              <label className="flex items-start gap-2 text-sm text-slate-400">
                <input name="agree" type="checkbox" required className="mt-1 shrink-0 self-start accent-emerald" />
                <span>
                  I agree to the{" "}
                  <Link href="/terms" target="_blank" className="text-emerald hover:underline">Terms of Service</Link> and{" "}
                  <Link href="/privacy" target="_blank" className="text-emerald hover:underline">Privacy Policy</Link>.
                </span>
              </label>
            )}
            <SubmitButton pendingText={mode === "signup" ? "Creating account…" : "Signing in…"} className={button}>
              {mode === "signup" ? "Create account" : "Sign in"}
            </SubmitButton>
            {mode === "signin" && (
              <Link href={q("reset")} className="block text-center text-sm text-slate-400 hover:text-white">
                Forgot your password?
              </Link>
            )}
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-400">
          {mode === "signup" ? "Already have an account? " : "New to Webster? "}
          <Link href={mode === "signup" ? q() : q("signup")} className="text-emerald hover:underline">
            {mode === "signup" ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </div>
    </main>
  );
}
