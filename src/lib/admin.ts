import "server-only";

/** Webster staff who can see the AI cost view. Comma-separated emails in ADMIN_EMAILS. */
export function isAdmin(email: string | null | undefined) {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.toLowerCase());
}
