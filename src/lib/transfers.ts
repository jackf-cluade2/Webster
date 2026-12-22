import "server-only";
import { escapeHtml, sendEmail } from "@/lib/email";
import { createServiceClient } from "@/lib/supabase/server";

// Site ownership transfers ("handovers"). An owner sends one or more sites to a
// client's email; the client previews and accepts (or declines) from a private link.
// Links expire after 7 days (with a reminder email before that) and can be resent or canceled at any time.

export const TRANSFER_DAYS = 7;

export type TransferRow = {
  id: string;
  site_id: string;
  site_name: string;
  to_email: string;
  message: string;
  token: string;
  status: string;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
};

export const transferLink = (token: string) => `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/transfer/${token}`;

export function isExpired(t: { status: string; expires_at: string }) {
  return t.status === "pending" && new Date(t.expires_at) < new Date();
}

export function displayStatus(t: { status: string; expires_at: string }) {
  if (isExpired(t)) return "Expired";
  return { pending: "Waiting for client", accepted: "Accepted", declined: "Declined", canceled: "Canceled" }[t.status] ?? t.status;
}

const many_ = (names: string[]) => (names.length > 1 ? "these websites'" : "this website's");

export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** Emails the client. Returns false when email isn't configured, so the UI can show the link instead. */
export function sendTransferEmail(opts: {
  to: string;
  from: string;
  siteNames: string[];
  message: string;
  links: string[];
  keepAccess?: boolean;
  billing?: "client" | "sender";
}) {
  const { to, from, siteNames, message, links } = opts;
  const extras = [
    opts.billing === "sender" ? `${escapeHtml(from)} will keep paying for ${many_(siteNames)} plan, so there's nothing for you to pay.` : "",
    opts.keepAccess ? `${escapeHtml(from)} will keep access to help with updates. You can remove that access any time.` : "",
  ].filter(Boolean);
  const many = siteNames.length > 1;
  const list = siteNames
    .map((n, i) => `<li><strong>${escapeHtml(n)}</strong> · <a href="${links[i]}">Preview and accept</a></li>`)
    .join("");
  return sendEmail(
    to,
    many ? `${siteNames.length} websites are ready for you to take over` : `${siteNames[0]} is ready for you to take over`,
    `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#0f172a;line-height:1.5">
<h2>${many ? "Your websites are ready" : "Your website is ready"}</h2>
<p>${escapeHtml(from)} is handing ${many ? "these websites" : "this website"} over to you on Webster. It's free, and everything comes with it: the pages, the full version history and any connected domain.</p>
${message ? `<blockquote style="border-left:3px solid #10b981;margin:16px 0;padding:4px 12px;color:#334155">${escapeHtml(message)}</blockquote>` : ""}
<ul>${list}</ul>
${extras.map((e) => `<p>${e}</p>`).join("")}
<p>Sign in or create a free Webster account with <strong>${escapeHtml(to)}</strong> to accept. ${many ? "These links expire" : "This link expires"} in ${TRANSFER_DAYS} days.</p>
</div>`,
  );
}

/** Creates (or replaces) a pending transfer for each site and emails the client once. */
export async function createTransfers(opts: {
  fromUser: string;
  fromEmail: string;
  sites: { id: string; name: string }[];
  toEmail: string;
  message: string;
  keepAccess?: boolean;
  billing?: "client" | "sender";
}) {
  const db = createServiceClient();
  const ids = opts.sites.map((s) => s.id);
  await db.from("site_transfers").update({ status: "canceled" }).in("site_id", ids).eq("status", "pending");
  const { data, error } = await db
    .from("site_transfers")
    .insert(
      opts.sites.map((s) => ({
        site_id: s.id,
        site_name: s.name,
        from_owner: opts.fromUser,
        to_email: opts.toEmail,
        message: opts.message,
        keep_access: !!opts.keepAccess,
        billing: opts.billing ?? "client",
      })),
    )
    .select("token, site_name");
  if (error || !data) throw new Error(error?.message ?? "Could not create transfer");
  const links = data.map((t) => transferLink(t.token));
  const sent = await sendTransferEmail({
    to: opts.toEmail,
    from: opts.fromEmail,
    siteNames: data.map((t) => t.site_name),
    message: opts.message,
    links,
    keepAccess: opts.keepAccess,
    billing: opts.billing,
  });
  return { sent, links };
}

/** Things to know before handing a site over, so nothing surprises the sender or the client. */
export function handoverChecks(site: { html: string | null; pending_html: string | null; pending_kind?: string; custom_domain: string | null }) {
  const notes: { tone: "ok" | "warn"; text: string }[] = [];
  if (!site.html) notes.push({ tone: "warn", text: "Not built yet: your client will receive an empty site." });
  if (site.pending_html) notes.push({ tone: "warn", text: site.pending_kind === "edit" ? "A change is waiting to be published: your client will decide whether to use it." : "A monthly refresh is waiting: your client will decide whether to publish it." });
  if (site.custom_domain) notes.push({ tone: "ok", text: `${site.custom_domain} stays connected; no downtime.` });
  if (site.html && !site.pending_html) notes.push({ tone: "ok", text: "Ready: pages and full history move with it." });
  return notes;
}

/** Reads the "keep access" and "who pays" choices from a handover form. */
export function handoverOptions(formData: FormData) {
  return {
    keepAccess: formData.get("keep_access") === "1",
    billing: (formData.get("billing") === "sender" ? "sender" : "client") as "client" | "sender",
  };
}
