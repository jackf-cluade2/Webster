import { connection } from "next/server";
import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { SiteHeader } from "@/components/SiteHeader";
import { SubmitButton } from "@/components/SubmitButton";
import { createServiceClient } from "@/lib/supabase/server";
import { claimPreview } from "../actions";

// Previews are private links: keep them out of search engines.
export const metadata = { title: "Your website preview · Webster", robots: { index: false, follow: false } };
export const instant = false;

export default async function PreviewResult({ params, searchParams }: PageProps<"/preview/[token]">) {
  await connection();
  const { token } = await params;
  const { error } = await searchParams;
  const { data: p } = await createServiceClient()
    .from("previews")
    .select("token, source_url, business_name, html, status, created_at")
    .eq("token", token)
    .maybeSingle();
  const link = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/preview/${token}`;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        {!p?.html ? (
          <div className="py-20 text-center">
            <h1 className="text-2xl font-bold text-white">This preview isn&apos;t available</h1>
            <p className="mt-2 text-slate-400">It may have expired. Previews are kept for 30 days.</p>
            <Link href="/preview" className="mt-6 inline-block rounded-full bg-emerald px-6 py-2.5 font-medium text-obsidian">Make a new preview</Link>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm uppercase tracking-widest text-emerald">Free AI preview</p>
                <h1 className="mt-1 text-3xl font-bold text-white">{p.business_name || "Your new website"}</h1>
                <p className="mt-1 text-sm text-slate-400">
                  Rebuilt by Webster AI from <span className="text-slate-300">{p.source_url}</span>. Not published anywhere.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <CopyButton text={link} label="Copy link to share" />
                <form action={claimPreview}>
                  <input type="hidden" name="token" value={token} />
                  <SubmitButton pendingText="Setting it up…" className="rounded-full bg-emerald px-6 py-2.5 font-medium text-obsidian hover:bg-emerald-dark">
                    Make this my website
                  </SubmitButton>
                </form>
              </div>
            </div>
            {typeof error === "string" && <p role="alert" className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
            <div className="mt-6 overflow-hidden rounded-xl border border-white/10 bg-white">
              {/* No allow-same-origin: the preview can't touch Webster's cookies. */}
              <iframe title="Website preview" srcDoc={p.html} sandbox="allow-scripts" className="h-[75vh] w-full" />
            </div>
            <p className="mt-3 text-center text-xs text-slate-500">
              Written by AI from the public website. Check names, prices, hours and contact details before using it. Text in [brackets] is a placeholder.
            </p>
          </>
        )}
      </main>
    </>
  );
}
