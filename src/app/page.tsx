import Link from "next/link";
import { SKILLS } from "@/lib/team";
import { PricingCards } from "@/components/PricingCards";
import { Reveal } from "@/components/Reveal";
import { InstallGuide } from "@/components/AppInstall";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

const steps = [
  {
    n: "1",
    title: "Describe your business",
    body: "Answer a few simple questions: what you sell, who your customers are and the look you like. It takes about two minutes.",
  },
  {
    n: "2",
    title: "Get a finished website",
    body: "Your AI agent designs the pages, writes the text and adds smooth animations. Look it over, ask for changes in plain words, then share your link.",
  },
  {
    n: "3",
    title: "It stays up to date",
    body: "Every month your agent prepares a refreshed design and wording, plus one idea to bring in more customers. Nothing goes live until you approve it.",
  },
];

const features = [
  { title: "Looks professional on every screen", body: "Modern layouts, clean type and animations that work on phones, tablets and computers." },
  { title: "Written for your business", body: "Real wording about what you offer, not filler text. You can change anything you like." },
  { title: "Monthly refresh included", body: "A fresh design and updated wording every month, so customers never land on a stale site." },
  { title: "Changes in plain words", body: "Type \"add our new holiday hours\" or \"make it feel warmer\" and your agent does the rest." },
  { title: "Use your own domain", body: "Connect a name like yourbusiness.com on Advanced plans and up." },
  { title: "Nothing is ever lost", body: "Every version is saved. Restore an earlier one with a single click." },
  { title: "Your photos, as many pages as you need", body: "Upload your own pictures and logo, and add About, Services, Gallery, Contact and FAQ pages in one click." },
  { title: "Sell and take bookings", body: "An online store with payments straight to your bank, and appointment booking with email confirmations. Professional and up." },
  { title: "A brand-new look every quarter", body: "On Professional and Webster Unlimited your agent redesigns your site every 3 months. You approve it first." },
];

const audiences = [
  {
    title: "Business owners",
    body: "Restaurants, salons, shops, trades and services. Get a website you're proud of without hiring anyone or learning web design.",
    points: ["Ready the same day", "No technical skills needed", "Updates included in your plan"],
  },
  {
    title: "Web developers and agencies",
    body: "Build and run websites for your clients at a fraction of the time. Hand a finished site to a client whenever you're ready.",
    points: [
      "Webster Unlimited: 10 sites included, then $25 a month per 10 more",
      "Monthly results reports for every client, under your agency's name",
      "Most required for agencies, including store and cold-calling agencies",
      "Free AI previews of any website to win clients",
      "Keep access after handover and check in monthly",
      "You or your client pays: your choice",
    ],
  },
  {
    title: "Brand owners",
    body: "Launch products, campaigns and seasonal pages quickly, with pages that stay in step with your brand.",
    points: ["Fast launches", "Consistent look across sites", "Fresh pages every month"],
  },
];

const compare = [
  { label: "Typical website agencies", points: ["Sales calls and long contracts", "Often reuse the same template", "Extra fees for most changes"] },
  { label: "Hiring a web developer", points: ["Large cost up front", "Weeks of back and forth", "Updates usually billed by the hour"] },
  { label: "Webster", points: ["A finished site in minutes", "Unlimited updates while your plan is active", "A monthly refresh and growth ideas"], us: true },
];

