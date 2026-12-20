import { PricingCards } from "@/components/PricingCards";
import { Reveal } from "@/components/Reveal";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

export const metadata = { title: "Pricing · Webster" };

// Reads the signed-in session or URL on every request, so this page renders on the server each time.
export const instant = false;

export default async function PricingPage({ searchParams }: PageProps<"/pricing">) {
  const { checkout, claim } = await searchParams;
  const claimToken = typeof claim === "string" && /^[\w-]{8,64}$/.test(claim) ? claim : null;
  return (
    <>
      <SiteHeader />
      <Reveal />
      <main className="mx-auto w-full max-w-6xl px-6 py-20">
        <h1 className="text-center text-4xl font-bold text-white">Choose the plan that fits</h1>
        <p className="mx-auto mt-3 max-w-2xl text-center text-slate-400">
          Try Standard free for 3 days, or pay once for 6 or 12 months. Every plan includes unlimited updates and a monthly refresh while it&apos;s active.
        </p>
        {checkout === "canceled" && (
          <p className="mx-auto mt-6 max-w-md rounded-lg bg-white/5 p-3 text-center text-sm text-slate-300">
            Checkout was canceled and you weren&apos;t charged. Pick a plan whenever you&apos;re ready.
          </p>
        )}
        {claimToken && (
          <p className="mx-auto mt-6 max-w-xl rounded-lg border border-emerald/30 bg-emerald/10 p-3 text-center text-sm text-emerald">
            Pick a plan to claim your new website. Right after checkout, we&apos;ll bring you back to it so you can add it to your sites.
          </p>
        )}
        <p className="mx-auto mt-4 max-w-2xl text-center text-sm text-slate-400">
          Need more from your AI agent? Add 50 requests for $15 on any plan. Monthly refreshes never count against your requests.
        </p>
        <div className="mt-12">
          <PricingCards claim={claimToken} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
