import assert from "node:assert/strict";
import test from "node:test";
import { buildOrderMessage, notifyOrder } from "./orders.ts";

const order = {
  number: "1042",
  totalCents: 4990,
  items: [{ name: "Gousses de vanille Bourbon", quantity: 2 }],
  adminUrl: "https://example.com/admin/1042",
};

test("message : numéro, articles, total et lien", () => {
  const message = buildOrderMessage("created", order);
  const [embed] = message.embeds;
  assert.equal(message.username, "Vanille Commandes");
  assert.match(embed.title, /Nouvelle commande : #1042/);
  assert.equal(embed.description, "2 × Gousses de vanille Bourbon");
  assert.match(embed.fields[0].value, /49,90\s€/);
  assert.equal(embed.url, order.adminUrl);
  assert.deepEqual(message.allowed_mentions, { parse: [] });
});

test("les données client passées par erreur ne sortent pas", () => {
  const leaky = { ...order, email: "client@example.com", address: "1 rue Test" };
  assert.doesNotMatch(JSON.stringify(buildOrderMessage("paid", leaky)), /client@|rue Test/);
});

test("longue commande abrégée", () => {
  const items = Array.from({ length: 13 }, (_, i) => ({ name: `Article ${i}`, quantity: 1 }));
  const { description } = buildOrderMessage("paid", { ...order, items }).embeds[0];
  assert.match(description, /et 3 de plus$/);
});

test("une panne ou un secret absent ne lève pas d'erreur", async (t) => {
  t.mock.method(console, "error", () => {});
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  assert.equal(await notifyOrder(undefined, "created", order), false);
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(await notifyOrder("https://example.com", "created", order), true);
  fetchMock.mock.mockImplementation(async () => new Response("", { status: 500 }));
  assert.equal(await notifyOrder("https://example.com", "created", order), false);
  fetchMock.mock.mockImplementation(async () => { throw new Error("réseau"); });
  assert.equal(await notifyOrder("https://example.com", "created", order), false);
});