const faqs = [
  {
    q: "Do I need any technical skills?",
    a: "No. You describe your business in everyday words and your agent handles the design and code. If you can write an email, you can run your website.",
  },
  {
    q: "What happens each month?",
    a: "Your agent prepares a refresh of each active site: design touches, updated wording and one idea to help you grow. We email you when it is ready, and nothing goes live until you approve it. You can restore any earlier version at any time.",
  },
  {
    q: "Is the content written by AI?",
    a: "Yes. Your agent writes the first draft from what you tell it. Always check details like prices, opening hours and contact information before sharing your site. You can change any wording.",
  },
  {
    q: "Who owns my website?",
    a: "You do. The words and pictures you provide stay yours. You can also hand any site to a client for free, and it moves into their own Webster account.",
  },
  {
    q: "How does the free trial work?",
    a: "Standard comes with a 3-day free trial. We ask for a card when you sign up and charge $36 on day 4, then every month until you cancel. Cancel any time from your dashboard before day 4 and you won't be charged.",
  },
  {
    q: "Do the 6-month and yearly plans renew automatically?",
    a: "No. Advanced, Professional and Unlimited are single payments. When the period ends you choose whether to buy again.",
  },
  {
    q: "Can I rename my AI agent?",
    a: "Yes. Give it any name you like, as long as it's respectful.",
  },
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <Reveal />
      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-x-0 -top-40 h-[480px] bg-[radial-gradient(closest-side,rgba(16,185,129,0.25),transparent)]" />
          <div className="relative mx-auto max-w-4xl px-6 pb-14 pt-16 sm:pb-24 sm:pt-28 text-center">
            <p className="inline-block rounded-full border border-emerald/30 bg-emerald/10 px-4 py-1 text-sm text-emerald">
              Business websites, built and updated by AI
            </p>
            <h1 className="mt-6 text-[1.9rem] leading-tight font-bold tracking-tight sm:leading-none text-white sm:text-6xl">
              A professional website in minutes. <span className="text-emerald">Fresh every month.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-300">
              Tell Webster about your business. Your AI agent designs, writes and publishes your website, then keeps it up to date every month, so you can get back to running your business.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-2 max-sm:text-xs sm:gap-4">
              <Link href="/pricing" className="rounded-full bg-emerald px-4 py-3 font-medium text-obsidian sm:px-6 transition hover:bg-emerald-dark">
                Try it free for 3 days
              </Link>
              <Link href="/preview" className="rounded-full border border-white/15 px-4 py-3 font-medium sm:px-6 text-white transition hover:bg-white/5">
                Free preview of your website
              </Link>
            </div>
            <p className="mt-4 text-sm text-slate-500">No design or coding skills needed. Cancel before day 4 and pay nothing.</p>
          </div>
        </section>

        <section id="example" className="mx-auto max-w-6xl scroll-mt-20 px-6 pb-8">
          <p className="reveal text-center text-sm font-medium uppercase tracking-widest text-emerald">Example</p>
          <h2 className="reveal mt-2 text-center text-3xl font-bold text-white">This is the kind of site your agent builds</h2>
          <p className="reveal mx-auto mt-3 max-w-2xl text-center text-slate-400">
            Modern design, smooth scroll animations and a layout that works on every phone. Scroll inside it. Every business gets its own design, words and colors.
          </p>
          <div className="reveal mt-10 overflow-hidden rounded-2xl border border-white/10 bg-charcoal shadow-[0_30px_80px_-30px] shadow-emerald/30">
            <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
              <span className="h-3 w-3 rounded-full bg-white/15" />
              <span className="h-3 w-3 rounded-full bg-white/15" />
              <span className="h-3 w-3 rounded-full bg-white/15" />
              <span className="ml-3 truncate rounded-md bg-obsidian px-3 py-1 text-xs text-slate-400">rosasbakery.com</span>
            </div>
            <iframe title="Example website built by Webster" src="/examples/bakery.html" sandbox="allow-scripts" loading="lazy" className="h-[560px] w-full bg-white" />
          </div>
          <p className="mt-3 text-center text-xs text-slate-500">Example for a made-up bakery. Details in [brackets] are filled in by the owner.</p>
        </section>

        <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-12 sm:py-20">
          <p className="reveal text-center text-sm font-medium uppercase tracking-widest text-emerald">How it works</p>
          <h2 className="reveal mt-2 text-center text-3xl font-bold text-white">From idea to live website in three steps</h2>
          <div className="mt-8 grid sm:mt-12 gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <div key={s.n} className="reveal rounded-2xl border border-white/10 bg-charcoal/60 p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald/15 font-semibold text-emerald">{s.n}</span>
                <h3 className="mt-4 text-lg font-semibold text-white">{s.title}</h3>
                <p className="mt-2 text-slate-400">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-12 sm:py-20">
          <p className="reveal text-center text-sm font-medium uppercase tracking-widest text-emerald">What you get</p>
          <h2 className="reveal mt-2 text-center text-3xl font-bold text-white">Everything your website needs, handled for you</h2>
          <div className="mt-8 grid sm:mt-12 grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="reveal rounded-2xl border border-white/10 bg-charcoal/40 p-4 sm:p-6">
                <h3 className="font-semibold text-white">{f.title}</h3>
                <p className="mt-2 text-slate-400 max-sm:text-sm">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-12 sm:py-20">
          <p className="reveal text-center text-sm font-medium uppercase tracking-widest text-emerald">One agent, every skill</p>
          <h2 className="reveal mt-2 text-center text-3xl font-bold text-white">Your agent does more than websites</h2>
          <p className="reveal mx-auto mt-3 max-w-2xl text-center text-slate-400">
            Name your agent anything you like. Ask it for ads, a video script or this month&apos;s posts, and it switches to the right skill on its own. You get work you can copy and use.
          </p>
          <div className="mt-8 grid sm:mt-12 grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-5">
            {SKILLS.map((s) => (
              <div key={s.id} className="reveal rounded-2xl border border-white/10 bg-charcoal/40 p-5">
                <h3 className="font-semibold text-white">{s.label}</h3>
                <p className="mt-2 text-sm text-slate-400">{s.tagline}</p>
              </div>
            ))}
          </div>
          <p className="reveal mt-4 text-center text-xs text-slate-500">Your agent is an AI. Always check facts and offers before you publish.</p>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-12 sm:py-20">
          <p className="reveal text-center text-sm font-medium uppercase tracking-widest text-emerald">Who it&apos;s for</p>
          <h2 className="reveal mt-2 text-center text-3xl font-bold text-white">Run your own website, or your clients&apos;</h2>
          <div className="mt-8 grid sm:mt-12 gap-6 md:grid-cols-3">
            {audiences.map((a) => (
              <div key={a.title} className="reveal flex flex-col rounded-2xl border border-white/10 bg-charcoal/60 p-6">
                <h3 className="text-lg font-semibold text-white">{a.title}</h3>
                <p className="mt-2 text-slate-400">{a.body}</p>
                <ul className="mt-4 space-y-1.5 text-sm text-slate-300">
                  {a.points.map((p) => (
                    <li key={p} className="flex gap-2">
                      <span className="text-emerald">✓</span>
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-12 sm:py-20">
          <p className="reveal text-center text-sm font-medium uppercase tracking-widest text-emerald">Why Webster</p>
          <h2 className="reveal mt-2 text-center text-3xl font-bold text-white">A better way to get a website</h2>
          <div className="mt-8 grid sm:mt-12 gap-6 md:grid-cols-3">
            {compare.map((c) => (
              <div
                key={c.label}
                className={`reveal rounded-2xl border p-6 ${c.us ? "border-emerald bg-charcoal" : "border-white/10 bg-charcoal/40"}`}
              >
                <h3 className={`text-lg font-semibold ${c.us ? "text-emerald" : "text-white"}`}>{c.label}</h3>
                <ul className="mt-4 space-y-2 text-slate-300">
                  {c.points.map((p) => (
                    <li key={p} className="flex gap-2">
                      <span className={c.us ? "text-emerald" : "text-slate-500"}>{c.us ? "✓" : "–"}</span>
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section id="app" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-12 sm:py-20">
          <div className="reveal flex flex-col items-center text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/apple-touch-icon.png" alt="Webster app icon" className="h-20 w-20 rounded-[22%] shadow-lg shadow-emerald/10 ring-1 ring-white/10" />
            <p className="mt-6 text-sm font-medium uppercase tracking-widest text-emerald">The Webster app</p>
            <h2 className="mt-2 text-3xl font-bold text-white">Your business in your pocket. No app store needed.</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">
              Add Webster to your Home Screen in 10 seconds. It gets the Webster icon, opens full-screen like a real app, and pings you the moment someone books or buys. Free with every plan.
            </p>
          </div>
          <div className="mt-12">
            <InstallGuide />
          </div>
        </section>

        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-12 sm:py-20">
          <p className="reveal text-center text-sm font-medium uppercase tracking-widest text-emerald">Pricing</p>
          <h2 className="reveal mt-2 text-center text-3xl font-bold text-white">Simple plans, no surprises</h2>
          <p className="reveal mt-3 text-center text-slate-400">Every plan includes unlimited updates while it&apos;s active.</p>
          <div className="mt-12">
            <PricingCards />
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-6 py-12 sm:py-20">
          <h2 className="reveal text-center text-3xl font-bold text-white">Common questions</h2>
          <div className="mt-10 space-y-3">
            {faqs.map((f) => (
              <details key={f.q} className="reveal group rounded-xl border border-white/10 bg-charcoal/60 p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-white">
                  {f.q}
                  <span className="text-xl text-emerald transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-slate-400">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-6 pb-28 pt-10 text-center">
          <div className="reveal rounded-3xl border border-emerald/30 bg-charcoal p-12">
            <h2 className="text-3xl font-bold text-white">Your next customer is looking you up right now</h2>
            <p className="mx-auto mt-3 max-w-xl text-slate-400">Give them a website that shows your business at its best, and let your agent keep it that way.</p>
            <Link href="/pricing" className="mt-8 inline-block rounded-full bg-emerald px-4 py-3 font-medium text-obsidian sm:px-6 transition hover:bg-emerald-dark">
              Try it free for 3 days
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
