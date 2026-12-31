import { readdirSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { expect, type Page } from "@playwright/test";

export const PASSWORD = "mot-de-passe-de-test";
export const EMAIL = "camille@example.com";

function open() {
  const folder = ".wrangler/e2e/v3/d1/miniflare-D1DatabaseObject";
  const file = readdirSync(folder).find((name) => name.endsWith(".sqlite") && name !== "metadata.sqlite")!;
  const db = new DatabaseSync(`${folder}/${file}`);
  db.exec("PRAGMA busy_timeout = 5000");
  return db;
}

/** Lit ou écrit directement dans la base de test. */
export function sql<T = Record<string, unknown>>(query: string, ...params: SQLInputValue[]) {
  const db = open();
  try {
    return db.prepare(query).all(...params) as T[];
  } finally {
    db.close();
  }
}

export function resetDatabase() {
  const db = open();
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%'").all() as { name: string }[];
  db.exec("PRAGMA foreign_keys = OFF");
  for (const { name } of tables) db.exec(`DELETE FROM ${name}`);
  db.exec("DELETE FROM sqlite_sequence");
  db.exec(readFileSync("migrations/0002_catalogue_initial.sql", "utf8"));
  db.close();
}

export const stockOf = (variantId: number) => sql<{ stock: number }>("SELECT stock FROM variants WHERE id = ?", variantId)[0].stock;
export const lastOrder = () => sql<{ id: number; token: string; status: string; total: number; commission: number; creator_id: number | null }>("SELECT * FROM orders ORDER BY id DESC LIMIT 1")[0];

export async function addFirstFormat(page: Page, slug = "gousses-gourmet") {
  await page.goto(`/produit/${slug}`);
  await page.getByRole("button", { name: "Ajouter au panier", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Votre panier" })).toBeVisible();
}

export async function fillCheckout(page: Page) {
  await page.getByLabel("E-mail", { exact: true }).fill(EMAIL);
  await page.getByLabel("Prénom").fill("Camille");
  await page.getByLabel("Nom", { exact: true }).fill("Test");
  await page.getByLabel("Numéro et rue").fill("8 rue des Lilas");
  await page.getByLabel("Code postal").fill("69001");
  await page.getByLabel("Ville").fill("Lyon");
}

/** Passe une commande depuis le panier courant et répond à la banque de démonstration. */
export async function order(page: Page, answer: "accepté" | "refusé") {
  await page.goto("/commande");
  await fillCheckout(page);
  await page.getByRole("button", { name: /Commander et payer/ }).click();
  await page.waitForURL(/paiement-test/);
  await page.getByRole("button", { name: `Paiement ${answer}` }).click();
  await page.waitForURL(answer === "accepté" ? /\/suivi\// : /refus=1/);
}

export async function signIn(page: Page) {
  await page.goto("/admin/connexion");
  await page.getByLabel("Mot de passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: "Accueil" })).toBeVisible();
}

export type DiscordMock = { messages: string[]; server: Server };

export async function startDiscord(): Promise<DiscordMock> {
  const messages: string[] = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      messages.push(body);
      response.writeHead(204).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(3199, "127.0.0.1", resolve));
  return { messages, server };
}
