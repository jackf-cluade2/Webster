import { NextResponse, connection } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

// Uptime check for a monitor (e.g. Better Stack or UptimeRobot): 200 when the app can reach its database.
export async function GET() {
  await connection();
  const started = Date.now();
  let database = false;
  try {
    const { error } = await createServiceClient().from("profiles").select("id", { head: true, count: "exact" }).limit(1);
    database = !error;
  } catch {
    database = false;
  }
  return NextResponse.json(
    { ok: database, ms: Date.now() - started },
    { status: database ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
