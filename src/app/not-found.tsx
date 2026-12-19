import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

export const metadata = { title: "Page not found · Webster" };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <p className="text-sm font-medium uppercase tracking-widest text-emerald">404</p>
        <h1 className="mt-2 text-4xl font-bold text-white">We couldn&apos;t find that page</h1>
        <p className="mt-3 text-slate-400">
          The link may be old, or the page may have moved. If you were opening a website, it may have been handed to someone else or taken offline.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/dashboard" className="rounded-full bg-emerald px-5 py-2 font-medium text-obsidian transition hover:bg-emerald-dark">Go to my sites</Link>
          <Link href="/help" className="rounded-full border border-white/15 px-5 py-2 text-white transition hover:bg-white/5">Help center</Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
