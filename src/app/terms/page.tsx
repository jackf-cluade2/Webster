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
          <li>Each plan includes a number of AI agent requests a month: Standard 10, Advanced 50, Professional 125 and Webster Unlimited 350 (fair use). They reset on the 1st of each month.</li>
          <li>Monthly website refreshes are included in every plan and never count against AI requests.</li>
          <li>Any plan can add 50 extra AI requests for $15, paid once. Extra requests are used after the monthly ones and stay available while you have a plan.</li>
          <li>We may limit automated or abusive use that goes well beyond normal use of one business or agency.</li>
        </ul>
        <h2 className="mt-8 text-xl font-semibold text-white">Sites on Webster Unlimited</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-300">
          <li>Webster Unlimited includes 10 active sites, counting your own sites and client sites you pay for.</li>
          <li>Each extra active site is $5 a month, billed monthly on top of your plan until you remove it in Billing. Changes are prorated.</li>
        </ul>
      </main>
      <SiteFooter />
    </>
  );
}
