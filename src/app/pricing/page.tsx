import { PricingCards } from "@/components/PricingCards";
import { Reveal } from "@/components/Reveal";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

export const metadata = { title: "Pricing · Webster" };

// Reads the signed-in session or URL on every request, so this page renders on the server each time.
export const instant = false;

export default async function PricingPage({ searchParams }: PageProps<"/pricing">) {
  const { checkout } = await searchParams;
  return (
    <>
      <SiteHeader />
      <Reveal />
      <main className="mx-auto w-full max-w-6xl px-6 py-20">
        <h1 className="text-center text-4xl font-bold text-white">Pick your plan</h1>
        <p className="mt-3 text-center text-slate-400">
          Standard starts with a 3-day free trial. Every plan includes unlimited updates while it&apos;s active.
        </p>
        {checkout === "canceled" && (
          <p className="mx-auto mt-6 max-w-md rounded-lg bg-white/5 p-3 text-center text-sm text-slate-300">
            Checkout was canceled. Nothing was charged.
          </p>
        )}
        <div className="mt-12">
          <PricingCards />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
