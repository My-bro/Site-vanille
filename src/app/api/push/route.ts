import { z } from "zod";
import { first, getEnv, nowIso, run } from "@/lib/db";
import { isAdmin, rateLimit } from "@/lib/security";
import { isPushEndpoint } from "@/lib/webpush";

const schema = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint),
  p256dh: z.string().regex(/^[\w-]{80,100}$/),
  auth: z.string().regex(/^[\w-]{16,40}$/),
  /** Jeton de suivi. Absent : appareil de l’admin. */
  token: z.string().max(80).optional(),
});

export async function GET() {
  return Response.json({ publicKey: (await getEnv()).VAPID_PUBLIC_KEY ?? null });
}

export async function POST(request: Request) {
  if (!(await rateLimit("push", 20, 3600))) return new Response(null, { status: 429 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { endpoint, p256dh, auth, token } = parsed.data;

  let orderId: number | null = null;
  if (token) {
    const order = await first<{ id: number }>("SELECT id FROM orders WHERE token = ?", token);
    if (!order) return new Response(null, { status: 404 });
    orderId = order.id;
  } else if (!(await isAdmin())) return new Response(null, { status: 401 });

  await run(
    `INSERT INTO push_subscriptions (endpoint, p256dh, auth, order_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(endpoint) DO UPDATE SET p256dh = ?2, auth = ?3, order_id = ?4`,
    endpoint, p256dh, auth, orderId, nowIso(),
  );
  return new Response(null, { status: 204 });
}
