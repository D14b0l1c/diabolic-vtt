// Run from repository root: node --test app/tests/campaign-send.test.js
// What the DM changed in a game being played, put into the campaign of the library when the DM asks (engine/campaign-send.js,
// docs/campaign-creator.md, "Into the library"), through the server's routes.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Package = require("../engine/campaign-package.js");
const Creator = require("../engine/campaign-creator.js");
const { copyPack } = require("../engine/game-library.js");
const Send = require("../engine/campaign-send.js");
const Brew = require("../engine/homebrew-builder.js");
const { apiFixture } = require("./api-test-kit.js");

const STARTER = path.join(__dirname, "..", "..", "VTT Engine", "Starter Campaign"), H = { "content-type": "application/json" }, json = r => r.json();
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-send-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const read = (dir, rel = "") => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(e => e.isDirectory() ? read(dir, path.posix.join(rel, e.name)) : [[path.posix.join(rel, e.name), fs.readFileSync(path.join(dir, rel, e.name), "base64")]]);
const wraith = { role: "monster", name: "Bog Wraith", ac: 12, hp: 16, attacks: [{ name: "Claw", kind: "melee", damage: "1d6+2", damageType: "cold" }] };
const picture = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

// an imported campaign, a game of it, and its DM
async function table(t) {
  const f = await apiFixture(t), zip = path.join(tmp(t), "a.zip"); Package.writeZip(zip, read(STARTER).map(([name, b]) => ({ name: "Tale/" + name, read: () => Buffer.from(b, "base64") })));
  const { id } = await json(await fetch(f.base + "/api/library/import", { method: "POST", headers: { "content-type": "application/zip" }, body: fs.readFileSync(zip) })), ref = "custom/" + id;
  const play = async mode => { const { game, dmKey } = await json(await f.post("/api/games", { campaign: ref, ...(mode ? { mode } : {}) }, { ...H, ...(play.key ? { "x-game-key": play.key } : {}) })); play.key = [play.key, dmKey].filter(Boolean).join(","); return { game, dmKey }; };
  return { f, ref, lib: path.join(f.data, "campaigns", "custom", id), play, keys: () => ({ "x-game-key": play.key }) };
}

