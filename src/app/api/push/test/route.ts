import { NextResponse } from "next/server";
import { notifyUser, pushConfigured } from "@/lib/push";
import { createClient } from "@/lib/supabase/server";

// "Send a test notification" button in Settings.
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!pushConfigured()) return NextResponse.json({ error: "Notifications aren't set up on the server yet." }, { status: 503 });
  const sent = await notifyUser(user.id, {
    title: "Webster notifications are on",
    body: "You'll get a ping like this for every new booking and order.",
    url: "/dashboard/settings#notifications",
    tag: "test",
  });
  if (!sent) return NextResponse.json({ error: "No device is signed up yet. Turn notifications on first." }, { status: 404 });
  return NextResponse.json({ ok: true, sent });
}
