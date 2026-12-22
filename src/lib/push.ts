import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { createServiceClient } from "@/lib/supabase/server";

// Web Push: notifications on the owner's phone (Webster added to the Home Screen; iPhone needs iOS 16.4+)
// and on computers. Needs NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (make them once with
// `npx web-push generate-vapid-keys`). Without them nothing is sent and email alerts carry on as before.

export type PushMessage = { title: string; body: string; url: string; tag?: string };

let ready: boolean | null = null;
function configure() {
  if (ready !== null) return ready;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  // Push services accept only an https: or mailto: contact, so a local http address falls through to the default.
  const app = process.env.NEXT_PUBLIC_APP_URL;
  const contact = process.env.VAPID_SUBJECT || (app?.startsWith("https://") ? app : "mailto:support@webster.app");
  if (pub && priv) setVapidDetails(contact, pub, priv);
  ready = Boolean(pub && priv);
  return ready;
}

export function pushConfigured() {
  return configure();
}

/** Sends a notification to every device where this user turned notifications on. Returns how many got it. */
export async function notifyUser(userId: string, msg: PushMessage): Promise<number> {
  if (!configure()) return 0;
  const db = createServiceClient();
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 60 * 60 * 24, urgency: "high", topic: msg.tag?.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined });
        sent++;
        await db.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("id", s.id);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // 404/410: the device turned notifications off or the app was removed. Forget it.
        if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
        else console.error("push failed", status, (e as Error).message);
      }
    }),
  );
  return sent;
}
