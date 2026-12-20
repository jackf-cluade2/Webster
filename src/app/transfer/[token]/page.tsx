import { homeHtml } from "@/lib/pages";
import { connection } from "next/server";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SubmitButton } from "@/components/SubmitButton";
import { isExpired } from "@/lib/transfers";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { acceptTransfer, declineTransfer } from "./actions";

export const metadata = { title: "Accept your website · Webster" };

// Reads the signed-in session on every request.
export const instant = false;

const fmt = (d: string) => new Date(d).toLocaleDateString("en-US", { dateStyle: "long" });

export default async function TransferPage({ params, searchParams }: PageProps<"/transfer/[token]">) {
  await connection(); // per-request page: wait for the request before reading session data
  const { token } = await params;
  const { error, declined } = await searchParams;
  const db = createServiceClient();
  const { data: t } = await db
    .from("site_transfers")
    .select("to_email, status, expires_at, message, site_name, from_owner, keep_access, billing, sites(html, custom_domain)")
    .eq("token", token)
    .maybeSingle();
  const { data: sender } = t ? await db.from("profiles").select("email").eq("id", t.from_owner).single() : { data: null };
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();

  const site = t?.sites as unknown as { html: string | null; custom_domain: string | null } | null;
  const valid = t && t.status === "pending" && !isExpired(t) && error !== "expired";
  const wrongEmail = user && t && (user.email ?? "").toLowerCase() !== t.to_email.toLowerCase();

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
      <Logo />
      {declined ? (
        <p className="mt-10 text-slate-300">You declined this website. We&apos;ve let the sender know. You can close this page.</p>
      ) : !valid ? (
        <p className="mt-10 text-slate-300">
          This link is no longer active. It may have expired, been canceled, or already been accepted. Ask the sender to resend it.
        </p>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <p className="text-sm uppercase tracking-widest text-emerald">Website handover</p>
            <h1 className="mt-2 text-3xl font-bold text-white">{t.site_name} is ready for you</h1>
            <p className="mt-3 text-slate-400">
              {sender?.email ?? "Your web designer"} is handing this website over to you. It&apos;s free, and it stays online the whole time.
            </p>
            {t.message && (
              <blockquote className="mt-4 border-l-2 border-emerald pl-3 text-slate-300">&ldquo;{t.message}&rdquo;</blockquote>
            )}
            <ul className="mt-6 space-y-2 text-sm text-slate-300">
              <li className="flex gap-2"><span className="text-emerald">✓</span>All pages, exactly as they are now</li>
              <li className="flex gap-2"><span className="text-emerald">✓</span>The full version history</li>
              {site?.custom_domain && <li className="flex gap-2"><span className="text-emerald">✓</span>The domain {site.custom_domain}</li>}
              <li className="flex gap-2"><span className="text-emerald">✓</span>No downtime and no cost to accept</li>
              {t.billing === "sender" && (
                <li className="flex gap-2"><span className="text-emerald">✓</span>{sender?.email ?? "The sender"} keeps paying for it, so there&apos;s nothing for you to pay</li>
              )}
            </ul>
            {t.keep_access && (
              <p className="mt-4 rounded-lg border border-white/10 bg-white/5 p-3 text-sm text-slate-300">
                {sender?.email ?? "The sender"} will keep access so they can keep updating the site and checking in with you. You&apos;re the owner: you can remove their access any time from the site&apos;s page.
              </p>
            )}
            <p className="mt-4 text-xs text-slate-500">
              {t.billing === "sender"
                ? "Your AI agent keeps working on your site while they pay for it. Your site stays online either way."
                : "To ask your AI agent for changes later, you'll need a Webster plan. Your site stays online either way."} This invitation is for {t.to_email} and expires on {fmt(t.expires_at)}.
            </p>

            {error === "email" || wrongEmail ? (
              <p role="alert" className="mt-6 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">
                You&apos;re signed in as {user?.email}. Sign in with {t.to_email} to accept this website.
              </p>
            ) : null}

            {user && !wrongEmail ? (
              <div className="mt-6 flex flex-wrap gap-3">
                <form action={acceptTransfer}>
                  <input type="hidden" name="token" value={token} />
                  <SubmitButton pendingText="Moving your website…" className="rounded-full bg-emerald px-6 py-2.5 font-medium text-obsidian hover:bg-emerald-dark">
                    Accept website
                  </SubmitButton>
                </form>
                <form action={declineTransfer}>
                  <input type="hidden" name="token" value={token} />
                  <SubmitButton pendingText="Declining…" className="rounded-full border border-white/15 px-6 py-2.5 text-white hover:bg-white/5">
                    Decline
                  </SubmitButton>
                </form>
              </div>
            ) : (
              <div className="mt-6 space-y-3">
                <Link
                  href={`/login?mode=signup&next=/transfer/${token}`}
                  className="block rounded-full bg-emerald px-6 py-2.5 text-center font-medium text-obsidian hover:bg-emerald-dark"
                >
                  Create a free account to accept
                </Link>
                <Link href={`/login?next=/transfer/${token}`} className="block text-center text-sm text-slate-400 hover:text-white">
                  I already have an account
                </Link>
              </div>
            )}
          </div>
          <div className="lg:col-span-3">
            <div className="overflow-hidden rounded-xl border border-white/10 bg-white">
              {site?.html ? (
                <iframe title={`${t.site_name} preview`} srcDoc={homeHtml(site.html)} sandbox="allow-scripts" className="h-[560px] w-full" />
              ) : (
                <div className="flex h-64 items-center justify-center bg-obsidian text-slate-500">This website hasn&apos;t been built yet</div>
              )}
            </div>
            <p className="mt-2 text-center text-xs text-slate-500">Live preview</p>
          </div>
        </div>
      )}
    </main>
  );
}
