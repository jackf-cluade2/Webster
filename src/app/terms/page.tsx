import { SiteFooter, SiteHeader } from "@/components/SiteHeader";

export const metadata = { title: "Terms of service · Webster" };

// Placeholder: the final text is being drafted separately and must be reviewed before launch.
export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-6 py-20">
        <h1 className="text-4xl font-bold text-white">Terms of service</h1>
        <p className="mt-6 text-slate-400">Coming soon.</p>
      </main>
      <SiteFooter />
    </>
  );
}
