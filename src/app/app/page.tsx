import Link from "next/link";
import { InstallGuide } from "@/components/AppInstall";
import { Reveal } from "@/components/Reveal";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

export const metadata = {
  title: "Get the Webster app · Add it to your Home Screen",
  description: "Put Webster on your phone's Home Screen in 10 seconds. It opens full-screen like a real app and notifies you about new bookings and orders.",
};

const faqs = [
  { q: "Do I need the App Store or Google Play?", a: "No. You add Webster straight from your browser, so there's nothing to download and it's always the latest version." },
  { q: "Which iPhones get notifications?", a: "Any iPhone or iPad on iOS 16.4 or later, once Webster is on the Home Screen. Open it from the icon, go to Settings and tap Turn on notifications." },
  { q: "What do notifications tell me?", a: "Every new booking, reservation or call request, and every new store order, with who it's from and when. Tap one to open it in Webster." },
  { q: "Can I turn them off?", a: "Yes, any time, in Settings, Notifications. You'll still get an email for every booking and order." },
];

export default function GetTheApp() {
  return (
    <>
      <SiteHeader />
      <Reveal />
      <main className="mx-auto w-full max-w-6xl px-6 pb-24 pt-20">
        <div className="flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/apple-touch-icon.png" alt="Webster app icon" className="h-24 w-24 rounded-[22%] shadow-lg shadow-emerald/10 ring-1 ring-white/10" />
          <h1 className="mt-6 text-4xl font-bold text-white">Get the Webster app</h1>
          <p className="mx-auto mt-3 max-w-2xl text-lg text-slate-400">
            Add Webster to your Home Screen. It gets the Webster icon, opens full-screen with no browser bar, and pings you about new bookings and orders.
          </p>
        </div>
        <div className="mt-12">
          <InstallGuide />
        </div>
        <div className="mx-auto mt-16 max-w-3xl space-y-3">
          {faqs.map((f) => (
            <details key={f.q} className="group rounded-xl border border-white/10 bg-charcoal/60 p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-white">
                {f.q}
                <span className="text-xl text-emerald transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-slate-400">{f.a}</p>
            </details>
          ))}
        </div>
        <p className="mt-10 text-center text-slate-400">
          New to Webster? <Link href="/pricing" className="text-emerald hover:underline">See the plans</Link>
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
