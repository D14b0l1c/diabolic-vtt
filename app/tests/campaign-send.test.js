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
const GameLibrary = require("../engine/game-library.js"), { copyPack } = GameLibrary;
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

test("a campaign without a campaign.json gets the description written while playing", async t => {
  const f = await apiFixture(t), { dmKey } = await json(await f.post("/api/games", { campaign: (await json(await f.get("/api/library/campaigns")))[0].ref }, H)), dm = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(dmKey)), as = { ...H, "x-connection": dm.id };
  assert.equal(fs.existsSync(path.join(f.content, "campaign.json")), false, "as the Halloween campaign");
  assert.equal((await f.post("/api/creator/settings", { visionAtStart: true, description: "" }, as)).status, 200, "Save settings with nothing changed"); const quiet = (await json(await f.get("/api/creator/library", as))).items.find(i => i.key === "settings"); assert.doesNotMatch(quiet ? quiet.note : "", /description/, "nothing was written about it yet");
  assert.equal((await f.post("/api/creator/settings", { description: "Spooky and fun." }, as)).status, 200);
  const seen = await json(await f.get("/api/creator/library", as)), of = seen.items.find(i => i.key === "settings"); assert.ok(of, "the look of the campaign is in the list"); assert.match(of.note, /description/);
  const out = await json(await f.post("/api/creator/library", { to: "new", title: "Our mansion", keys: ["settings"], seen: seen.seen }, as)); assert.equal(out.campaign.title, "Our mansion", "the title the DM typed");
  assert.deepEqual((await json(await f.get("/api/library/campaigns"))).filter(c => c.kind === "custom").map(c => [c.title, c.description]), [["Our mansion", "Spooky and fun."]]);
});

test("the game goes on while the campaign is copied; a change of the library meanwhile is not lost", async t => {
  const root = tmp(t), [from, to] = ["game", "library"].map(n => path.join(root, n)), game = { maps: [] }; for (const d of [from, to]) copyPack(STARTER, d);
  Creator.putCreature(from, wraith);
  let turns = 0, on = true; (function turn() { turns++; if (on) setImmediate(turn); })();
  await Send.warm({ from, to, game }); const seen = Send.look({ from, to, game }), was = turns, copy = await GameLibrary.copyOf(to, path.join(root, "copy")); on = false;
  assert.ok(turns - was >= read(to).length, "between any two files others have their turn"); assert.deepEqual(read(copy.dir), read(to));
  // something the list does not name: only the copy is out of date
  fs.writeFileSync(path.join(to, "A new note.md"), "Written meanwhile."); const before = read(to);
  assert.throws(() => Send.send({ from, to, game, keys: seen.items.map(i => i.key), seen: seen.seen, copy }), e => e.code === "CHANGED"); assert.deepEqual(read(to), before);
});

test("only one change goes into the library at a time, and nothing is left of it, nor of one a stop cut short", async t => {
  const { f, lib, play } = await table(t), { dmKey } = await play(), dm = await f.screen("dm", "Dana", "&gamekey=" + encodeURIComponent(dmKey)), as = { ...H, "x-connection": dm.id };
  assert.equal((await f.post("/api/creator/creature", wraith, as)).status, 200);
  const seen = await json(await f.get("/api/creator/library", as)), put = () => f.post("/api/creator/library", { to: "same", keys: [seen.items[0].key], seen: seen.seen }, as);
  const answers = await Promise.all([put(), put()].map(async r => { const x = await r; return [x.status, (await x.json()).error?.code]; }));
  assert.deepEqual(answers.filter(a => a[0] === 200).length, 1, JSON.stringify(answers)); assert.ok(["BUSY", "CHANGED"].includes(answers.find(a => a[0] !== 200)[1]));
  assert.ok(Creator.listCreatures(lib).some(c => c.name === "Bog Wraith"));
  const left = dir => fs.readdirSync(dir).filter(n => n.startsWith(".campaign-copy-")); for (let i = 0; i < 100 && left(f.data).length; i++) await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(left(f.data), []);
  const data = tmp(t); fs.mkdirSync(path.join(data, ".campaign-copy-0123456789ab", "x"), { recursive: true }); GameLibrary.create({ dataDir: data, contentDir: STARTER }); assert.deepEqual(left(data), []);
});

