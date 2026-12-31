import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const getEnv = async () => (await getCloudflareContext({ async: true })).env;

export const getDb = async () => (await getEnv()).DB;

/** Poursuit un travail après la réponse, sans faire attendre le client. */
export async function afterResponse(work: Promise<unknown>) {
  const { ctx } = await getCloudflareContext({ async: true });
  ctx.waitUntil(work.catch((error) => console.error("Tâche de fond en échec", error)));
}

export async function all<T>(sql: string, ...params: unknown[]) {
  return (await (await getDb()).prepare(sql).bind(...params).all<T>()).results;
}

export async function first<T>(sql: string, ...params: unknown[]) {
  return (await getDb()).prepare(sql).bind(...params).first<T>();
}

export async function run(sql: string, ...params: unknown[]) {
  return (await getDb()).prepare(sql).bind(...params).run();
}

export const nowIso = () => new Date().toISOString();

export async function getSetting(key: string) {
  return (await first<{ value: string }>("SELECT value FROM settings WHERE key = ?", key))?.value ?? null;
}

export const setSetting = (key: string, value: string) =>
  run("INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2", key, value);
