// Phase 7: controls whose result the server decides. A screen shows what the server keeps, not what a control guessed.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8");

// The page's own "+ Blank sheet" handler, run with the page's globals stubbed.
function newCharHandler(answer) {
  const src = read("sheet.js");
  const start = src.indexOf('$("#newChar").onclick');
  const end = src.indexOf("\n};", start);
  assert.ok(start > 0 && end > start, "sheet.js has the + Blank sheet handler");
  const sent = [], log = { closed: 0, drawn: 0, opened: [] };
  const ctx = {
    me: { role: "player", name: "Tester" }, state: { sheets: [{ id: "other", name: "Kept" }] }, cur: null, sent, log,
    dirty: { clear() {} }, newId: () => "new-1",
    sendTold: a => { sent.push(a); return Promise.resolve(answer); },
    openSheet: id => { log.opened.push(id); ctx.cur = { id }; },
    closeSheet: () => { log.closed++; ctx.cur = null; },
    renderSheets: () => { log.drawn++; },
    isDM: () => false, switchHero: () => {},
  };
  const els = {};
  ctx.$ = sel => (els[sel] = els[sel] || {});
  vm.createContext(ctx);
  vm.runInContext("var cur = null;\n" + src.slice(start, end + 3).replace(/\bcur\b/g, "globalThis.cur"), ctx);
  return { click: () => els["#newChar"].onclick(), ctx, sent, log };
}

test("a new sheet the server refuses leaves this screen's list and closes; one it takes stays", async () => {
  const refused = newCharHandler({ ok: false, status: 400, message: "The game is full." });
  refused.click();
  assert.deepEqual(refused.sent.map(a => a.type), ["sheet"]);
  assert.deepEqual(refused.ctx.state.sheets.map(s => s.id), ["other", "new-1"], "shown at once while the server is asked");
  await new Promise(r => setImmediate(r));
  assert.deepEqual(refused.ctx.state.sheets.map(s => s.id), ["other"], "the sheet that was never made is gone");
  assert.equal(refused.log.closed, 1);
  assert.equal(refused.log.drawn, 1);

  const taken = newCharHandler({ ok: true, status: 204 });
  taken.click();
  await new Promise(r => setImmediate(r));
  assert.deepEqual(taken.ctx.state.sheets.map(s => s.id), ["other", "new-1"]);
  assert.equal(taken.log.closed, 0);
});

test("the new-campaign wizard sends the Rules the DM sees chosen", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "client", "index.html"), "utf8");
  const opts = [...html.matchAll(/<select id="wizRuleset"[^>]*>([\s\S]*?)<\/select>/g)];
  assert.equal(opts.length, 1, "one Rules choice in the wizard");
  const values = [...opts[0][1].matchAll(/value="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(values, ["5e-2014"], "the only rules a campaign can be made with");
  const src = read("dashboard.js");
  assert.match(src, /ruleset: \(\$\("#wizRuleset"\) \|\| \{\}\)\.value/, "the wizard's answers read the Rules choice");
  assert.match(src, /ruleset: ruleset \|\| Rulesets\.DEFAULT/, "the request sends it, the 2014 rules when there is none");
});
