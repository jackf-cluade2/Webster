"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Logo } from "@/components/Logo";

/** Shown instead of a blank page when something breaks. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center px-6 py-24 text-center">
      <Logo />
      <h1 className="mt-8 text-3xl font-bold text-white">Something went wrong on our side</h1>
      <p className="mt-3 text-slate-400">Your websites are safe and still online. Try again, and if it keeps happening, tell us in the help center.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="rounded-full bg-emerald px-5 py-2 font-medium text-obsidian transition hover:bg-emerald-dark">Try again</button>
        <Link href="/help" className="rounded-full border border-white/15 px-5 py-2 text-white transition hover:bg-white/5">Help center</Link>
      </div>
      {error.digest && <p className="mt-6 text-xs text-slate-500">Reference: {error.digest}</p>}
    </main>
  );
}