test("the dashboard's copy and export let the game go on, are what they were, and take no half-changed campaign", async t => {
  const root = tmp(t), pack = path.join(root, "pack"); copyPack(STARTER, pack); fs.writeFileSync(path.join(pack, "Empty.md"), "");
  let turns = 0, on = true; (function turn() { turns++; if (on) setImmediate(turn); })();
  const about = { top: "tale" }, one = path.join(root, "one.zip"), two = path.join(root, "two.zip"), plain = Package.exportZip(pack, one, about), was = turns, out = await Package.exportZipMeanwhile(pack, two, about); on = false;
  assert.deepEqual(out, plain); assert.ok(fs.readFileSync(one).equals(fs.readFileSync(two)), "byte for byte the same ZIP"); assert.ok(turns - was >= plain.files);
  // changed while it is packed: once is packed again, always is refused, and nothing is left of it
  const open = fs.promises.open; let times = 0, most = 1; t.after(() => { fs.promises.open = open; });
  fs.promises.open = (...a) => { if (times++ < most) fs.writeFileSync(path.join(pack, "Meanwhile.md"), "x".repeat(times)); return open(...a); };
  await Package.exportZipMeanwhile(pack, two, about); assert.ok(Package.readZip(fs.readFileSync(two)).some(e => e.name === "tale/Meanwhile.md")); assert.equal(times, 2);
  most = 99; await assert.rejects(Package.exportZipMeanwhile(pack, path.join(root, "three.zip"), about), e => e.code === "CHANGED"); fs.promises.open = open;
  await assert.rejects(Package.exportZipMeanwhile(path.join(root, "gone"), two, { ...about, manifest: { version: 1 } }), e => e.code === "CHANGED"); assert.deepEqual(fs.readdirSync(root).filter(n => n.endsWith(".tmp")), []);
  // a copy of a campaign that was changed after it was made is not taken
  const data = tmp(t), lib = GameLibrary.create({ dataDir: data, contentDir: pack }), ref = lib.campaigns()[0].ref, copy = await GameLibrary.copyOf(pack, path.join(data, ".campaign-copy-0123456789ab"));
  fs.writeFileSync(path.join(pack, "Later.md"), "x"); assert.throws(() => lib.duplicateCampaign(ref, "Mine", { copy }), e => e.code === "CHANGED" && e.status === 409); assert.equal(lib.campaigns().length, 1);
  const good = await GameLibrary.copyOf(pack, path.join(data, ".campaign-copy-0123456789ac")), mine = lib.duplicateCampaign(ref, "Mine", { copy: good }); assert.equal(mine.title, "Mine"); assert.ok(fs.existsSync(path.join(mine.dir, "Later.md")));
});

