import "server-only";
import { all, getEnv, run } from "./db";
import { buildPushRequest, type PushSubscription } from "./webpush";

export type PushMessage = { title: string; body: string; url: string };

/** orderId null : appareils de l'admin. */
export async function sendPush(orderId: number | null, message: PushMessage) {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, EMAIL_FROM } = await getEnv();
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return;
  const subscriptions = await all<PushSubscription>(
    "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE order_id IS ?",
    orderId,
  );
  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        const request = await buildPushRequest(subscription, JSON.stringify(message), {
          publicKey: VAPID_PUBLIC_KEY,
          privateKey: VAPID_PRIVATE_KEY,
          subject: `mailto:${EMAIL_FROM}`,
        });
        const response = await fetch(subscription.endpoint, { ...request, signal: AbortSignal.timeout(8000) });
        // 404 et 410 : l'appareil s'est désabonné.
        if (response.status === 404 || response.status === 410) {
          await run("DELETE FROM push_subscriptions WHERE endpoint = ?", subscription.endpoint);
        } else if (!response.ok) console.error(`Push refusé : statut ${response.status}`);
      } catch (error) {
        console.error("Push impossible", error);
      }
    }),
  );
}
