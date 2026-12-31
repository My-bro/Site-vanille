import assert from "node:assert/strict";
import test from "node:test";
import { buildMessage, send } from "./notify.mjs";

const sender = { login: "xl", avatar_url: "https://example.com/a.png" };
const pr = (extra = {}) => ({
  number: 7, title: "Panier mobile", html_url: "https://example.com/7",
  head: { ref: "panier" }, base: { ref: "main" },
  additions: 10, deletions: 2, changed_files: 3, ...extra,
});
const run = (extra = {}) => ({
  repository: { default_branch: "main" },
  workflow_run: {
    name: "Déploiement", event: "push", head_branch: "main", conclusion: "success",
    html_url: "https://example.com/r", display_title: "Panier mobile",
    run_started_at: "2026-12-31T10:00:00Z", updated_at: "2026-12-31T10:01:05Z", ...extra,
  },
});
const title = (name, event) => buildMessage(name, event)?.embeds[0].title;

test("PR : ouverture, brouillon, fusion, fermeture", () => {
  const of = (action, extra) => title("pull_request", { action, sender, pull_request: pr(extra) });
  assert.match(of("opened"), /Nouvelle PR : #7 Panier mobile/);
  assert.match(of("opened", { draft: true }), /brouillon/);
  assert.match(of("closed", { merged: true }), /fusionnée/);
  assert.match(of("closed", { merged: false }), /sans fusion/);
  assert.equal(of("synchronize"), undefined);
});

test("relecture : seules les décisions sont annoncées", () => {
  const of = (state) => title("pull_request_review", {
    action: "submitted", pull_request: pr(), review: { state, user: sender, body: null },
  });
  assert.match(of("approved"), /approuvée/);
  assert.match(of("changes_requested"), /Modifications/);
  assert.equal(of("commented"), undefined);
});

test("routines : tous les échecs, succès hors PR seulement", () => {
  const of = (extra) => title("workflow_run", run(extra));
  assert.match(of(), /Réussi : Déploiement/);
  assert.match(of({ event: "schedule" }), /Réussi/);
  assert.match(of({ event: "pull_request", conclusion: "failure" }), /Échec/);
  assert.equal(of({ event: "pull_request" }), undefined);
  assert.equal(of({ event: "push", head_branch: "panier" }), undefined);
  assert.equal(of({ conclusion: "cancelled" }), undefined);
  assert.equal(buildMessage("workflow_run", run()).embeds[0].fields[2].value, "1 min 5 s");
});

test("identité selon le type de message", () => {
  const of = (name, event) => buildMessage(name, event).username;
  assert.equal(of("pull_request", { action: "opened", sender, pull_request: pr() }), "Vanille PR");
  assert.equal(of("workflow_run", run()), "Vanille CI/CD");
  assert.equal(of("workflow_run", run({ event: "schedule" })), "Vanille Routines");
  assert.equal(of("workflow_dispatch", { sender, inputs: { title: "Test" } }), "Vanille Routines");
});

test("mentions bloquées et titre limité", () => {
  const message = buildMessage("pull_request", {
    action: "opened", sender, pull_request: pr({ title: `@everyone ${"x".repeat(400)}` }),
  });
  assert.deepEqual(message.allowed_mentions, { parse: [] });
  assert.equal(message.embeds[0].title.length, 256);
});

test("envoi : réessaie sur 429, abandonne sur 404", async () => {
  const replies = [429, 200];
  let calls = 0;
  const fetchFn = async () => {
    const status = replies[calls++];
    return new Response("{}", { status, headers: { "retry-after": "1" } });
  };
  await send("https://example.com", {}, { fetchFn, wait: 1 });
  assert.equal(calls, 2);
  await assert.rejects(
    send("https://example.com", {}, { fetchFn: async () => new Response("non", { status: 404 }) }),
    /404/,
  );
});
