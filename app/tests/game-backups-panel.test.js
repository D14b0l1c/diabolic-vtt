// Run from repository root: node --test app/tests/game-backups-panel.test.js
// The DM's backup panel (client/game-backups.js) without a page: it asks the server with the DM screen's headers, shows the
// server's refusal as it is worded, asks before a restore and sends nothing when the DM says no.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const UI = require("../client/game-backups.js");

const B1 = { id: "game-2026-12-01T19-00-00-000Z", at: "2026-12-01T19:00:00.000Z", bytes: 2048, kind: "manual" };
function harness({ answers = {}, confirm = true } = {}) {
  const sent = [], saved = [];
  let list = [B1], renders = 0;
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, blob: async () => ({ size: 3, body }) });
  const c = UI.controller({
    headers: () => ({ "X-Role": "dm", "X-Name": "Test DM" }),
    confirm: () => confirm,
    save: (name, blob) => saved.push([name, blob]),
    render: () => { renders++; },
    fetch: async (url, options = {}) => {
      sent.push({ url, method: options.method || "GET", headers: options.headers, body: options.body });
      const key = (options.method || "GET") + " " + url;
      if (answers[key]) return reply(...answers[key]);
      if (key === "GET /api/v1/game/backups") return reply(200, list);
      if (key === "POST /api/v1/game/backups") { const b = { id: "game-new", bytes: 10, at: "2026-12-02T19:00:00.000Z" }; list = [{ ...b, kind: "manual" }, ...list]; return reply(201, b); }
      if (key === "POST /api/v1/game/backups/import") { list = [{ id: "game-imported", bytes: 5, at: "x", kind: "manual" }, ...list]; return reply(201, { id: "game-imported", warnings: [] }); }
      if (/\/restore$/.test(url)) return reply(200, { restored: B1.id, before: "before-restore-x", warnings: [] });
      if (key === "GET /api/v1/game/backups/" + B1.id) return reply(200, "{}");
      return reply(404, { error: { code: "NOT_FOUND", message: "Not found." } });
    },
  });
  return { c, sent, saved, renders: () => renders };
}

test("list, back up now, import, download and restore go to /api/v1/game/backups with the DM's headers", async () => {
  const h = harness();
  assert.equal(await h.c.refresh(), true);
  assert.deepEqual(h.c.list(), [B1]);
  await h.c.backupNow();
  assert.equal(h.c.message(), "Backed up as game-new.");
  assert.deepEqual(h.c.list().map(b => b.id), ["game-new", B1.id]);
  await h.c.importText("{\"tokens\":[]}");
  assert.equal(h.c.message(), "Imported as game-imported. Restore it to play it.");
  await h.c.download(B1.id);
  assert.deepEqual(h.saved.map(s => s[0]), [B1.id + ".json"]);
  await h.c.restore(B1.id);
  assert.equal(h.c.message(), "Restored " + B1.id + ". The game before it was kept as before-restore-x.");
  assert.deepEqual(h.sent.map(r => r.method + " " + r.url), [
    "GET /api/v1/game/backups",
    "POST /api/v1/game/backups", "GET /api/v1/game/backups",
    "POST /api/v1/game/backups/import", "GET /api/v1/game/backups",
    "GET /api/v1/game/backups/" + B1.id,
    "POST /api/v1/game/backups/" + B1.id + "/restore", "GET /api/v1/game/backups"]);
  for (const r of h.sent) { assert.equal(r.headers["X-Role"], "dm"); assert.equal(r.headers["X-Name"], "Test DM"); }
  assert.equal(h.sent[3].body, "{\"tokens\":[]}");
  assert.equal(h.sent[3].headers["Content-Type"], "application/json");
});

test("drawings are put back only when the DM asks for it and the backup holds them", async () => {
  const url = "/api/v1/game/backups/" + B1.id + "/restore", with_ = { ...B1, parts: ["drawings"] }, sent = h => h.sent.filter(r => r.method === "POST").map(r => r.url);
  const h = harness({ answers: { "GET /api/v1/game/backups": [200, [with_]], ["POST " + url + "?drawings=yes"]: [200, { restored: B1.id, before: "x", warnings: [], drawings: 2 }], "POST /api/v1/game/backups": [201, { id: "n", parts: ["drawings"], warnings: ["The drawing “Pier” cannot be read."] }] } });
  await h.c.refresh(); assert.equal(h.c.holdsDrawings(B1.id), true); await h.c.restore(B1.id); await h.c.restore(B1.id, true); assert.deepEqual(sent(h), [url, url + "?drawings=yes"]); assert.equal(h.c.message(), "Restored " + B1.id + ", with 2 drawings. The game before it was kept as x.");
  await h.c.backupNow(); assert.equal(h.c.message(), "Backed up as n, with your drawings. The drawing “Pier” cannot be read.");
  const old = harness(); await old.c.refresh(); await old.c.restore(B1.id, true); assert.deepEqual(sent(old), [url], "a backup without drawings is restored as before");
});

test("a restore the DM does not confirm, or of a backup not in the list, sends nothing", async () => {
  const h = harness({ confirm: false });
  await h.c.refresh();
  assert.equal(await h.c.restore(B1.id), false);
  const k = harness();
  await k.c.refresh();
  assert.equal(await k.c.restore("game-not-listed"), false);
  assert.equal(h.sent.length + k.sent.length, 2, "only the two lists");
});

test("the server's refusal is shown as it is worded", async () => {
  const h = harness({ answers: { ["POST /api/v1/game/backups/" + B1.id + "/restore"]: [409, { error: { code: "BAD_BACKUP", message: "Backup x cannot be restored." } }],
    "POST /api/v1/game/backups": [403, { error: { code: "DM_REQUIRED", message: "DM connection required" } }] } });
  await h.c.refresh();
  assert.equal(await h.c.restore(B1.id), false);
  assert.equal(h.c.message(), "Backup x cannot be restored.");
  assert.equal(await h.c.backupNow(), false);
  assert.equal(h.c.message(), "DM connection required");
  assert.equal(h.c.busy(), false);
});

test("the page has the panel as one DM-only details block and loads the module", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "client", "index.html"), "utf8");
  assert.match(html, /<details id="gameBackups" class="dm-only"><\/details>/);
  assert.match(html, /<script src="game-backups\.js"><\/script>/);
});
