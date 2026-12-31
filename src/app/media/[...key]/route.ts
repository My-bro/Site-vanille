import { getEnv } from "@/lib/db";

/** Photos déposées depuis l'admin. Le nom change à chaque envoi, le cache peut donc être permanent. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const object = await (await getEnv()).MEDIA?.get((await params).key.join("/"));
  if (!object) return new Response("Introuvable", { status: 404 });
  return new Response(object.body as unknown as ReadableStream, {
    headers: {
      "content-type": "image/webp",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