test("the DM of a running game puts chosen changes into the library; nothing else goes there", async t => {
  const { f, ref, lib, play, keys } = await table(t), before = read(lib);
  const session = await play("authoring"), { game, dmKey } = await play();
  const dm = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(dmKey)), player = await f.screen("player", "Pat", "&code=" + game.joinCode), as = c => ({ ...H, "x-connection": c.id });
  const look = async () => { const r = await f.get("/api/creator/library", as(dm)); assert.equal(r.status, 200); return r.json(); }, put = (b, c = dm) => f.post("/api/creator/library", b, as(c));
  const first = await look();
  assert.deepEqual([first.campaign.ref, first.campaign.own, first.items, first.only], [ref, true, [], []], "a game that was just started has nothing of its own");
  for (const [p, b] of [["creature", wraith], ["goal", { chapter: "Main story", title: "Drain the bog", required: true }], ["event", { area: "The bog", title: "Fog rises", readAloud: "Grey." }], ["handout", { name: "A wet letter", text: "Help." }],
    ["handout", { name: "Slow swimming", text: "Half speed.", houseRule: true }], ["rule", { kind: "weapon", name: "Reed spear", category: "simple", weaponKind: "melee", damage: "1d6", damageType: "piercing" }], ["settings", { title: "The Drowned Tale" }]]) assert.equal((await f.post("/api/creator/" + p, b, as(dm))).status, 200, p);
  assert.equal((await fetch(f.base + "/api/map-upload", { method: "POST", headers: { "content-type": "image/png", "x-connection": dm.id, "x-map-name": "Sunken Hall" }, body: picture })).ok, true);
  assert.equal((await f.post("/api/action", { who: "Dana", role: "dm", type: "add", name: "Bog Wraith", kind: "monster", map: (await json(await f.get("/api/catalog", as(dm)))).maps[0].url, x: .5, y: .5, url: "", hpMax: 16 }, as(dm))).ok, true);
  const seen = await look(), of = name => seen.items.find(i => i.name === name);
  assert.deepEqual(seen.items.map(i => [i.group, i.name, i.change]), [["Campaign", "Name, look and features", "changed"], ["Maps", "Sunken Hall", "new"], ["Monsters and people", "Bog Wraith", "new"], ["Goals", "Drain the bog", "new"], ["Events", "Fog rises", "new"], ["Handouts", "A wet letter", "new"], ["House rules", "Slow swimming", "new"], ["Items, spells and other options", "Reed spear", "new"]]);
  assert.equal(seen.items[0].note, "title"); assert.equal(seen.items.some(i => i.newer), false);
  assert.deepEqual(read(lib), before, "looking changes nothing");
  // who may not
  assert.equal((await put({ to: "same", keys: [of("Bog Wraith").key], seen: seen.seen }, player)).status, 403); assert.equal((await f.get("/api/creator/library", as(player))).status, 403);
  for (const [b, status, code] of [[{ to: "same", keys: [], seen: seen.seen }, 400, "BAD_REQUEST"], [{ to: "there", keys: ["settings"], seen: seen.seen }, 400, "BAD_REQUEST"], [{ to: "same", keys: ["settings"], seen: "old" }, 409, "CHANGED"], [{ to: "same", keys: ["note:../../x"], seen: seen.seen }, 409, "CHANGED"]]) {
    const r = await put(b); assert.deepEqual([r.status, (await r.json()).error.code], [status, code]);
  }
  assert.deepEqual(read(lib), before);
  // all but the title
  const sent = await put({ to: "same", keys: seen.items.filter(i => i.key !== "settings").map(i => i.key), seen: seen.seen }), out = await sent.json(); assert.equal(sent.status, 200, JSON.stringify(out));
  assert.equal(out.sent.length, 7); assert.equal(out.left, 0);
  const sessionDir = path.join(f.data, "games", session.game.id, "campaign");
  for (const dir of [lib, sessionDir]) {
    assert.ok(Creator.listCreatures(dir).some(c => c.name === "Bog Wraith" && c.attacks.length === 1), dir); assert.ok(Creator.listGoals(dir).some(g => g.title === "Drain the bog" && g.required));
    assert.ok(Creator.listHandouts(dir).some(h => h.name === "Slow swimming" && h.houseRule)); assert.ok(Creator.listHandouts(dir).some(h => h.name === "A wet letter" && !h.houseRule)); assert.ok(Creator.listRules(dir).entries.some(e => e.name === "Reed spear"));
    assert.ok(fs.readFileSync(path.join(dir, "Lairs", "images", "Sunken Hall map.png")).equals(picture)); assert.notEqual(Creator.getSettings(dir).title, "The Drowned Tale");
    assert.equal(Creator.validatePack(dir).ok, true); assert.doesNotMatch(JSON.stringify(read(dir).filter(([n]) => n === "content/game-start.json").map(([, b]) => Buffer.from(b, "base64").toString())), /Bog Wraith/, "no token of the game goes along");
  }
  assert.deepEqual(fs.readdirSync(path.dirname(lib)), [path.basename(lib)], "nothing is left lying beside it");
  assert.deepEqual((await look()).items.map(i => i.key), ["settings"], "what went is not offered again");
  // a new game has it, and the Create session can still be saved and has it too
  const next = await play(); assert.ok(Creator.listCreatures(path.join(f.data, "games", next.game.id, "campaign")).some(c => c.name === "Bog Wraith"));
  assert.equal((await f.post("/api/games/" + session.game.id + "/resume", {}, { ...H, ...keys() })).status, 200);
  const maker = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(session.dmKey)); assert.equal((await f.get("/api/creator/library", as(maker))).status, 409, "a Create session has Save to library");
  assert.equal((await f.post("/api/games/" + session.game.id + "/save-to-library", {}, { ...H, ...keys() })).status, 200);
  assert.ok(Creator.listCreatures(lib).some(c => c.name === "Bog Wraith")); assert.ok(fs.existsSync(path.join(lib, "Lairs", "images", "Sunken Hall map.png")));
});

test("a campaign that came with the server is not changed: the changes go into a new one", async t => {
  const f = await apiFixture(t), { game, dmKey } = await json(await f.post("/api/games", { campaign: (await json(await f.get("/api/library/campaigns")))[0].ref }, H)), dm = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(dmKey)), as = { ...H, "x-connection": dm.id };
  assert.ok(game.id); assert.equal((await f.post("/api/creator/creature", wraith, as)).status, 200);
  const seen = await json(await f.get("/api/creator/library", as)); assert.equal(seen.campaign.own, false); const key = seen.items.find(i => i.name === "Bog Wraith").key;
  assert.equal((await json(await f.post("/api/creator/library", { to: "same", keys: [key], seen: seen.seen }, as))).error.code, "READ_ONLY_CAMPAIGN");
  const r = await f.post("/api/creator/library", { to: "new", title: "Our own tale", keys: [key], seen: seen.seen }, as), out = await json(r); assert.equal(r.status, 200, JSON.stringify(out));
  assert.deepEqual([out.campaign.title, out.campaign.kind, out.sent], ["Our own tale", "custom", ["Bog Wraith"]]);
  const refused = await f.post("/api/creator/library", { to: "new", title: "Never", keys: ["creature:monster/None"], seen: seen.seen }, as); assert.equal(refused.status, 409);
  assert.deepEqual((await json(await f.get("/api/library/campaigns"))).filter(c => c.kind === "custom").map(c => c.title), ["Our own tale"], "a refused one leaves no campaign behind");
});

