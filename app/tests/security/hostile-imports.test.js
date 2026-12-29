// Run from repository root: node --test --test-concurrency=1 app/tests/security/*.test.js
// Files made to do harm, sent as the DM to every address that takes a file or a thing in: a sample whose every object names
// __proto__ and constructor, lists nested far too deep, numbers that are none, SQL in every name, no text at all. Each is
// refused in words or does nothing, never a server error, the shared prototype stays as it was (a program loaded beside the
// server watches it), and the game goes on. A saved game with such keys, or with a fight that has no order, is restored
// without them, players can still join, and the server starts again on it. (Pictures: upload-security.test.js; ZIP files:
// campaign-creator.test.js; PDFs, which only the page reads: homebrew-pdf.test.js and sheet-pdf.test.js.)
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { game } = require("../auth-kit.js");

const WATCH = `const fs = require("node:fs"), n = Object.getOwnPropertyNames(Object.prototype).length;
setInterval(() => { if (Object.getOwnPropertyNames(Object.prototype).length !== n) fs.writeFileSync(process.env.TEST_WATCH_FILE, Object.keys(Object.prototype).join()); }, 10).unref();`;
// the JSON of a thing with more members written into every object of it
const laced = (x, more) => Array.isArray(x) ? "[" + x.map(y => laced(y, more)).join(",") + "]" :
  x && typeof x === "object" ? "{" + [...Object.entries(x).map(([k, v]) => JSON.stringify(k) + ":" + laced(v, more)), ...more].join(",") + "}" : JSON.stringify(x);
const PROTO = '"__proto__":{"polluted":"yes","dm":true}', MAKER = '"constructor":{"prototype":{"polluted":"yes"}}';
const PLACES = ["/api/v1/workshop/imports", "/api/homebrew-builder/open", "/api/homebrew-builder/check", "/api/homebrew-builder/table", "/api/homebrew-builder/bring", "/api/homebrew-builder/file",
  "/api/map-setups/import?step=check", "/api/map-setups/import?step=apply", "/api/saved-heroes/import", "/api/builder/map/import", "/api/builder/spell", "/api/builder/monster", "/api/library/import",
  "/api/map-configuration", "/api/map-projects", "/api/action", "/api/creator/creature", "/api/v1/game/backups/import"];

test("hostile files at every address that takes one: refused or without effect, no server error, nothing reaches the shared prototype", { timeout: 180000 }, async t => {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "vtt-hostile-")), watch = path.join(dir, "watch.js"), seen = path.join(dir, "seen");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true })); fs.writeFileSync(watch, WATCH);
  const s = await game(t, { mode: "trusted", env: { WORKSHOP: "1", BUILDERS: "1", MAP_BUILDER: "1", NODE_OPTIONS: "--require " + JSON.stringify(watch), TEST_WATCH_FILE: seen } });
  const asDM = async () => ({ "x-connection": (await s.screen(null, "role=dm&name=DM")).hello.you.connection });
  let H = await asDM();
  const state = async () => { const [status, body] = await s.req("/api/v1/game/state", { headers: H }); assert.equal(status, 200); return body; };
  const sample = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../docs/homebrew-samples/lamp-keepers.json"), "utf8")), before = await state();
  const files = {
    "names __proto__": laced(sample, [PROTO]), "names constructor": laced(sample, [PROTO, MAKER]), "SQL in the names": JSON.stringify(sample).replace(/lamp/g, "la'); DROP TABLE releases;--"),
    "lists too deep": "[".repeat(20000) + "]".repeat(20000), "objects too deep": '{"a":'.repeat(20000) + "1" + "}".repeat(20000), "no number": '{"version":1e999,"kind":"spell","name":"x","data":{"level":1e999}}', "no text": "\u0000\u0000",
  };
  for (const p of PLACES) for (const [what, text] of Object.entries(files)) {
    const [status, body] = await s.req(p, { method: "POST", body: text, headers: { ...H, "idempotency-key": "hostile-" + what.replace(/\W/g, "") } });
    assert.ok(status < 500, `${p}, ${what}: ${status} ${JSON.stringify(body).slice(0, 200)}`);
    if (status < 300) assert.ok((body.problems || []).length, `${p}, ${what}: taken without a word`);
  }
  const { rev, ...after } = await state(), { rev: _, ...was } = before;
  assert.deepEqual(after, was, "the game is as it was");

  // saved games made by hand, restored
  const bad = {
    keys: laced({ ...before, init: {} }, [PROTO, MAKER]),
    fights: JSON.stringify({ ...before, init: { [before.map]: {}, b: null, c: { order: [null] }, d: { order: "none" } } }),
  };
  for (const [what, text] of Object.entries(bad)) {
    const [status, kept] = await s.req("/api/v1/game/backups/import", { method: "POST", body: text, headers: H }); assert.equal(status, 201, what + ": " + JSON.stringify(kept));
    const [restored, said] = await s.req("/api/v1/game/backups/" + kept.id + "/restore", { method: "POST", body: {}, headers: H }); assert.equal(restored, 200, what + ": " + JSON.stringify(said));
    if (what === "fights") assert.equal(said.warnings.filter(w => /^The saved fight of/.test(w)).length, 4, "said");
    const now = await state(); assert.ok(!JSON.stringify(now).includes("polluted"), what); assert.deepEqual(now.init, {}, what);
    assert.equal((await s.screen(null, "role=player&name=Brin")).hello.you.dm, false, what + ": a player joins");
    await s.stop(); await s.start(); H = await asDM();
    assert.equal((await s.screen(null, "role=player&name=Brin")).hello.you.dm, false, what + ": a player joins after another start");
  }
  await new Promise(r => setTimeout(r, 40)); assert.ok(!fs.existsSync(seen), "the shared prototype was changed: " + (fs.existsSync(seen) && fs.readFileSync(seen, "utf8")));
});
