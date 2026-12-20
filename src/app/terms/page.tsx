import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

export const metadata = { title: "Terms of service · Webster" };

// Placeholder: the final text is being drafted separately and must be reviewed before launch.
export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-6 py-20">
        <h1 className="text-4xl font-bold text-white">Terms of service</h1>
        <p className="mt-6 text-slate-400">The full terms are coming soon. These plan rules already apply.</p>
        <h2 className="mt-10 text-xl font-semibold text-white">AI requests and fair use</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-300">
          <li>Every plan includes unlimited AI agent requests under fair use: normal use for one business or agency, by people rather than scripts.</li>
          <li>Monthly website refreshes are included in every plan.</li>
          <li>If requests come in automated bursts, we may slow them down. We&apos;ll contact you before taking any other step.</li>
        </ul>
        <h2 className="mt-8 text-xl font-semibold text-white">Extra sites</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-300">
          <li>Each plan includes a number of active sites, counting your own sites and client sites you pay for: Standard 24, Advanced 48, Professional 96 and Webster Unlimited 10.</li>
          <li>On Standard, Advanced and Professional, each extra active site is $5 a month.</li>
          <li>On Webster Unlimited, extra active sites come in blocks of 10 for $25 a month per block, rounded up (11 to 20 sites is one block).</li>
          <li>Extra sites are billed monthly on top of your plan until you remove them in Billing. Changes are prorated.</li>
        </ul>
      </main>
      <SiteFooter />
    </>
  );
}
