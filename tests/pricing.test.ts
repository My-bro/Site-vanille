import assert from "node:assert/strict";
import { test } from "node:test";
import { addWorkingDays, computeTotals } from "../src/lib/pricing.ts";

const method = { price: 490, free_from: 4900 };

test("additionne lignes, remise et livraison", () => {
  assert.deepEqual(computeTotals([{ price: 1990, quantity: 2 }], 10, method), {
    subtotal: 3980, discount: 398, shipping: 490, total: 4072,
  });
});

test("la livraison offerte se juge après la remise", () => {
  assert.equal(computeTotals([{ price: 5000, quantity: 1 }], 0, method).shipping, 0);
  assert.equal(computeTotals([{ price: 5000, quantity: 1 }], 10, method).shipping, 490);
});

test("saute les week-ends et les jours fériés", () => {
  const day = (iso: string, n: number) => addWorkingDays(new Date(iso), n).toISOString().slice(0, 10);
  assert.equal(day("2026-12-31T19:00:00Z", 1), "2027-01-04"); // 1er janvier puis week-end
  assert.equal(day("2027-03-26T09:00:00Z", 1), "2027-03-30"); // lundi de Pâques
  assert.equal(day("2027-05-05T09:00:00Z", 1), "2027-05-07"); // Ascension
});
