// Run from repository root: node --test app/tests/upgrade-0.7.0.test.js
// A game saved by the 0.7.0 release opens on today's server with nothing lost (roadmap Phase 11, upgrades). The fixtures were
// written by the real 0.7.0 server (the tag v0.7.0) with both campaigns mounted, playing a short Winter Wonderland night with
// generic heroes:
//   v0.7.0-game.json  the game's record, started from the DM dashboard (its DM key replaced by the test key's hash, as for 0.6.0)
//   v0.7.0.json       its save: two heroes of the guided builder (one wounded) in the Sanctum of the First Star, a fight a turn on,
//                     the party's list (a thing shown, a thing kept back), coins shown, experience points split, a session note,
//                     a pin and a sketch, and the campaign's own starting creatures and pins
// What 0.7.0 did not have (flying, the API's chat channel fields) works on the old save, and what is saved after playing on still
// holds everything the old save held. Going back from today's server to 0.7.0 is checked by hand in
// docs/integration-acceptance-2026-12-18.md (it needs the old server).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch, START_GAME_MS } = require("./server-test-kit.js");

const SAVES = path.join(__dirname, "fixtures", "saves");
const CAMPAIGNS = path.join(__dirname, "..", "..", "campaigns");
const fixture = name => JSON.parse(fs.readFileSync(path.join(SAVES, name + ".json"), "utf8"));
const KEY = "the test table key";
const skip = !fs.existsSync(path.join(CAMPAIGNS, "winter-wonderland")) && "no Winter Wonderland pack";
async function until(what, check, ms = 30000) {
  let last; const start = Date.now();
  for (;;) { try { const v = await check(); if (v) return v; } catch (e) { last = e; } if (Date.now() - start > ms) break; await new Promise(r => setTimeout(r, 20)); }
  assert.fail("did not happen: " + what + (last ? " (" + last.message + ")" : ""));
}
// Nothing lost: every value of the old save is in the new one at the same place; skip: places the playing-on changed.
function assertKept(want, got, at = "", skip = []) {
  if (skip.includes(at.slice(1))) return;
  if (want && typeof want === "object") {
    assert.ok(got && typeof got === "object" && Array.isArray(got) === Array.isArray(want), "lost or changed: " + at);
    for (const k of Object.keys(want)) assertKept(want[k], got[k], at + "." + k, skip);
    return;
  }
  assert.deepEqual(got, want, "lost or changed: " + at);
}

