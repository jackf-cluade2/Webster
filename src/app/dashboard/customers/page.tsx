import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell, card, ghostBtn } from "@/components/DashboardShell";
import { workableSites } from "@/lib/access";
import { customersFor } from "@/lib/customers";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Customers · Webster" };
export const instant = false;

const day = (d: string) => new Date(d).toLocaleDateString("en-US", { dateStyle: "medium" });
const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** One contact list built from every message, order and booking on the customer's sites (like Shopify's Customers). */
export default async function CustomersPage() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/dashboard/customers");

  const customers = await customersFor(await workableSites(user.id));
  const buyers = customers.filter((c) => c.orders || c.bookings).length;

  return (
    <DashboardShell>
      <div className="flex items-end justify-between gap-4 [&>a]:shrink-0">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Customers</h1>
          <p className="mt-2 max-w-2xl text-slate-400">
            Everyone who sent a message, bought something or booked a time on your sites, in one list. Download it to use with your email or text marketing.
          </p>
        </div>
        {customers.length > 0 && (
          <a href="/api/customers/export" className={ghostBtn} download>
            Download CSV
          </a>
        )}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
        <div className={card}>
          <p className="text-sm text-slate-400">Customers</p>
          <p className="mt-1 text-3xl font-bold text-white">{customers.length}</p>
        </div>
        <div className={card}>
          <p className="text-sm text-slate-400">Bought or booked</p>
          <p className="mt-1 text-3xl font-bold text-white">{buyers}</p>
        </div>
      </div>

      <div className={`${card} mt-6 overflow-x-auto`}>
        {customers.length ? (
          <table className="fit w-full text-left text-sm">
            <thead className="text-slate-400">
              <tr><th className="py-2 pr-4">Name</th><th className="pr-4 max-lg:hidden">Contact</th><th className="pr-4">Site</th><th className="pr-4">Orders</th><th className="pr-4">Bookings</th><th className="pr-4">Messages</th><th>Last seen</th></tr>
            </thead>
            <tbody className="text-slate-200">
              {customers.map((c) => (
                <tr key={c.email} className="border-t border-white/5 align-top">
                  <td className="py-2 pr-4 text-white">
                    {c.name || "—"}
                    {/* Phones and tablets have no room for the Contact column, so it goes under the name. */}
                    <span className="block text-slate-400 lg:hidden">
                      <a href={`mailto:${c.email}`} className="break-all hover:text-emerald">{c.email}</a>
                      {c.phone && <a href={`tel:${c.phone}`} className="block hover:text-emerald">{c.phone}</a>}
                    </span>
                  </td>
                  <td className="py-2 pr-4 max-lg:hidden">
                    <a href={`mailto:${c.email}`} className="break-all hover:text-emerald">{c.email}</a>
                    {c.phone && <span className="block text-xs text-slate-400">{c.phone}</span>}
                  </td>
                  <td className="py-2 pr-4 text-slate-300">{c.sites.join(", ")}</td>
                  <td className="py-2 pr-4">{c.orders ? `${c.orders} (${money(c.spentCents)})` : "0"}</td>
                  <td className="py-2 pr-4">{c.bookings}</td>
                  <td className="py-2 pr-4">{c.messages}</td>
                  <td className="py-2 whitespace-nowrap text-slate-400">{day(c.lastSeen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-slate-400">
            No customers yet. When someone fills in a form, orders or books on your sites, they show up here. New messages also land in{" "}
            <Link href="/dashboard/leads" className="text-emerald hover:underline">Leads</Link>.
          </p>
        )}
      </div>
    </DashboardShell>
  );
}
