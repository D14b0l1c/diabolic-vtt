const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
const client = fs.readFileSync(path.join(__dirname, "../client/lair-groups.js"), "utf8");

// the page's own reader of a refused request (app.js), which the dialog uses
const appSource = fs.readFileSync(path.join(__dirname, "../client/app.js"), "utf8");
const refusalText = vm.runInNewContext(appSource.slice(appSource.indexOf("async function refusalText(r)"), appSource.indexOf("\n}\n", appSource.indexOf("async function refusalText(r)")) + 3) + "refusalText", {});

test("sheet IDs are generated for missing or non-string IDs and valid IDs survive edits", () => {
  const source = server.slice(server.indexOf("const num ="), server.indexOf("// ---------- scaling ("));
  const cleanSheet = vm.runInNewContext(source + "\ncleanSheet", { crypto, require: p => require(path.resolve(__dirname, "..", p)) });
  const first = cleanSheet({ name: "First" });
  const second = cleanSheet({ name: "Second" });
  assert.match(first.id, /^[a-f0-9]{16}$/);
  assert.match(second.id, /^[a-f0-9]{16}$/);
  assert.notEqual(first.id, second.id);
  for (const id of [null, 123456, ["abcdef"], "", "bad id"]) {
    assert.match(cleanSheet({ id }).id, /^[a-f0-9]{16}$/);
  }
  assert.equal(cleanSheet({ id: "hero-123", name: "Edited" }).id, "hero-123");
  assert.equal(cleanSheet({ id: first.id }).id, first.id);
});

test("action endpoint returns the actual rejection reason", () => {
  const start = server.indexOf('if (p === "/api/action"');
  const end = server.indexOf('if (p === "/api/upload"', start);
  let status, message;
  const res = { writeHead(code) { status = code; }, end(value) { message = JSON.parse(value).error.message; } };
  vm.runInNewContext("(function(){ " + server.slice(start, end) + " })()", {
    p: "/api/action", req: { method: "POST" }, res,
    body(req, res, limit, cb) { cb('{"type":"lairGroupOpen"}'); },
    act() { throw Error("Unknown hero"); }, console: { error() {} },
    fail(res, code, _, text) { res.writeHead(code); res.end(JSON.stringify({ error: { code: _, message: text } })); }
  });
  assert.equal(status, 400);
  assert.equal(message, "Unknown hero");
});

test("lair group dialog displays the server rejection and re-enables its button", async () => {
  const button = {}, status = {}, map = "/test-map";
  const elements = {
    "#lairGroupMap": { value: map }, "#lairGroupMembers": { querySelectorAll() { return [{ value: "missing-hero" }]; } },
    "#lairGroupStatus": status, "#lairGroupOpen": button
  };
  vm.runInNewContext(client, {
    $: selector => elements[selector], isDM: () => true, refusalText,
    catalog: { maps: [{ url: map, note: "note" }], monsters: [{ name: "Creature", lair: "note" }] },
    state: {}, confirm: () => true,
    send: async () => ({ ok: false, text: async () => "Unknown hero" }),
    jumpTo() { assert.fail("Rejected group must not open"); }
  });
  await button.onclick();
  assert.equal(status.textContent, "Unknown hero");
  assert.equal(button.disabled, false);
});
