import { getCreatorByCode } from "@/lib/catalog";
import { nowIso, run } from "@/lib/db";
import { rateLimit } from "@/lib/security";

/** Compte une visite venue d’un créateur : un total par jour, aucune donnée personnelle. */
export async function POST(request: Request) {
  const code = (await request.text()).slice(0, 40);
  const creator = await getCreatorByCode(code);
  if (!creator) return new Response(null, { status: 404 });
  if (await rateLimit("visit", 30, 3600)) {
    await run(
      "INSERT INTO creator_visits (creator_id, day, count) VALUES (?, ?, 1) ON CONFLICT(creator_id, day) DO UPDATE SET count = count + 1",
      creator.id, nowIso().slice(0, 10),
    );
  }
  return Response.json({ code: creator.code, discountPct: creator.discount_pct });
}
