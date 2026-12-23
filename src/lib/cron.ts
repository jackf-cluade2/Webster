import "server-only";
import { timingSafeEqual } from "node:crypto";

/** True only for Vercel Cron's own calls. Without a CRON_SECRET nobody gets in. */
export function isCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}