test("what was changed on both sides is marked, a Create session keeps its own work, and a refused thing changes nothing", t => {
  const root = tmp(t), [from, to, session] = ["game", "library", "session"].map(n => path.join(root, n)); for (const d of [from, to, session]) copyPack(STARTER, d);
  Creator.putCreature(to, wraith); Creator.putCreature(from, { ...wraith, hp: 30 }); Creator.putCreature(session, { ...wraith, hp: 44 }); Creator.putHandout(to, { name: "Only there", text: "x" });
  const game = { creatures: [{ id: "a", name: "Mire Hound", note: "Big dog.", profile: { ...JSON.parse(fs.readFileSync(path.join(from, "content", "monster-profiles", "Bog Wraith.json"), "utf8")), name: "Mire Hound" } }], entries: [{ kind: "spell", id: "c", name: "Broken", data: { level: 77 } }], maps: [] };
  const seen = Send.look({ from, to, game, since: 0 });
  assert.deepEqual(seen.items.map(i => [i.name, i.change, i.newer]), [["Bog Wraith", "changed", true], ["Mire Hound", "new", false]]);
  assert.deepEqual([seen.only, seen.kept], [["Only there"], ["Broken"]]);
  assert.equal(Send.look({ from, to, game, since: Date.now() + 1e6 }).items[0].newer, false);
  const out = Send.send({ from, to, game, keys: seen.items.map(i => i.key), seen: seen.seen, sessions: [session] });
  assert.deepEqual([out.sent, out.left], [["Bog Wraith", "Mire Hound"], 1]);
  const hp = d => Creator.listCreatures(d).find(c => c.name === "Bog Wraith").hp; assert.deepEqual([hp(to), hp(session)], [30, 44]);
  assert.ok(Creator.listCreatures(session).some(c => c.name === "Mire Hound")); assert.ok(Creator.listHandouts(to).some(h => h.name === "Only there"), "nothing is taken out");
  assert.deepEqual(Send.look({ from, to, game, since: 0 }).items, []);
  // the library has a person of that name: refused, with everything as it was, also what came before it in the list
  Creator.putCreature(from, { ...wraith, name: "Ada" }); Creator.putHandout(from, { name: "Another", text: "y" }); Creator.putCreature(to, { role: "npc", name: "Ada", ac: 10, hp: 4 });
  const before = [read(to), read(session)], again = Send.look({ from, to, game, since: 0 });
  assert.throws(() => Send.send({ from, to, game, keys: again.items.map(i => i.key), seen: again.seen, sessions: [session] }), e => e.code === "NAME_TAKEN"); assert.deepEqual([read(to), read(session)], before);
  assert.deepEqual(fs.readdirSync(root).sort(), ["game", "library", "session"]);
});

