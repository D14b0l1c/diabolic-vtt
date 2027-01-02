// Run from repository root: node --test app/tests/homebrew-creators-page.test.js
// The Homebrew Builder page has one list of all homebrew by creator: what the Workshop has installed, under each creator's name, and what was
// made here, under "Your homebrew", a name of the DM's own, or a creator's name with "Added here" (client/homebrew-list.js and homebrew-page.js,
// GET /api/homebrew-builder/creators, .../creators/entry, .../own, .../own/entry and /shelves, docs/homebrew-builder.md). A creator's collection
// is never changed, nothing shown leads outside the server, and a player is told only what the game's rules lists tell a player
// (GET /api/homebrew/by-creator).
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path");
const Whole = require("../client/homebrew-page.js"), List = require("../client/homebrew-list.js"), Strip = require("../client/homebrew-pictures.js"), Pictures = require("../engine/homebrew-pictures.js");
const { game, until } = require("./auth-kit.js");

const ROOT = path.join(__dirname, "../../homebrew"), W = "/api/v1/workshop", HB = "/api/homebrew-builder/creators", key = () => crypto.randomUUID();
const FOLDERS = ["icearrowgames", "dungeonmasterslair", "theforgottenguild"], CREATORS = ["Dungeon Masters Lair", "Icearrow Games", "The Forgotten Guild"];
const community = id => fs.readFileSync(path.join(ROOT, id, "collection.json")), packOf = id => JSON.parse(community(id).toString("utf8"));
const NAMED = [["icearrowgames", "Bloodstone Ring"], ["dungeonmasterslair", "Bubble Wand"], ["theforgottenguild", "Potion of Shifting Shadows"]];

test("the folder says whose collections came with the server, with or without pictures", t => {
  const shelf = Pictures.create({ dir: ROOT, warn: assert.fail }).creators();
  assert.deepEqual(shelf.map(c => c.creator).sort(), CREATORS);
  for (const id of FOLDERS) { const pack = packOf(id); assert.deepEqual(shelf.find(c => c.creator === pack.source.author), { creator: pack.source.author, link: pack.source.url, entries: pack.entries.length }); }
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "vtt-shelf-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "no-pictures")); fs.writeFileSync(path.join(dir, "no-pictures", "collection.json"), JSON.stringify({ source: { id: "no-pictures", author: "Somebody", url: "http://not-https.example/" }, entries: [{}, {}] }));
  fs.mkdirSync(path.join(dir, "empty")); fs.mkdirSync(path.join(dir, "nameless")); fs.writeFileSync(path.join(dir, "nameless", "collection.json"), JSON.stringify({ source: { id: "nameless" }, entries: [] }));
  assert.deepEqual(Pictures.create({ dir, warn: assert.fail }).creators(), [{ creator: "Somebody", link: "", entries: 2 }]);
  assert.deepEqual(Pictures.create({ dir: path.join(dir, "not-there"), warn: assert.fail }).creators(), []);
});

