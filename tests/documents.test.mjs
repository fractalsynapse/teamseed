import { test } from "node:test";
import assert from "node:assert/strict";
import { createRuntime } from "../src/server/runtime.mjs";
import { runtimeConfig } from "../src/server/identity.mjs";
import { openStore, hash } from "../src/server/store.mjs";

const strategy = { documentId: "doc_supplier_onboarding" };
const original = "ver_supplier_onboarding_3";
const editor = {
  id: "person_editor", member: true, kind: "human", teams: ["team_operations"],
  capabilities: ["workspace:read", "knowledge:read", "knowledge:draft"],
};
const reader = { ...editor, id: "person_member", capabilities: ["workspace:read", "knowledge:read"] };

function setup(t) {
  const store = openStore(":memory:");
  t.after(() => store.close());
  return createRuntime(runtimeConfig({ TEAMSEED_SANDBOX: "1" }), store, {
    now: () => "2026-12-03T15:00:00.000Z",
  });
}

test("an edition is in force at its effective instant and public only after publication", t => {
  const store = openStore(":memory:");
  t.after(() => store.close());
  let clock = "2026-11-10T14:59:59.999Z";
  const { run } = createRuntime(runtimeConfig({ TEAMSEED_SANDBOX: "1" }), store, { now: () => clock });
  assert.equal(run("getDocument", reader, { path: strategy }).effectiveVersion.id, "ver_supplier_onboarding_2");
  clock = "2026-11-10T15:00:00.000Z";
  assert.equal(run("getDocument", reader, { path: strategy }).effectiveVersion.id, original);
  const publicRead = () => run("getPublicRecord", null, { path: { slug: "supplier-onboarding" } });
  assert.throws(publicRead, { status: 404 });
  clock = "2026-11-10T16:00:00.000Z";
  assert.equal(publicRead().versionId, original);
});

test("official links are versioned and filtered independently from the public projection", async t => {
  const { run, http } = setup(t);
  const view = run("getDocument", reader, { path: strategy });
  assert.equal(view.effectiveVersion.id, original);
  assert.equal(view.links.length, 2);
  assert(view.links.every(link => link.path.includes("/versions/")));
  assert.throws(() => run("getDocument", reader, { path: { documentId: "doc_staffing_notes" } }), { status: 404 });
  const url = "http://127.0.0.1:4321/api/v1/public/records/supplier-onboarding?versionId=" + original;
  const publicRead = await http.request(url);
  assert.equal(publicRead.status, 200);
  const edition = await publicRead.json();
  assert.equal(edition.versionId, original);
  assert(edition.links.every(link => link.path.startsWith("/record/")));
  assert(!JSON.stringify(edition).includes("staffing"));
  const hidden = await http.request("http://127.0.0.1:4321/api/v1/documents/doc_supplier_onboarding");
  assert.equal(hidden.status, 401);
});

test("a draft is immutable, private to the authorized editor scope, and replay-safe", t => {
  const { run, store } = setup(t);
  const active = run("getDocument", editor, { path: strategy }).effectiveVersion;
  const body = {
    baseVersionId: active.id, title: active.title, summary: "Shorten onboarding", bodyMarkdown: "Review within 10 business days.",
    links: active.links,
  };
  const input = { path: strategy, body, key: "draft-supplier-00001" };
  const draft = run("createDocumentVersion", editor, input);
  assert.equal(draft.number, 4);
  assert.equal(draft.parentVersionId, original);
  assert.deepEqual(run("createDocumentVersion", editor, input), draft);
  const changed = { ...input, body: { ...body, summary: "A different request" } };
  assert.throws(() => run("createDocumentVersion", editor, changed), { status: 409, message: "This key was used for a different request." });
  assert.throws(() => run("createDocumentVersion", editor, { ...input, key: "draft-supplier-00002",
    body: { ...body, baseVersionId: "ver_supplier_onboarding_2" } }), { status: 409 });
  assert.throws(() => run("getDocumentVersion", reader, { path: { ...strategy, versionId: draft.id } }), { status: 404 });
  assert.equal(run("getDocument", editor, { path: strategy }).effectiveVersion.id, original);
  assert.equal(run("getPublicRecord", null, { path: { slug: "supplier-onboarding" } }).versionId, original);
  assert.equal(store.get("SELECT COUNT(*) AS total FROM document_audit").total, 1);
});

test("browser write verifies current session, CSRF, declared fields, and required retry key", async t => {
  const { http, store } = setup(t);
  const session = "Z".repeat(43);
  const csrf = "Q".repeat(43);
  store.run("INSERT INTO sessions VALUES (?, ?, ?)", hash(session), editor.id, Date.now() + 60_000);
  const url = "http://127.0.0.1:4321/api/v1/documents";
  const body = JSON.stringify({ title: "Platform objectives", type: "objective" });
  const headers = {
    Cookie: `teamseed_session=${session}; teamseed_csrf=${csrf}`,
    "Content-Type": "application/json", "Idempotency-Key": "new-document-00001",
  };
  assert.equal((await http.request(url, { method: "POST", headers, body })).status, 403);
  assert.equal((await http.request(url, { method: "POST",
    headers: { ...headers, "X-CSRF-Token": csrf, Origin: "https://another.example" }, body })).status, 403);
  assert.equal((await http.request(url, { method: "POST",
    headers: { ...headers, "X-CSRF-Token": csrf, "Idempotency-Key": "" }, body })).status, 400);
  const response = await http.request(url, { method: "POST", headers: { ...headers, "X-CSRF-Token": csrf }, body });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).effectiveVersionId, null);
});