test("what was changed on both sides is marked, a Create session keeps its own work, and a refused thing changes nothing", async t => {
  const aside = path.join(tmp(t), "copy"), copy = async to => { fs.rmSync(aside, { recursive: true, force: true }); return GameLibrary.copyOf(to, aside); };
  const root = tmp(t), [from, to, session] = ["game", "library", "session"].map(n => path.join(root, n)); for (const d of [from, to, session]) copyPack(STARTER, d);
  Creator.putCreature(to, wraith); Creator.putCreature(from, { ...wraith, hp: 30 }); Creator.putCreature(session, { ...wraith, hp: 44 }); Creator.putHandout(to, { name: "Only there", text: "x" });
  const game = { creatures: [{ id: "a", name: "Mire Hound", note: "Big dog.", profile: { ...JSON.parse(fs.readFileSync(path.join(from, "content", "monster-profiles", "Bog Wraith.json"), "utf8")), name: "Mire Hound" } }], entries: [{ kind: "spell", id: "c", name: "Broken", data: { level: 77 } }], maps: [] };
  const seen = Send.look({ from, to, game, since: 0 });
  assert.deepEqual(seen.items.map(i => [i.name, i.change, i.newer]), [["Bog Wraith", "changed", true], ["Mire Hound", "new", false]]);
  assert.deepEqual([seen.only, seen.kept], [["Only there"], ["Broken"]]);
  assert.equal(Send.look({ from, to, game, since: Date.now() + 1e6 }).items[0].newer, false);
  const out = Send.send({ from, to, game, keys: seen.items.map(i => i.key), seen: seen.seen, copy: await copy(to), sessions: [session] });
  assert.deepEqual([out.sent, out.left], [["Bog Wraith", "Mire Hound"], 1]);
  const hp = d => Creator.listCreatures(d).find(c => c.name === "Bog Wraith").hp; assert.deepEqual([hp(to), hp(session)], [30, 44]);
  assert.ok(Creator.listCreatures(session).some(c => c.name === "Mire Hound")); assert.ok(Creator.listHandouts(to).some(h => h.name === "Only there"), "nothing is taken out");
  assert.deepEqual(Send.look({ from, to, game, since: 0 }).items, []);
  // the library has a person of that name: refused, with everything as it was, also what came before it in the list
  Creator.putCreature(from, { ...wraith, name: "Ada" }); Creator.putHandout(from, { name: "Another", text: "y" }); Creator.putCreature(to, { role: "npc", name: "Ada", ac: 10, hp: 4 });
  const before = [read(to), read(session)], again = Send.look({ from, to, game, since: 0 });
  const second = await copy(to);
  assert.throws(() => Send.send({ from, to, game, keys: again.items.map(i => i.key), seen: again.seen, copy: second, sessions: [session] }), e => e.code === "NAME_TAKEN"); assert.deepEqual([read(to), read(session)], before);
  assert.deepEqual(fs.readdirSync(root).sort(), ["game", "library", "session"]);
});

test("classes, conditions, NPCs, effects and packs added to a game go into the campaign, with what they need", async t => {
  const root = tmp(t), [from, to, session] = ["game", "library", "session"].map(n => path.join(root, n)); for (const d of [from, to, session]) copyPack(STARTER, d);
  const all = Brew.readCampaign(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "homebrew-samples", "lamp-keepers.json"), "utf8")).entries, named = n => all.find(e => e.name === n), have = d => Creator.readHomebrew(d).entries;
  const satchel = named("Keeper's Satchel"), lens = named("Signal Lens"), entries = JSON.parse(JSON.stringify(all)), game = { creatures: [], entries, maps: [] }, look = () => Send.look({ from, to, game });
  const send = async names => { const s = look(), aside = path.join(root, "copy"); fs.rmSync(aside, { recursive: true, force: true }); return Send.send({ copy: await GameLibrary.copyOf(to, aside), from, to, game, keys: s.items.filter(i => names.includes(i.name)).map(i => i.key), seen: s.seen, sessions: [session] }); };
  const first = look(); assert.deepEqual(first.kept, []); assert.deepEqual(first.items.map(i => i.name).sort(), all.map(e => e.name).sort());
  await send(["Keeper's Satchel"]); for (const d of [to, session]) assert.deepEqual(have(d).map(e => e.name).sort(), ["Keeper's Satchel", "Signal Lens"], "with what the pack holds");
  assert.ok(!look().items.some(i => ["Keeper's Satchel", "Signal Lens"].includes(i.name)), "what came along is not offered again");
  await send(all.map(e => e.name)); assert.deepEqual(look().items, []); assert.equal(Creator.validatePack(to).ok, true); for (const n of ["Lamplighter", "Mira Tallow", "Tar-soaked", "Steady Light"]) assert.ok(have(to).some(e => e.name === n), n);
  // what a thing needs is there otherwise: it is changed only when it is ticked too
  entries.find(e => e.id === satchel.id && e.kind === "item").data.text = "Heavier."; entries.find(e => e.id === lens.id && e.kind === "item").data.text = "Cracked.";
  assert.deepEqual(look().items.map(i => [i.name, i.change]).sort(), [["Keeper's Satchel", "changed"], ["Signal Lens", "changed"]]);
  await send(["Keeper's Satchel"]); assert.deepEqual(look().items.map(i => i.name), ["Signal Lens"]); assert.equal(have(to).find(e => e.id === lens.id).data.text, lens.data.text);
  await send(["Signal Lens"]); assert.equal(have(to).find(e => e.id === lens.id).data.text, "Cracked.");
  // a game that has none of them names them, and takes nothing out
  copyPack(to, path.join(root, "new")); game.entries = []; assert.ok(look().only.includes("Lamplighter")); const next = Send.look({ from: path.join(root, "new"), to, game }); assert.deepEqual([next.items, next.only], [[], []], "a new game of the campaign has nothing of its own");
});

