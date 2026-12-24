import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { createPreview } from "./actions";

export const metadata = { title: "Free AI website preview · Webster", robots: { index: true } };

// Building a preview reads the old site and writes a new one, which can take a couple of minutes.
export const maxDuration = 800;
export const instant = false;

export default async function PreviewPage({ searchParams }: PageProps<"/preview">) {
  const { error } = await searchParams;
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-6 py-20" id="preview">
        <p className="text-sm uppercase tracking-widest text-emerald">Free, no account needed</p>
        <h1 className="mt-3 text-4xl font-bold text-white">See your website, rebuilt by AI</h1>
        <p className="mt-3 text-lg text-slate-400">
          Type in any business&apos;s web address. Webster reads the current site and builds a fresh, modern version with the same details, in about two minutes.
        </p>
        {typeof error === "string" && (
          <p role="alert" className="mt-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>
        )}
        <form action={createPreview} className="mt-8 flex flex-wrap gap-2 sm:flex-nowrap sm:gap-3">
          <label className="sr-only" htmlFor="url">Website address</label>
          <input
            id="url"
            name="url"
            required
            placeholder="rosasbakery.com"
            className="min-w-40 flex-1 rounded-full border border-white/10 bg-obsidian px-4 sm:px-5 py-3 text-white outline-none focus:border-emerald"
          />
          <SubmitButton pendingText="Building your preview… (about 2 minutes)" className="rounded-full bg-emerald px-4 py-3 max-sm:text-sm sm:px-6 font-medium text-obsidian hover:bg-emerald-dark">
            Build my free preview
          </SubmitButton>
        </form>
        <ul className="mt-8 space-y-2 text-sm text-slate-400">
          <li>✓ Uses only what&apos;s already on the public website: name, services, hours and contact details</li>
          <li>✓ Private link, not published anywhere. Deleted after 30 days unless someone keeps it</li>
          <li>✓ Like it? Make it your real website in one click</li>
        </ul>
        <p className="mt-8 text-xs text-slate-500">
          Agencies: use previews to show a business what their site could look like before you call. Built by AI; check the details before sharing.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
