import Link from "next/link";
import { Logo } from "@/components/Logo";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-white/5 bg-obsidian/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Logo />
        <nav className="flex items-center gap-4 text-sm text-slate-300 sm:gap-6">
          <Link href="/#how" className="hidden hover:text-white sm:inline">How it works</Link>
          <Link href="/preview" className="hidden hover:text-white sm:inline">Free preview</Link>
          <Link href="/pricing" className="hidden hover:text-white sm:inline">Pricing</Link>
          <Link href="/login" className="hover:text-white">Sign in</Link>
          <Link
            href="/pricing"
            className="rounded-full bg-emerald px-4 py-2 font-medium text-obsidian transition hover:bg-emerald-dark"
          >
            Try it free
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-white/5">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 py-8 text-sm text-slate-400 sm:flex-row">
        <Logo />
        <nav className="flex gap-4">
          <Link href="/help" className="hover:text-white">Help</Link>
          <Link href="/terms" className="hover:text-white">Terms</Link>
          <Link href="/privacy" className="hover:text-white">Privacy</Link>
          <Link href="/refunds" className="hover:text-white">Refunds</Link>
          {process.env.NEXT_PUBLIC_SUPPORT_EMAIL && (
            <a href={`mailto:${process.env.NEXT_PUBLIC_SUPPORT_EMAIL}`} className="hover:text-white">Contact</a>
          )}
        </nav>
        <p>© Webster</p>
      </div>
    </footer>
  );
}
