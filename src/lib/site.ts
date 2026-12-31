import "server-only";
import { headers } from "next/headers";

/** Origine du site telle que vue par le visiteur, pour les liens des e-mails. */
export async function siteOrigin() {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  const local = host.startsWith("localhost") || host.startsWith("127.");
  return `${local ? "http" : "https"}://${host}`;
}
