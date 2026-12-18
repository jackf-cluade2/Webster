import { connection } from "next/server";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { acceptTransfer } from "./actions";

export const metadata = { title: "Accept site · Webster" };

// Reads the signed-in session or URL on every request, so this page renders on the server each time.
export const instant = false;

export default async function TransferPage({ params, searchParams }: PageProps<"/transfer/[token]">) {
  await connection(); // per-request page: wait for the request before reading session data
  const { token } = await params;
  const { error } = await searchParams;
  const { data: t } = await createServiceClient()
    .from("site_transfers")
    .select("to_email, status, sites(name)")
    .eq("token", token)
    .maybeSingle();
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();

  const siteName = (t?.sites as unknown as { name: string } | null)?.name ?? "this site";

  return (
    <main className="flex flex-1 items-center justify-center px-6 py-20">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-charcoal/60 p-8">
        <Logo />
        {!t || t.status !== "pending" || error === "expired" ? (
          <p className="mt-6 text-slate-300">This transfer link is no longer valid. Ask the sender for a new one.</p>
        ) : (
          <>
            <h1 className="mt-6 text-2xl font-bold text-white">Take ownership of {siteName}</h1>
            <p className="mt-2 text-slate-400">It&apos;s free. The site moves into your Webster account.</p>
            {error === "email" && (
              <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">
                Sign in with {t.to_email} to accept this site.
              </p>
            )}
            {user ? (
              <form action={acceptTransfer} className="mt-6">
                <input type="hidden" name="token" value={token} />
                <button className="w-full rounded-full bg-emerald px-4 py-2.5 font-medium text-obsidian hover:bg-emerald-dark">
                  Accept site
                </button>
              </form>
            ) : (
              <Link href={`/login?mode=signup&next=/transfer/${token}`}
                className="mt-6 block rounded-full bg-emerald px-4 py-2.5 text-center font-medium text-obsidian hover:bg-emerald-dark">
                Sign in or create an account to accept
              </Link>
            )}
          </>
        )}
      </div>
    </main>
  );
}