const NO_WAY_OUT = html => { assert.doesNotMatch(html, /https?:|www\.|target="_blank"|href="\/\//i, "nothing leads outside the server"); return html; };

test("one set of names for the kinds, capitalised, in one order: the Make row, the filter and the list", () => {
  assert.deepEqual(List.GROUPS.map(g => g[0]), ["Items", "Spells", "Creatures", "Species", "Classes", "Subclasses", "Feats", "Backgrounds", "Other"]);
  assert.deepEqual(Whole.KINDS.map(k => k[0]).sort(), [...require("../engine/homebrew-fields.js").KINDS, "monster"].filter((k, i, all) => all.indexOf(k) === i).sort(), "every kind the builders make has a name and a place");
  for (const [kind, name] of Whole.KINDS) { assert.match(name, /^[A-Z]/, kind); assert.equal(name, List.called(kind)); assert.ok(List.GROUPS.some(([t]) => t === List.groupOf(kind))); }
  assert.deepEqual(Whole.makeKinds("Items"), [["item", "Item"], ["magic-item", "Magic Item"], ["weapon", "Weapon"], ["armor", "Armor"]]); assert.deepEqual(Whole.makeKinds("Spells"), [["spell", "Spell"]]); assert.deepEqual(Whole.makeKinds("Species"), [["race", "Species"]]);
  assert.equal(List.groupOf("subclass"), "Subclasses"); assert.equal(List.groupOf("trap"), "Other"); assert.equal(List.groupOf("something-new"), "Other");
  const html = fs.readFileSync(path.join(__dirname, "../client/homebrew.html"), "utf8");
  for (const name of ["creator", "group", "kind", "title", "from"]) assert.match(html, new RegExp(`<label[^>]*>[A-Z][^<]* <(?:select|input) name="${name}"`), name + " has a label");
  assert.ok(html.indexOf('name="creator"') < html.indexOf('name="group"') && html.indexOf('name="group"') < html.indexOf('name="title"') && html.indexOf('name="title"') < html.indexOf('name="from"'), "Creator, Kind, Title, Start from");
  NO_WAY_OUT(html.slice(html.indexOf("<main"), html.indexOf("</main>")));
});

const entry = (kind, name, more = {}) => ({ key: "hb-a:" + kind + ":" + name.toLowerCase().replace(/ /g, "-"), kind, name, dmOnly: false, ...more });
const TOLD = { store: true, beside: [], creators: [
  { creator: "Mira's <Shop>", links: ["https://example.org/mira/?a=1&b=2", "javascript:alert(1)"], collections: [{ id: "a", version: "1.2.0", release: "rel_" + "a".repeat(32), inGame: true, entries: [entry("spell", "Big Glow"), entry("magic-item", "Glow Ring"), entry("item", "Candle"), entry("monster", "Glow Worm", { dmOnly: true }), entry("lore", "The Lamp Road")] }] },
  { creator: "Off Table", links: ["https://example.org/off"], collections: [{ id: "b", version: "1.0.0", release: "rel_" + "b".repeat(32), inGame: false, entries: [entry("race", "Mothfolk")] }] }] };
const OWN = { things: [{ kind: "spell", id: "spark-aaaaaa", name: "Spark", rev: 1 }, { kind: "feat", id: "keen-bbbbbb", name: "Keen", rev: 2, shelf: "Mira's <Shop>" }, { kind: "item", id: "rope-cccccc", name: "Rope", rev: 1, shelf: "My Press", dmOnly: true }], shelves: ["Empty Shelf", "My Press"] };

test("the list: your homebrew first, then every creator folded, the kinds as buttons, and what was added under a creator marked", () => {
  const sections = List.sectionsOf(TOLD, OWN);
  assert.deepEqual(sections.map(s => [s.creator, s.entries.length]), [["Your homebrew", 1], ["Empty Shelf", 0], ["Mira's <Shop>", 6], ["My Press", 1], ["Off Table", 1]]);
  assert.deepEqual(List.sectionsOf(TOLD, null).map(s => s.creator), ["Mira's <Shop>", "Off Table"], "a screen without the builders has the creators alone");
  const html = NO_WAY_OUT(List.listHtml(sections)), parts = html.split('<details class="hbl-maker"').slice(1), mira = parts[2];
  assert.equal(parts.length, 5); assert.ok(parts.every(x => !/^[^>]* open/.test(x)), "every creator starts folded");
  assert.match(mira, /<span class="hbl-name">Mira&#39;s &lt;Shop&gt;<\/span> <small>6 entries<\/small>/); assert.doesNotMatch(html, /javascript:|example\.org|version/);
  assert.deepEqual([...mira.matchAll(/<button type="button" class="hbl-tab" data-group="(\w+)" aria-pressed="false">\1 <small>(\d+)<\/small><\/button>/g)].map(m => [m[1], m[2]]), [["Items", "2"], ["Spells", "1"], ["Creatures", "1"], ["Feats", "1"], ["Other", "1"]]);
  assert.ok(mira.indexOf("Candle") < mira.indexOf("Glow Ring"), "by name within a kind"); assert.match(mira, /<b>Glow Ring<\/b> <small>Magic Item<\/small>/); assert.match(mira, /<b>Glow Worm<\/b> <small>Monster · Only the DM sees it<\/small>/);
  assert.match(mira, /<b>Keen<\/b> <small>Feat · Added here<\/small>/, "what the server's own DM filed under a creator says so"); assert.match(mira, /data-at="rel_a{32} hb-a:magic-item:glow-ring"/); assert.match(mira, /data-at="own feat\/keen-bbbbbb"/);
  assert.match(mira, /Installed, and in the open game\. <a href="\/">Open the table<\/a>/); assert.match(mira, /<details class="hbl-how"><summary>How to use it<\/summary>/); assert.match(parts[4], /switched off in the open game/);
  assert.match(parts[0], /Made on this server/); assert.match(parts[1], /Nothing yet/); assert.match(parts[3], /<b>Rope<\/b> <small>Item · Only the DM sees it<\/small>/);
  assert.match(List.listHtml(sections, { lead: e => (e.thing ? "<i>tick</i>" : ""), more: s => (s.named ? "<u>more</u>" : "") }), /<summary><i>tick<\/i><b>Spark<\/b>/);
  assert.equal(List.listHtml([]), "");

  const ring = { kind: "magic-item", name: "Glow Ring", creator: "Mira's <Shop>" };
  assert.ok(List.shows(ring, "", "")); assert.ok(List.shows(ring, " gLoW ", "Items")); assert.ok(List.shows(ring, "mira", "")); assert.ok(List.shows(ring, "magic item", "")); assert.ok(!List.shows(ring, "glow", "Spells")); assert.ok(!List.shows(ring, "candle", ""));
  const game = List.gameSections({ creators: [{ creator: "Mira", entries: [{ key: "hb-a:spell:x", kind: "spell", name: "X" }] }, { creator: "", entries: [{ key: "hb-homebrew-builder:feat:y", kind: "feat", name: "Y" }] }] });
  assert.deepEqual(game.map(s => [s.creator, s.entries[0].at]), [["Mira", "game hb-a:spell:x"], ["Made at this table", "game hb-homebrew-builder:feat:y"]]); NO_WAY_OUT(List.listHtml(game));
});

test("what can be done with an entry: a creator's is read only, your own is changed, copied, saved, added, filed and deleted", () => {
  const [mine, , mira] = List.sectionsOf(TOLD, OWN), ctx = { sharing: true, shelves: ["Mira's <Shop>", "My Press"], inGame: { "Mira's <Shop>": true, "Off Table": false } };
  const theirs = Whole.actionsHtml(mira.entries[0], {}, ctx); assert.match(theirs, /Already in the open game/); assert.doesNotMatch(theirs, /<button|<select/); assert.match(theirs, /cannot be changed here/);
  assert.match(Whole.actionsHtml({ creator: "Off Table", name: "Mothfolk", kind: "race" }, {}, ctx), /switched off in the open game/);
  const own = Whole.actionsHtml(mine.entries[0], {}, ctx); assert.deepEqual([...own.matchAll(/data-hbl-do="(\w+)"/g)].map(m => m[1]), ["open", "rename", "copy", "file", "add", "share", "shelf", "remove"]);
  assert.match(own, /<option value="" selected>Your homebrew<\/option><option value="Mira&#39;s &lt;Shop&gt;">/); assert.match(own, /aria-label="Add to a game or campaign: Spark"/);
  const added = Whole.actionsHtml(mira.entries.find(e => e.added), {}, ctx); assert.match(added, /<option value="Mira&#39;s &lt;Shop&gt;" selected>/);
  const shared = Whole.actionsHtml({ ...mine.entries[0], thing: { ...mine.entries[0].thing, keeper: "Ann" } }, {}, ctx); assert.deepEqual([...shared.matchAll(/data-hbl-do="(\w+)"/g)].map(m => m[1]), ["copy", "file", "add"], "another DM's is used, not changed");
});

test("a collection that is not installed is named, with how it gets here, and the switches when the server installs none", () => {
  const beside = [{ creator: "Mira's Shop", link: "https://example.org/mira", entries: 5 }, { creator: "No Link", link: "", entries: 1 }];
  const on = NO_WAY_OUT(Whole.noteHtml({ store: true, creators: [], beside })), off = NO_WAY_OUT(Whole.noteHtml({ store: false, creators: [], beside }));
  for (const html of [on, off]) { assert.match(html, /<b>Mira&#39;s Shop<\/b> · 5 entries/); assert.match(html, /<b>No Link<\/b> · 1 entry/); assert.match(html, /press <b>Install<\/b>/); }
  assert.match(on, /To install one/); assert.doesNotMatch(on, /WORKSHOP/);
  assert.match(off, /<code>WORKSHOP=1<\/code> and <code>WORKSHOP_STORE=1<\/code>/); assert.match(off, /<code>DVTT_WORKSHOP=1<\/code> and <code>DVTT_WORKSHOP_STORE=1<\/code>/);
  assert.equal(Whole.noteHtml({ store: false, creators: [], beside: [] }), ""); assert.equal(Whole.noteHtml({ store: true }), "");
});

test("an entry's card: a heading, whose it is once, its facts, the creator's words, its pictures, and no address", () => {
  const words = "It  glows <b>bright</b> & warm.\n\n- one\n- two", text = words + "\n\nCreated by Mira's Shop. Original post: https://example.org/p/one/";
  const set = { name: "Glow Ring", by: "Mira's Shop", page: "https://example.org/mira", post: "https://example.org/p/one/", pictures: ["/homebrew-pictures/miras-shop/glow-ring-art-1.webp", "https://evil.example/x.webp", "/homebrew-pictures/a/\"onerror=.webp"] };
  const html = NO_WAY_OUT(List.cardHtml({ kind: "magic-item", name: "Glow Ring", creator: "Mira's Shop", option: { kind: "magic-item", text, type: "ring", rarity: ["rare"], attunement: true, manual: ["charges: 3", "see https://example.org/more"] }, pictures: set }));
  const shown = /<div class="hbl-text">([\s\S]*?)<\/div>/.exec(html)[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  assert.equal(shown, words, "the creator's words, letter for letter, without the closing line that names the post"); assert.doesNotMatch(html, /<b>bright/);
  assert.match(html, /<h4>Glow Ring<\/h4><p class="hbl-whose">Magic Item · By Mira&#39;s Shop<\/p>/); assert.equal(html.match(/Mira&#39;s Shop/g).length, 2, "named once as the maker, once on the picture's button"); assert.doesNotMatch(html, /Original post|Created by/);
  assert.match(html, /<dl class="hbl-facts"><div><dt>Type<\/dt><dd>Ring<\/dd><\/div><div><dt>Rarity<\/dt><dd>Rare<\/dd><\/div><div><dt>Attunement<\/dt><dd>Required<\/dd><\/div><\/dl>/); assert.match(html, /Not worked out by the app: charges: 3; see\./);
  assert.equal(html.match(/<img/g).length, 1); assert.match(html, /<button type="button" class="hbl-pic" data-hbl-pic="\/homebrew-pictures\/miras-shop\/glow-ring-art-1\.webp"/); assert.doesNotMatch(html, /evil|onerror/);
  assert.doesNotMatch(List.cardHtml({ kind: "magic-item", name: "X", creator: "Y", option: { text: "T" }, pictures: { ...set, by: "" } }), /<img/);
  const spell = List.cardHtml({ kind: "spell", name: "Big Glow", creator: "Mira", option: { kind: "spell", level: 3, school: "evocation", classes: ["wizard"], castingTime: "1 action", range: "60 feet", components: ["V", "S"], duration: "1 minute", text: "Light." } });
  assert.deepEqual([...spell.matchAll(/<dt>([^<]+)<\/dt><dd>([^<]+)<\/dd>/g)].map(m => m[1] + "=" + m[2]), ["Level=3rd level", "School=Evocation", "Classes=wizard", "Casting time=1 action", "Range=60 feet", "Components=V, S", "Duration=1 minute"]);
  assert.match(List.cardHtml({ kind: "spell", name: "Dot", creator: "Mira", option: { kind: "spell", level: 0, text: "" } }), /<dd>Cantrip<\/dd>/);
  const worm = NO_WAY_OUT(List.cardHtml({ kind: "monster", name: "Glow Worm", creator: "Mira's Shop", page: "## Glow Worm\n\n*Small beast*\n\n| STR | DEX |\n|---|---|\n| 10 | 12 |\n\n- **Bite.** 1d4 <i>x</i>\n\nOriginal post: https://example.org/p/worm", credit: "Created by Mira's Shop. Original post: https://example.org/p/worm", pictures: null }));
  assert.match(worm, /<h5 class="hbl-h2">Glow Worm<\/h5><p><i>Small beast<\/i><\/p><table class="hbl-table"><tr><th>STR<\/th><th>DEX<\/th><\/tr><tr><td>10<\/td><td>12<\/td><\/tr><\/table><ul><li><b>Bite\.<\/b> 1d4 &lt;i&gt;x&lt;\/i&gt;<\/li><\/ul>/); assert.equal(worm.match(/Mira&#39;s Shop/g).length, 1);
  const added = List.cardHtml({ kind: "feat", name: "Keen", creator: "Mira", added: true, option: { kind: "feat", text: "Sharp." } }, { actions: "<button>Go</button>" });
  assert.match(added, /Feat · Added here under Mira · made on this server, not by Mira/); assert.match(added, /<footer class="hbl-actions"><button>Go<\/button><\/footer>/);
  assert.match(List.cardHtml({ kind: "feat", name: "Keen", creator: "Your homebrew", mine: true, from: "A copy from the free rules", option: { kind: "feat", text: "" } }), /Feat · Your homebrew · A copy from the free rules/); assert.match(List.cardHtml(null), /Reading/);
  assert.equal(List.shownText("See https://a.example/b now.\nSecond line."), "See now.\nSecond line."); assert.equal(List.shownText("Plain.\n\nMade by X! Original post: www.example.org/p"), "Plain."); assert.equal(List.shownText("  Indented\n   stays"), "  Indented\n   stays");
});

test("the pictures under an entry in a game, and Browse by creator, name the creator and lead nowhere outside", () => {
  const set = { name: "Glow Ring", by: "Mira's Shop", page: "https://example.org/mira", post: "https://example.org/p/one/", pictures: ["/homebrew-pictures/miras-shop/glow-ring-art-1.webp"] };
  const strip = NO_WAY_OUT(Strip.setHtml(set)); assert.match(strip, /<span class="hbp-by">By Mira&#39;s Shop<\/span>/); NO_WAY_OUT(Strip.viewHtml(set, 0, false));
  const browse = fs.readFileSync(path.join(__dirname, "../client/workshop.js"), "utf8"); assert.doesNotMatch(browse, /maker\.links/); assert.doesNotMatch(browse, /rel="noopener noreferrer"/);
});

async function table(t, env) {
  const s = await game(t, { mode: "trusted", env: { BUILDERS: "1", ...env } });
  s.screenNow = await s.screen(null, "role=dm&name=DM"); s.dm = { "x-connection": s.screenNow.id };
  s.install = async bytes => {
    const [, { id }] = await s.req(W + "/imports", { method: "POST", headers: { ...s.dm, "idempotency-key": key() }, body: { purpose: "content", fileName: "a.json", declaredBytes: bytes.length } });
    await fetch(s.base + W + "/imports/" + id + "/file", { method: "PUT", body: bytes, headers: s.dm });
    const [job, tag] = await until("checked", async () => { const [, j, r] = await s.req(W + "/imports/" + id, { headers: s.dm }); return j.state === "ready" && [j, r.headers.get("etag")]; });
    const [status, done] = await s.req(W + "/imports/" + id + "/install", { method: "POST", headers: { ...s.dm, "if-match": tag, "idempotency-key": key() }, body: { digest: job.preview.digest } });
    assert.equal(status, 201, JSON.stringify(done));
  };
  return s;
}

test("over HTTP: the three creators and what they made, without a joined screen, and only for the DM", { timeout: 180000 }, async t => {
  const s = await table(t, { WORKSHOP: "1", WORKSHOP_STORE: "1" });
  const [, before] = await s.req(HB); assert.equal(before.store, true); assert.deepEqual(before.creators, []); assert.deepEqual(before.beside.map(c => c.creator).sort(), CREATORS, "they came with the server and are not installed");
  for (const id of FOLDERS) await s.install(community(id));

  const [status, told] = await s.req(HB); assert.equal(status, 200, JSON.stringify(told));
  assert.deepEqual(told.creators.map(c => c.creator), CREATORS); assert.deepEqual(told.beside, []); assert.ok(told.creators.every(c => c.collections.every(x => x.inGame)), "what is installed is in the game");
  for (const id of FOLDERS) { const pack = packOf(id), maker = told.creators.find(c => c.creator === pack.source.author); assert.deepEqual(maker.links, [pack.source.url]); assert.equal(maker.collections[0].entries.length, pack.entries.length); assert.equal(maker.collections[0].version, pack.packVersion); }
  assert.deepEqual(told.creators, (await s.req(W + "/browse", { headers: s.dm }))[1].creators, "the same list the game's Browse by creator has");

  const html = NO_WAY_OUT(List.listHtml(List.sectionsOf(told, null)));
  for (const [id, name] of NAMED) {
    const pack = packOf(id), raw = pack.entries.find(e => e.name === name), maker = told.creators.find(c => c.creator === pack.source.author), listed = maker.collections[0].entries.find(e => e.name === name);
    assert.ok(raw && listed, name); assert.ok(html.includes(`<b>${name}</b>`), name);
    const [ok, card] = await s.req(HB + "/entry?release=" + maker.collections[0].release + "&key=" + encodeURIComponent(listed.key)); assert.equal(ok, 200, JSON.stringify(card));
    assert.deepEqual([card.name, card.creator, card.kind], [name, pack.source.author, raw.kind]); assert.equal(card.option.text, raw.data.text, name + ": the creator's words as the file has them");
    assert.equal(card.pictures.by, pack.source.author); assert.ok(card.pictures.pictures.length && card.pictures.pictures.every(u => u.startsWith("/homebrew-pictures/" + id + "/")), name + " has its pictures");
    const shown = NO_WAY_OUT(List.cardHtml(card)); assert.ok(shown.includes("<img"), name); assert.ok(shown.includes(List.shownText(raw.data.text).slice(0, 60).replace(/&/g, "&amp;").replace(/'/g, "&#39;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")), name + ": the creator's words"); assert.equal((await fetch(s.base + card.pictures.pictures[0])).status, 200);
  }
  const monster = told.creators[2].collections[0].entries.find(e => e.kind === "monster"), [, page] = await s.req(HB + "/entry?release=" + told.creators[2].collections[0].release + "&key=" + encodeURIComponent(monster.key)); assert.ok(page.page.includes(monster.name), "a creature has its stat block");

  const code = ([st, out]) => [st, out.error && out.error.code];
  assert.deepEqual(code(await s.req(HB + "/entry?release=rel_" + "0".repeat(32) + "&key=hb-icearrowgames:magic-item:none")), [404, "NOT_FOUND"]); assert.deepEqual(code(await s.req(HB + "/entry")), [404, "NOT_FOUND"]);
  for (const p of [HB, HB + "/entry"]) assert.deepEqual(code(await s.req(p, { method: "POST", body: {} })), [405, "METHOD_NOT_ALLOWED"]);
  const player = await s.screen(null, "role=player&name=Ann"); for (const p of [HB, HB + "/entry"]) assert.deepEqual(code(await s.req(p, { headers: { "x-connection": player.id } })), [403, "DM_REQUIRED"], "the DM's");
});

test("a server that installs nothing still says whose homebrew came with it; protected mode tells only the DM", { timeout: 120000 }, async t => {
  const off = await table(t, {}), [status, told] = await off.req(HB); assert.equal(status, 200, JSON.stringify(told));
  assert.equal(told.store, false); assert.deepEqual(told.creators, []); assert.deepEqual(told.beside.map(c => c.creator).sort(), CREATORS); assert.match(Whole.noteHtml(told), /WORKSHOP_STORE=1/);
  assert.equal((await off.req(HB + "/entry?release=rel_" + "0".repeat(32) + "&key=x"))[0], 404);
  assert.deepEqual((await (await game(t, { mode: "trusted", env: {} })).req(HB))[1].error.code, "BUILDERS_OFF");

  const s = await game(t, { env: { BUILDERS: "1", WORKSHOP: "1", WORKSHOP_STORE: "1" } }), dm = await s.dmLogin(), ann = await s.player(dm, "Ann");
  assert.equal((await s.req(HB))[0], 401); assert.equal((await s.req(HB, { cookie: ann.cookie }))[0], 403); assert.equal((await s.req(HB + "/entry", { cookie: ann.cookie }))[0], 403);
  const [ok, mine] = await s.req(HB, { cookie: dm }); assert.equal(ok, 200, JSON.stringify(mine)); assert.equal(mine.store, true);
});

test("over HTTP: what is made here is filed under a name of the DM's own or under a creator, without touching the creator's collection", { timeout: 180000 }, async t => {
  const s = await table(t, { WORKSHOP: "1", WORKSHOP_STORE: "1" }), OWN = "/api/homebrew-builder/own", SHELVES = "/api/homebrew-builder/shelves", code = ([st, out]) => [st, out.error && out.error.code];
  await s.install(community("icearrowgames")); const [, before] = await s.req(HB), ice = before.creators[0].creator;
  assert.deepEqual((await s.req(OWN))[1], { things: [], shelves: [] });
  const spell = { name: "Spark", data: { text: "A spark.", level: 1, school: "evocation", castingTime: "1 action", range: "60 feet", components: ["V"], duration: "Instantaneous", classes: ["wizard"] } };
  const [c1, mine] = await s.req("/api/builder/spell", { method: "POST", body: spell }); assert.equal(c1, 201, JSON.stringify(mine));
  const [c2, under] = await s.req("/api/builder/feat", { method: "POST", body: { name: "Keen", data: { text: "Sharp." }, own: { shelf: ice } } }); assert.equal(c2, 201, JSON.stringify(under)); assert.deepEqual(under.own, { shelf: ice });

  // a name with nothing under it is kept by the server, and listed
  assert.deepEqual(code(await s.req(SHELVES, { method: "POST", body: { name: "  " } })), [400, "NAME_NEEDED"]); assert.deepEqual(code(await s.req(SHELVES, { method: "POST", body: { name: "your homebrew" } })), [400, "NAME_NEEDED"]);
  const [c3, named] = await s.req(SHELVES, { method: "POST", body: { name: " My  Press\n" } }); assert.equal(c3, 201); assert.equal(named.name, "My  Press"); assert.deepEqual((await s.req(SHELVES, { method: "POST", body: { name: "my  press" } }))[1].shelves, ["My  Press"], "once");
  assert.deepEqual(code(await s.req(SHELVES)), [405, "METHOD_NOT_ALLOWED"]);
  const [, own] = await s.req(OWN); assert.deepEqual(own.shelves, ["My  Press"]); assert.deepEqual(own.things.map(x => [x.kind, x.name, x.shelf]), [["feat", "Keen", ice], ["spell", "Spark", undefined]]);
  const sections = List.sectionsOf(before, own); assert.deepEqual(sections.map(x => x.creator), ["Your homebrew", ice, "My  Press"]); assert.ok(sections[1].entries.some(e => e.name === "Keen" && e.added));

  // filed elsewhere and back: the shelf alone changes, and it is the maker's own - in no file
  const [c4, moved] = await s.req("/api/builder/spell/" + mine.id, { method: "PUT", body: { own: { shelf: "My  Press" }, rev: mine.rev } }); assert.equal(c4, 200, JSON.stringify(moved)); assert.deepEqual(moved.own, { shelf: "My  Press" }); assert.deepEqual(moved.data, mine.data);
  const [, file] = await s.req("/api/homebrew-builder/file", { method: "POST", body: { things: [{ kind: "spell", id: mine.id }, { kind: "feat", id: under.id }], title: "Mine" } }); assert.doesNotMatch(JSON.stringify(file), /My {2}Press|shelf/); assert.ok(!JSON.stringify(file.pack).includes(ice), "a file does not say the creator made it");
  const [c5, card] = await s.req(OWN + "/entry?kind=feat&id=" + under.id); assert.equal(c5, 200, JSON.stringify(card)); assert.deepEqual([card.kind, card.name, card.creator, card.shelf, card.option.text], ["feat", "Keen", ice, ice, "Sharp."]);
  const [, plain] = await s.req(OWN + "/entry?kind=spell&id=" + mine.id); assert.equal(plain.creator, "My  Press"); assert.equal(plain.option.level, 1); NO_WAY_OUT(List.cardHtml({ ...plain, mine: true }));
  const [c6, back] = await s.req("/api/builder/spell/" + mine.id, { method: "PUT", body: { own: { shelf: "" }, rev: moved.rev } }); assert.equal(c6, 200); assert.equal(back.own, undefined);
  assert.deepEqual(code(await s.req(OWN + "/entry?kind=spell&id=none")), [404, "NOT_FOUND"]); assert.deepEqual(code(await s.req(OWN + "/entry?kind=nothing&id=x")), [404, "UNKNOWN_KIND"]);

  // the creator's collection is what it was, entry for entry
  const [, after] = await s.req(HB); assert.deepEqual(after.creators, before.creators);
  assert.deepEqual((await s.req(SHELVES + "?name=" + encodeURIComponent("My  Press"), { method: "DELETE" }))[1].shelves, []);
  const player = await s.screen(null, "role=player&name=Ann"); for (const p of [OWN, OWN + "/entry?kind=spell&id=" + mine.id]) assert.deepEqual(code(await s.req(p, { headers: { "x-connection": player.id } })), [403, "DM_REQUIRED"]);
  assert.deepEqual(code(await s.req(SHELVES, { method: "POST", headers: { "x-connection": player.id }, body: { name: "Theirs" } })), [403, "DM_REQUIRED"]);
});

test("over HTTP: a player is told the game's homebrew by creator without what is the DM's alone; protected mode asks who it is", { timeout: 180000 }, async t => {
  const GAME = "/api/homebrew/by-creator", s = await table(t, { WORKSHOP: "1", WORKSHOP_STORE: "1" });
  const pack = Buffer.from(JSON.stringify({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "mira", author: "Mira", url: "https://example.org/mira" }, packVersion: "1.0.0", ruleset: "5e-2014",
    entries: [{ kind: "item", id: "candle", name: "Candle", data: { text: "It burns.\n\nCreated by Mira. Original post: https://example.org/p/candle" } }, { kind: "item", id: "secret-key", name: "Secret Key", dmOnly: true, data: { text: "Opens the vault." } }, { kind: "trap", id: "pit", name: "Pit", data: { text: "A pit." } }] }));
  await s.install(pack);
  const names = told => told.creators.map(c => [c.creator, c.entries.map(e => e.name).sort()]);
  const [p1, player] = await until("in the game", async () => { const r = await s.req(GAME); return r[1].creators && r[1].creators.length && r; }); assert.equal(p1, 200); assert.equal(player.role, "player");
  assert.deepEqual(names(player), [["Mira", ["Candle"]]], "no DM-only entry and no rule to look up"); assert.doesNotMatch(JSON.stringify(player), /Secret|Pit|example\.org/);
  const [, dm] = await s.req(GAME + "?role=dm", { headers: s.dm }); // (a table that trusts everybody takes the word for it, as /api/rules-catalog does; protected mode, below, does not) assert.equal(dm.role, "dm"); assert.deepEqual(names(dm), [["Mira", ["Candle", "Pit", "Secret Key"]]]); assert.ok(dm.creators[0].entries.find(e => e.name === "Secret Key").dmOnly);
  assert.equal((await s.req(GAME, { method: "POST", body: {} }))[0], 405);
  const sections = List.gameSections(player), e = sections[0].entries[0]; NO_WAY_OUT(List.listHtml(sections));
  const [ok, option] = await s.req("/api/rules-catalog/entry?id=" + encodeURIComponent(e.key)); assert.equal(ok, 200); NO_WAY_OUT(List.cardHtml({ kind: e.kind, name: e.name, creator: e.creator, option }));
  assert.equal((await s.req("/api/rules-catalog/entry?id=" + encodeURIComponent(dm.creators[0].entries.find(x => x.name === "Secret Key").key)))[0], 404, "the card of a DM-only entry is not a player's either");

  const p = await game(t, { env: { BUILDERS: "1", WORKSHOP: "1", WORKSHOP_STORE: "1" } }), boss = await p.dmLogin(), ann = await p.player(boss, "Ann");
  assert.equal((await p.req(GAME))[0], 401); assert.equal((await p.req("/api/homebrew-builder/own"))[0], 401);
  const [a1, hers] = await p.req(GAME + "?role=dm", { cookie: ann.cookie }); assert.equal(a1, 200); assert.equal(hers.role, "player");
  assert.equal((await p.req("/api/homebrew-builder/own", { cookie: ann.cookie }))[0], 403); assert.equal((await p.req("/api/homebrew-builder/shelves", { method: "POST", cookie: ann.cookie, body: { name: "X" } }))[0], 403);
  const [b1, his] = await p.req(GAME + "?role=dm", { cookie: boss }); assert.equal(b1, 200); assert.equal(his.role, "dm");
});
