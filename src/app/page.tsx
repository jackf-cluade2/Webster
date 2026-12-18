import Link from "next/link";
import { PricingCards } from "@/components/PricingCards";
import { Reveal } from "@/components/Reveal";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

const steps = [
  { n: "1", title: "Tell your agent about your business", body: "A few sentences about what you sell, who you serve and how you want to look." },
  { n: "2", title: "Watch it build your site", body: "Your agent designs and codes a full site with animations, scroll effects and real copy in minutes." },
  { n: "3", title: "It stays fresh every month", body: "Each month your agent refreshes the design and content and suggests one new way to grow." },
];

const compare = [
  { label: "Cold callers", points: ["Pushy sales calls", "Template sites", "Extra fees for every change"] },
  { label: "Web developers", points: ["Thousands up front", "Weeks of back and forth", "Paid by the hour for updates"] },
  { label: "Webster", points: ["Live in minutes", "Unlimited updates included", "Monthly refresh and growth advice"], us: true },
];

const audiences = [
  { title: "Business owners", body: "Restaurants, salons, shops, trades. Get online and stay current without learning web design." },
  { title: "Brand owners", body: "Launch products and campaigns fast with pages that match your brand." },
  { title: "Web developers", body: "Run client sites at scale, white-label them, and hand ownership over for free." },
];

const faqs = [
  { q: "Do I need to know how to code?", a: "No. You describe your business and your agent does the design and code. You can ask for changes in plain words." },
  { q: "What happens each month?", a: "Your agent refreshes every active site: new design touches, updated copy, and a growth idea. You can add notes for what you want changed." },
  { q: "Can I rename my agent?", a: "Yes. Give it any name you like, as long as it's clean." },
  { q: "Can I give a site to my client?", a: "Yes. Ownership transfers are free on every plan." },
  { q: "How does the free trial work?", a: "Standard comes with a 3-day free trial. Your card is collected at sign-up and first charged on day 4. Cancel any time before then." },
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <Reveal />
      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-x-0 -top-40 h-[480px] bg-[radial-gradient(closest-side,rgba(16,185,129,0.25),transparent)]" />
          <div className="relative mx-auto max-w-4xl px-6 pb-24 pt-28 text-center">
            <p className="reveal inline-block rounded-full border border-emerald/30 bg-emerald/10 px-4 py-1 text-sm text-emerald">
              Your AI web agent
            </p>
            <h1 className="reveal mt-6 text-5xl font-bold tracking-tight text-white sm:text-6xl">
              A website that builds itself and <span className="text-emerald">never goes stale</span>.
            </h1>
            <p className="reveal mx-auto mt-6 max-w-2xl text-lg text-slate-300">
              Webster&apos;s AI agent designs and codes your business website, then refreshes it every month with new designs, fresh copy and ideas to help you grow.
            </p>
            <div className="reveal mt-10 flex flex-wrap justify-center gap-4">
              <Link href="/pricing" className="rounded-full bg-emerald px-6 py-3 font-medium text-obsidian transition hover:bg-emerald-dark">
                Start your 3-day free trial
              </Link>
              <a href="#how" className="rounded-full border border-white/15 px-6 py-3 font-medium text-white transition hover:bg-white/5">
                See how it works
              </a>
            </div>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="reveal text-center text-3xl font-bold text-white">How it works</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <div key={s.n} className="reveal rounded-2xl border border-white/10 bg-charcoal/60 p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald/15 font-semibold text-emerald">{s.n}</span>
                <h3 className="mt-4 text-lg font-semibold text-white">{s.title}</h3>
                <p className="mt-2 text-slate-400">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="reveal text-center text-3xl font-bold text-white">Why Webster</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {compare.map((c) => (
              <div
                key={c.label}
                className={`reveal rounded-2xl border p-6 ${c.us ? "border-emerald bg-charcoal" : "border-white/10 bg-charcoal/40"}`}
              >
                <h3 className={`text-lg font-semibold ${c.us ? "text-emerald" : "text-white"}`}>{c.label}</h3>
                <ul className="mt-4 space-y-2 text-slate-300">
                  {c.points.map((p) => (
                    <li key={p} className="flex gap-2">
                      <span className={c.us ? "text-emerald" : "text-slate-500"}>{c.us ? "✓" : "✕"}</span>
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="reveal text-center text-3xl font-bold text-white">Who it&apos;s for</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {audiences.map((a) => (
              <div key={a.title} className="reveal rounded-2xl border border-white/10 bg-charcoal/60 p-6">
                <h3 className="text-lg font-semibold text-white">{a.title}</h3>
                <p className="mt-2 text-slate-400">{a.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="pricing" className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="reveal text-center text-3xl font-bold text-white">Pricing</h2>
          <p className="reveal mt-3 text-center text-slate-400">Every plan includes unlimited updates while it&apos;s active.</p>
          <div className="mt-12">
            <PricingCards />
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-6 py-20">
          <h2 className="reveal text-center text-3xl font-bold text-white">Questions</h2>
          <div className="mt-10 space-y-3">
            {faqs.map((f) => (
              <details key={f.q} className="reveal group rounded-xl border border-white/10 bg-charcoal/60 p-5">
                <summary className="cursor-pointer list-none font-medium text-white">
                  {f.q}
                  <span className="float-right text-emerald transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-slate-400">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-6 pb-28 pt-10 text-center">
          <div className="reveal rounded-3xl border border-emerald/30 bg-charcoal p-12">
            <h2 className="text-3xl font-bold text-white">Ready for a site that keeps up with you?</h2>
            <Link href="/pricing" className="mt-8 inline-block rounded-full bg-emerald px-6 py-3 font-medium text-obsidian transition hover:bg-emerald-dark">
              Start your free trial
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
