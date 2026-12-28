// Run from repository root: node --test app/tests/storage-notice.test.js
// The DM's notice about where the games are kept (app/client/storage-notice.js): shown as text, put away with OK until there is another one,
// and gone when the server has nothing to say. The server sends it to a DM only (storage/switch-server.test.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CLIENT = path.join(__dirname, "../client"), read = name => fs.readFileSync(path.join(CLIENT, name), "utf8");
function page(kept = new Map(), blocked = false) {
  const els = { "#storageNotice": { hidden: true }, "#storageNoticeText": { textContent: "" }, "#storageNoticeOk": {} };
  const localStorage = { getItem: k => { if (blocked) throw new Error("no"); return kept.get(k) ?? null; }, setItem: (k, v) => { if (blocked) throw new Error("no"); kept.set(k, v); } };
  const Notice = vm.runInNewContext(read("storage-notice.js") + "\nStorageNotice;", { $: s => els[s] || null, localStorage });
  return { Notice, kept, shown: () => !els["#storageNotice"].hidden && els["#storageNoticeText"].textContent, ok: () => els["#storageNoticeOk"].onclick() };
}

test("a notice is shown until it is put away, also after a reload, and another one is shown again", () => {
  const one = { id: "a1", text: "The games could not be moved <b>today</b>." }, p = page(); assert.equal(p.shown(), false);
  p.Notice.show(one); assert.equal(p.shown(), one.text); p.Notice.show(one); assert.equal(p.shown(), one.text);
  p.ok(); assert.equal(p.shown(), false); p.Notice.show(one); assert.equal(p.shown(), false);
  const again = page(p.kept); again.Notice.show(one); assert.equal(again.shown(), false); again.Notice.show({ id: "b2", text: "Another." }); assert.equal(again.shown(), "Another.");
  again.Notice.show(null); assert.equal(again.shown(), false, "nothing is wrong any more"); again.Notice.show(undefined); assert.equal(again.shown(), false);
});
test("a browser that keeps nothing still shows and hides it", () => { const p = page(undefined, true); p.Notice.show({ id: "a", text: "x" }); assert.equal(p.shown(), "x"); p.ok(); assert.equal(p.shown(), false); });
test("the page has its places, for the DM only, and loads it before the app", () => {
  const html = read("index.html"), app = read("app.js");
  assert.match(html, /<div id="storageNotice" class="dm-only" role="status" hidden><span id="storageNoticeText"><\/span> <button id="storageNoticeOk" class="mini" type="button" title="Put this notice away">OK<\/button><\/div>/);
  assert.ok(html.indexOf('src="storage-notice.js"') > 0 && html.indexOf('src="storage-notice.js"') < html.indexOf('src="app.js"')); assert.match(app, /StorageNotice\.show\(isDM\(\) && m\.game \? m\.game\.storageNotice : null\)/);
});
