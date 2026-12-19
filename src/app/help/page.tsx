import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { HELP_TOPICS } from "@/lib/help";
import { HelpSearch } from "./HelpSearch";
import { contactSupport } from "./actions";

export const metadata = { title: "Help center · Webster" };

// Reads ?sent and ?error after the contact form.
export const instant = false;

const field = "mt-1 w-full rounded-lg border border-white/10 bg-obsidian px-3 py-2 text-white outline-none focus:border-emerald";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

export default async function HelpPage({ searchParams }: PageProps<"/help">) {
  const sp = await searchParams;
  const error = str(sp.error);
  const sent = str(sp.sent);
  const support = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl px-6 py-16">
        <p className="text-sm font-medium uppercase tracking-widest text-emerald">Help center</p>
        <h1 className="mt-2 text-4xl font-bold text-white">How can we help?</h1>
        <p className="mt-3 max-w-2xl text-slate-400">Quick answers about your websites, your AI agent, clients and billing.</p>
        <div className="mt-8">
          <HelpSearch topics={HELP_TOPICS} />
        </div>

        <section id="contact" className="mt-16 scroll-mt-24 rounded-2xl border border-white/10 bg-charcoal/60 p-6 md:p-8">
          <h2 className="text-2xl font-semibold text-white">Still need help?</h2>
          <p className="mt-2 text-slate-400">Send us a message and a real person will reply by email, usually within 1 business day.</p>
          {sent && <p role="status" className="mt-4 rounded-lg bg-emerald/10 p-3 text-sm text-emerald">Thanks! Your message is on its way. We&apos;ll reply by email.</p>}
          {error && <p role="alert" className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
          <form action={contactSupport} className="mt-6 grid gap-4 md:grid-cols-2">
            <label className="block text-sm text-slate-300">
              Your email
              <input name="email" type="email" autoComplete="email" placeholder="Not needed if you're signed in" className={field} />
            </label>
            <label className="block text-sm text-slate-300">
              Topic
              <select name="topic" className={field} defaultValue="Websites">
                {["Websites", "AI agent", "Clients and handovers", "Billing", "Account", "Other"].map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label className="block text-sm text-slate-300 md:col-span-2">
              How can we help?
              <textarea name="message" required rows={5} maxLength={4000} className={field} />
            </label>
            <div className="flex flex-wrap items-center gap-4 md:col-span-2">
              <SubmitButton pendingText="Sending…" className="rounded-full bg-emerald px-5 py-2 font-medium text-obsidian transition hover:bg-emerald-dark">Send message</SubmitButton>
              {support && <a href={`mailto:${support}`} className="text-sm text-slate-400 hover:text-white">Or email {support}</a>}
            </div>
          </form>
          <p className="mt-6 text-xs text-slate-500">
            Policies: <Link href="/terms" className="hover:text-white">Terms</Link> · <Link href="/privacy" className="hover:text-white">Privacy</Link> ·{" "}
            <Link href="/refunds" className="hover:text-white">Refunds</Link>
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