test("many things go at once with the same result as one by one, and a refusal says which thing it is about", t => {
  const root = tmp(t), [one, many] = ["one", "many"].map(n => path.join(root, n)); for (const d of [one, many]) copyPack(STARTER, d);
  const all = Brew.readCampaign(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "homebrew-samples", "lamp-keepers.json"), "utf8")).entries, put = dir => { for (const e of all) if (Brew.keptWhole(e)) Creator.addHomebrew(dir, [e, ...Brew.needs(e, all)], { replace: true }); else if (e.kind !== "monster" && !Creator.hasHomebrew(dir, e)) Creator.addRule(dir, Brew.forCampaign(e), { replace: true }); };
  put(one); Creator.together(many, () => put(many)); assert.ok(Creator.readRules(one).entries.length > 3); assert.deepEqual(read(many), read(one));
  const bow = { kind: "weapon", name: "Bow", category: "simple", weaponKind: "ranged", damage: "1d6", damageType: "piercing" };
  assert.throws(() => Creator.together(many, () => { Creator.addRule(many, bow); Creator.addHomebrew(many, [{ kind: "item", id: "sack", name: "Odd Sack", data: { text: "x", contents: [{ item: Brew.NAMESPACE + ":item:none", qty: 1 }] } }]); }), /Odd Sack|not/);
  assert.equal(Creator.listRules(one).problem, ""); assert.equal(Creator.validatePack(many).ok, true);
});

test("monster scaling and map encounters go into the campaign: the saved game's over its copy's, a monster of the builder's list by its name", async t => {
  const root = tmp(t), [from, to] = ["game", "library"].map(n => path.join(root, n)); for (const d of [from, to]) copyPack(STARTER, d);
  const wait = monster => ({ entries: [{ monster, spawn: { schemaVersion: 1, spawn: { mode: "fixed", count: 2 } } }], start: "arrive" });
  Creator.putScaling(from, { settings: { schemaVersion: 1, mode: "custom", difficulty: "story", encounters: { Hall: wait("srd-5-1:monster:ogre"), Road: wait("srd-5-1:monster:goblin") } } });
  const profile = { ...JSON.parse(fs.readFileSync(path.join(from, "content", "monster-profiles", fs.readdirSync(path.join(from, "content", "monster-profiles"))[0]), "utf8")), name: "Mire Hound" };
  const game = { creatures: [{ id: "a".repeat(32), name: "Mire Hound", note: "Big dog.", profile }], entries: [], maps: [], scaling: { schemaVersion: 1, difficulty: "hard", encounters: { Hall: wait("a".repeat(32)) } } };
  const seen = Send.look({ from, to, game }), item = seen.items.find(i => i.key === "scaling"); assert.equal(item.change, "new");
  Send.send({ from, to, game, keys: ["scaling"], seen: seen.seen, sessions: [], copy: await GameLibrary.copyOf(to, path.join(root, "copy")) });
  const out = JSON.parse(fs.readFileSync(path.join(to, "content", "scaling.json"), "utf8"));
  assert.equal(out.difficulty, "hard"); assert.equal(out.mode, "custom"); assert.equal(out.encounters.Hall.entries[0].monster, "campaign:monster:mire-hound"); assert.equal(out.encounters.Road.entries[0].monster, "srd-5-1:monster:goblin");
  assert.ok(!Send.look({ from, to, game }).items.some(i => i.key === "scaling"), "not offered again");
  assert.deepEqual(Creator.putScaling(to, { settings: null }), { settings: null }); assert.ok(!fs.existsSync(path.join(to, "content", "scaling.json")));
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