test("classes, conditions, NPCs, effects and packs added to a game go into the campaign, with what they need", t => {
  const root = tmp(t), [from, to, session] = ["game", "library", "session"].map(n => path.join(root, n)); for (const d of [from, to, session]) copyPack(STARTER, d);
  const all = Brew.readCampaign(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "homebrew-samples", "lamp-keepers.json"), "utf8")).entries, named = n => all.find(e => e.name === n), have = d => Creator.readHomebrew(d).entries;
  const satchel = named("Keeper's Satchel"), lens = named("Signal Lens"), entries = JSON.parse(JSON.stringify(all)), game = { creatures: [], entries, maps: [] }, look = () => Send.look({ from, to, game });
  const send = names => { const s = look(); return Send.send({ from, to, game, keys: s.items.filter(i => names.includes(i.name)).map(i => i.key), seen: s.seen, sessions: [session] }); };
  const first = look(); assert.deepEqual(first.kept, []); assert.deepEqual(first.items.map(i => i.name).sort(), all.map(e => e.name).sort());
  send(["Keeper's Satchel"]); for (const d of [to, session]) assert.deepEqual(have(d).map(e => e.name).sort(), ["Keeper's Satchel", "Signal Lens"], "with what the pack holds");
  assert.ok(!look().items.some(i => ["Keeper's Satchel", "Signal Lens"].includes(i.name)), "what came along is not offered again");
  send(all.map(e => e.name)); assert.deepEqual(look().items, []); assert.equal(Creator.validatePack(to).ok, true); for (const n of ["Lamplighter", "Mira Tallow", "Tar-soaked", "Steady Light"]) assert.ok(have(to).some(e => e.name === n), n);
  // what a thing needs is there otherwise: it is changed only when it is ticked too
  entries.find(e => e.id === satchel.id && e.kind === "item").data.text = "Heavier."; entries.find(e => e.id === lens.id && e.kind === "item").data.text = "Cracked.";
  assert.deepEqual(look().items.map(i => [i.name, i.change]).sort(), [["Keeper's Satchel", "changed"], ["Signal Lens", "changed"]]);
  send(["Keeper's Satchel"]); assert.deepEqual(look().items.map(i => i.name), ["Signal Lens"]); assert.equal(have(to).find(e => e.id === lens.id).data.text, lens.data.text);
  send(["Signal Lens"]); assert.equal(have(to).find(e => e.id === lens.id).data.text, "Cracked.");
  // a game that has none of them names them, and takes nothing out
  copyPack(to, path.join(root, "new")); game.entries = []; assert.ok(look().only.includes("Lamplighter")); const next = Send.look({ from: path.join(root, "new"), to, game }); assert.deepEqual([next.items, next.only], [[], []], "a new game of the campaign has nothing of its own");
});

test("improvised actions of a game go into its campaign, and from there into the library", async t => {
  const { f, lib, play } = await table(t), { game, dmKey } = await play(), dm = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(dmKey)), pat = await f.screen("player", "Pat", "&code=" + game.joinCode), as = c => ({ ...H, "x-connection": c.id });
  const act = async a => { const r = await f.post("/api/action", a, as(dm)); assert.ok(r.ok, await r.clone().text()); };
  const maps = (await json(await f.get("/api/catalog", as(dm)))).maps, map = maps[0], view = async () => json(await f.get("/api/improvised?map=" + encodeURIComponent(map.url), as(dm)));
  await act({ type: "improvSet", settings: { nearMiss: true } }); await act({ type: "improvSet", map: map.url, thing: { kind: "fire", name: "Brazier", x: 0.5, y: 0.5 } });
  await act({ type: "improvSet", action: { name: "Ring the dinner bell", kind: "check", skill: "Performance", success: [{ do: "tell", text: "They all look up." }] } });
  const seen = await json(await f.get("/api/creator/library", as(dm))), item = seen.items.find(i => i.key === "improvised"); assert.match(item.name, /Improvised actions/);
  assert.equal((await f.post("/api/creator/library", { to: "same", keys: ["improvised"], seen: seen.seen }, as(dm))).status, 200);
  const kept = JSON.parse(fs.readFileSync(path.join(lib, "content", "improvised-actions.json"), "utf8")); assert.equal(kept.actions[0].name, "Ring the dinner bell"); assert.equal(Object.values(kept.things)[0][0].name, "Brazier"); assert.deepEqual(kept.settings, { nearMiss: true });
  assert.equal((await f.post("/api/creator/improvised", {}, as(pat))).status, 403);
  assert.equal((await f.post("/api/creator/improvised", { file: { version: 1, actions: [{ name: "Broken" }] } }, as(dm))).status, 400);
  assert.equal((await f.post("/api/creator/improvised", { file: { version: 1, actions: [] } }, as(dm))).status, 200); assert.equal((await view()).things[0].name, "Brazier", "a file of one's own leaves what the game holds alone");
  const saved = await f.post("/api/creator/improvised", {}, as(dm)); assert.equal(saved.status, 200, await saved.clone().text());
  const v = await view(); assert.equal(v.things[0].from, "campaign"); assert.equal(v.actions.find(a => a.name === "Ring the dinner bell").from, "campaign"); assert.equal(v.settings.nearMiss, true); assert.deepEqual(v.own.game, {});
  // a new game of the library's campaign starts with it
  const next = await play(), dm2 = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(next.dmKey)); const two = await json(await f.get("/api/improvised?map=" + encodeURIComponent(map.url), as(dm2)));
  assert.equal(two.settings.nearMiss, true); assert.ok(two.actions.some(a => a.name === "Ring the dinner bell"));
});
