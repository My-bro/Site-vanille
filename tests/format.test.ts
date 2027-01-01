import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPricePerPod } from "../src/lib/format.ts";

test("prix par gousse, seulement pour les formats comptés en gousses", () => {
  assert.match(formatPricePerPod(1290, "Tube de 3 gousses"), /^4,30\s€ la gousse$/);
  assert.equal(formatPricePerPod(2990, "Sachet de 50 g"), "");
});