test("0.7.0: a Winter Wonderland night saved by the 0.7.0 release is listed, resumed with its key, plays on, and nothing is lost", { skip, timeout: 300000 }, async t => {
  const old = fixture("v0.7.0"), record = fixture("v0.7.0-game");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-upgrade-070-")), data = path.join(root, "data"), dir = path.join(data, "games", record.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(SAVES, "v0.7.0.json"), path.join(dir, "state.json"));
  fs.writeFileSync(path.join(dir, "game.json"), JSON.stringify(record));
  fs.cpSync(path.join(CAMPAIGNS, "winter-wonderland"), path.join(dir, "campaign"), { recursive: true }); // the game's pinned copy
  const s = server(t, { root, data, content: path.join(root, "no-content"), env: { CONTENT_PACKS_DIR: CAMPAIGNS }, lifeMs: 280000 });
  await s.start();
  const ask = async (p, body) => {
    const r = await fetch(s.base + p, { method: body ? "POST" : "GET", timeoutMs: START_GAME_MS, headers: { "x-game-key": KEY, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const out = await r.json(); assert.ok(r.ok, p + ": " + r.status + " " + JSON.stringify(out)); return out;
  };
  // listed as it was, and what it holds is told
  const listed = (await ask("/api/games")).games.find(g => g.id === record.id);
  assert.ok(listed, "the 0.7.0 game is in the list");
  assert.deepEqual([listed.name, listed.joinCode, listed.createdAt, listed.campaign.ref], [record.name, record.joinCode, record.createdAt, "mounted/winter-wonderland"]);
  assert.deepEqual((await ask("/api/games/" + record.id)).heroes.sort(), old.sheets.filter(h => h.owner).map(h => h.name).sort());
  // resumed with its key
  assert.equal((await fetch(s.base + "/api/games/" + record.id + "/resume", { method: "POST", headers: { "x-game-key": "a wrong key" } })).status, 403);
  await ask("/api/games/" + record.id + "/resume", {});
  const screen = query => s.connect(s.base + "/api/events?" + query, (res, done) => {
    const sc = { messages: [], raw: "" }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => { sc.raw += chunk; rest += chunk; for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) { const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue; const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue; sc.messages.push(m); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); } } });
    sc.state = () => sc.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
  });
  const dm = await screen("role=dm&name=Test%20DM&gamekey=" + encodeURIComponent(KEY));
  assert.equal(dm.hello.game.id, record.id);
  const st = dm.hello.state, map = old.map;
  assert.equal(st.map, map);
  assert.deepEqual(st.sheets.map(h => [h.id, h.name, h.owner, h.room, h.hp, h.hpMax, h.xp]), old.sheets.map(h => [h.id, h.name, h.owner, h.room, h.hp, h.hpMax, h.xp]), "the heroes, their wounds and points");
  assert.deepEqual(st.tokens.map(k => [k.id, k.map, k.x, k.y, !!k.hidden]), old.tokens.map(k => [k.id, k.map, k.x, k.y, !!k.hidden]), "every token where it stood");
  assert.deepEqual([st.init[map].round, st.init[map].turn, st.init[map].order.map(o => o.name)], [old.init[map].round, old.init[map].turn, old.init[map].order.map(o => o.name)], "the fight");
  assert.deepEqual(st.party.items.map(x => [x.name, x.qty, !!x.shown]), [["Star Lantern", 1, true], ["Hidden Map", 1, false]]);
  assert.deepEqual(st.party.coins, old.party.coins);
  assert.deepEqual(st.party.notes, old.party.notes);
  assert.ok(st.pins[map].some(p => p.title === "Frozen chest" && p.shown), "the pin");
  assert.equal(st.drawings[map][0].text, "Frost");
  // a player: their hero, the shown thing, never the kept one nor the DM's notes
  const two = await screen("role=player&name=Player%20Two&hero=hero-b&code=" + record.joinCode);
  const ps = two.hello.state;
  assert.deepEqual(ps.party.items.map(x => x.name), ["Star Lantern"]);
  assert.ok(!two.raw.includes("Hidden Map") && !two.raw.includes("The party reached the sanctum."), "the DM's list and notes stay the DM's");
  // play on: the fight moves, a thing is taken, and what 0.7.0 did not have works on the old game
  const act = async (sc, a) => { const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "content-type": "application/json", "x-connection": sc.id }, body: JSON.stringify(a) }); const text = await r.text(); assert.ok(r.status < 300, a.type + ": " + r.status + " " + text); return text; };
  await act(dm, { type: "initNext", map });
  const lantern = st.party.items.find(x => x.name === "Star Lantern");
  await act(two, { type: "partyTake", id: lantern.id, sheetId: "hero-b", qty: 1 });
  assert.match(await act(dm, { type: "tokenFly", id: st.tokens.find(k => k.sheetId === "hero-a").id, feet: 15 }), /flies at 15 ft/);
  await act(two, { type: "chat", text: "for the DM only", dmOnly: true });
  const mark = "saved " + crypto.randomBytes(3).toString("hex");
  await act(dm, { type: "chat", text: mark });
  const saved = await until("the game is saved", () => { const g = JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8")); return g.chat.some(e => e.text === mark) && g; });
  // nothing lost: the old save is all there, but for the turn that moved, the thing taken and the hero who took it
  assertKept({ ...old, chat: [] }, { ...saved, chat: [] }, "", ["init", "party.items", "sheets", "tokens", "movementLedger"]);
  for (const line of old.chat) assert.ok(saved.chat.some(e => e.text === line.text && e.t === line.t), "a chat line is kept: " + line.text);
  assert.deepEqual(saved.sheets.map(h => [h.id, h.hp, h.hpMax, h.xp]), old.sheets.map(h => [h.id, h.hp, h.hpMax, h.xp]));
  assert.deepEqual(saved.tokens.map(k => k.id), old.tokens.map(k => k.id));
  assert.equal(saved.tokens.find(k => k.sheetId === "hero-a").fly, 15);
  assert.deepEqual(saved.party.items.map(x => x.name), ["Hidden Map"], "the lantern went to the hero");
  assert.equal(saved.chat.find(e => e.text === "for the DM only").toDM, true);
  // the game's record is unchanged, but for when it was last played
  const rec = JSON.parse(fs.readFileSync(path.join(dir, "game.json"), "utf8"));
  assertKept({ ...record, lastPlayedAt: null }, { ...rec, lastPlayedAt: null });
});
