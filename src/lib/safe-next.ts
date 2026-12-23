/** Where to go after signing in: only a page inside Webster, never another website. */
export function safeNext(value: unknown, fallback = "/dashboard") {
  const next = String(value ?? "");
  try {
    const here = "http://webster.invalid";
    // "/\example.com" and "//example.com" both leave the site, so compare where the address really leads.
    return next.startsWith("/") && new URL(next, here).origin === here ? next : fallback;
  } catch {
    return fallback;
  }
}
