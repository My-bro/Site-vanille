import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { first, getDb, getEnv, nowIso, run } from "./db";

const encoder = new TextEncoder();
const hex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

export const sha256 = async (text: string) => hex(await crypto.subtle.digest("SHA-256", encoder.encode(text)));

export const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(24)).buffer);

/** Compte un essai et renvoie false quand la limite est dépassée. */
export async function rateLimit(action: string, limit: number, windowSeconds: number) {
  const ip = (await headers()).get("cf-connecting-ip") ?? "local";
  const key = `${action}:${(await sha256(ip)).slice(0, 24)}`;
  const now = Math.floor(Date.now() / 1000);
  const db = await getDb();
  const [, result] = await db.batch<{ count: number }>([
    db.prepare("DELETE FROM rate_limits WHERE reset_at <= ?").bind(now),
    db
      .prepare(
        "INSERT INTO rate_limits (key, count, reset_at) VALUES (?1, 1, ?2) ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count",
      )
      .bind(key, now + windowSeconds),
  ]);
  return result.results[0].count <= limit;
}

const SESSION_COOKIE = "admin_session";
const SESSION_DAYS = 30;

/** Les deux empreintes ont la même longueur : la comparaison ne révèle rien sur le mot de passe. */
async function passwordMatches(candidate: string) {
  const { ADMIN_PASSWORD } = await getEnv();
  if (!ADMIN_PASSWORD) return false;
  const [a, b] = await Promise.all([sha256(candidate), sha256(ADMIN_PASSWORD)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

export async function openSession(password: string) {
  if (!(await passwordMatches(password))) return false;
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await run("DELETE FROM sessions WHERE expires_at < ?", nowIso());
  await run("INSERT INTO sessions (id, expires_at) VALUES (?, ?)", await sha256(token), expires.toISOString());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
  return true;
}

export async function closeSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await run("DELETE FROM sessions WHERE id = ?", await sha256(token));
  jar.delete(SESSION_COOKIE);
}

export async function isAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return false;
  return Boolean(await first("SELECT 1 FROM sessions WHERE id = ? AND expires_at > ?", await sha256(token), nowIso()));
}

/** À appeler en tête de chaque page et de chaque action de l’admin. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/connexion");
}
