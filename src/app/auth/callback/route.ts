import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";

// Email confirmation and password reset links land here and sign the person in.
//  - ?token_hash=…&type=… works on any device. It needs the email templates in README.md ("Emails from Supabase").
//  - ?code=… (Supabase's standard links) only works in the browser that asked for the email.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const supabase = await createClient();
  const { error } =
    tokenHash && type
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : code
        ? await supabase.auth.exchangeCodeForSession(code)
        : { error: new Error("No code in the link") };
  if (error) {
    // Say what to do instead of dropping people on an empty sign-in page.
    const reset = next.startsWith("/dashboard/password");
    const login = new URL("/login", url.origin);
    if (reset) login.searchParams.set("mode", "reset");
    login.searchParams.set(reset ? "error" : "check", reset ? "That reset link has expired or was opened in a different browser. Send a new one and open it on this device." : "link");
    login.searchParams.set("next", next);
    return NextResponse.redirect(login);
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
