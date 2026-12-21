import { NextResponse } from "next/server";
import { workableSites } from "@/lib/access";
import { customersFor } from "@/lib/customers";
import { createClient } from "@/lib/supabase/server";

// Customers > Download CSV: the signed-in customer's contact list.
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/dashboard/customers", request.url));

  const customers = await customersFor(await workableSites(user.id));
  // Quote every cell, and stop spreadsheet apps from running a cell that starts like a formula.
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const rows = [
    ["Name", "Email", "Phone", "Sites", "Orders", "Spent (USD)", "Bookings", "Messages", "Last seen"],
    ...customers.map((c) => [c.name, c.email, c.phone, c.sites.join("; "), c.orders, (c.spentCents / 100).toFixed(2), c.bookings, c.messages, c.lastSeen.slice(0, 10)]),
  ];
  return new NextResponse(rows.map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="webster-customers.csv"',
      "Cache-Control": "no-store",
    },
  });
}
