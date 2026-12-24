import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, card } from "@/components/DashboardShell";
import { workableSites } from "@/lib/access";
import { publicSiteUrl } from "@/lib/domains";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Domains · Webster" };
export const instant = false;

/** Every site the customer owns, with its web address, in one place (like Wix and Squarespace's Domains page). */
export default async function DomainsPage() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/domains");

  const sites = (await workableSites(user.id)).filter((s) => s.role === "owner");
  const connected = sites.filter((s) => s.custom_domain).length;

  return (
    <DashboardShell>
      <h1 className="text-3xl font-bold text-white">Domains</h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        The web address of each of your sites. Every site works on its free Webster address. Connect a domain you own, like mybusiness.com, on Advanced and up.
      </p>

      <div className={`${card} mt-6 overflow-x-auto`}>
        <p className="text-sm text-slate-400">
          {connected} of {sites.length} {sites.length === 1 ? "site uses" : "sites use"} a custom domain
        </p>
        {sites.length ? (
          <table className="stack mt-3 w-full text-left text-sm">
            <thead className="text-slate-400">
              <tr><th className="py-2 pr-4">Site</th><th className="pr-4">Address</th><th className="pr-4">Domain</th><th /></tr>
            </thead>
            <tbody className="text-slate-200">
              {sites.map((s) => {
                const url = publicSiteUrl(s.slug, s.custom_domain);
                return (
                  <tr key={s.id} className="border-t border-white/5">
                    <td data-label="Site" className="py-3 pr-4 text-white">{s.name}</td>
                    <td data-label="Address" className="pr-4">
                      <a href={url} target="_blank" rel="noreferrer" className="break-all text-slate-300 hover:text-emerald">{url.replace(/^https?:\/\//, "")}</a>
                    </td>
                    <td data-label="Domain" className="pr-4">
                      {s.custom_domain ? (
                        <span className="rounded-full bg-emerald/15 px-2 py-0.5 text-xs text-emerald">Connected</span>
                      ) : (
                        <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-slate-400">Free address</span>
                      )}
                    </td>
                    <td className="sm:text-right">
                      <Link href={`/dashboard/sites/${s.id}#domain`} className="text-emerald hover:underline">
                        {s.custom_domain ? "Manage" : "Connect a domain"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="mt-3 text-slate-400">
            You don&apos;t own any sites yet. <Link href="/dashboard" className="text-emerald hover:underline">Build your first site</Link>.
          </p>
        )}
      </div>

      <div className={`${card} mt-6`}>
        <h2 className="font-semibold text-white">How to connect a domain you own</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-300">
          <li>Pick the site above and enter your domain.</li>
          <li>At your domain provider (GoDaddy, Namecheap, Google and so on), add two records: an A record for @ pointing to 76.76.21.21, and a CNAME for www pointing to cname.vercel-dns.com.</li>
          <li>Wait up to a day for it to switch over. Your site keeps working on its free address in the meantime.</li>
        </ol>
      </div>
    </DashboardShell>
  );
}
