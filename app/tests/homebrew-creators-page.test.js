// Run from repository root: node --test app/tests/homebrew-creators-page.test.js
// The Homebrew Builder page lists what the Workshop has installed, under each creator's name: the creator's link, the entries by kind, each
// entry's words as they are kept, and its pictures with whose they are (client/homebrew-page.js, GET /api/homebrew-builder/creators and
// .../creators/entry, docs/homebrew-builder.md). Only the DM is told, and nothing is changed.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path");
const Page = require("../client/homebrew-page.js").creators, Pictures = require("../engine/homebrew-pictures.js");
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

test("the list: a section for each creator with the link as given, what a DM does with it, and the entries by kind", () => {
  const entry = (kind, name, more = {}) => ({ key: "hb-a:" + kind + ":" + name.toLowerCase().replace(/ /g, "-"), kind, name, dmOnly: false, ...more });
  const told = { store: true, beside: [], creators: [
    { creator: "Mira's <Shop>", links: ["https://example.org/mira/?a=1&b=2", "javascript:alert(1)"], collections: [{ id: "a", version: "1.2.0", release: "rel_" + "a".repeat(32), inGame: true, entries: [entry("spell", "Big Glow"), entry("magic-item", "Glow Ring"), entry("item", "Candle"), entry("monster", "Glow Worm", { dmOnly: true }), entry("lore", "The Lamp Road")] }] },
    { creator: "Off Table", links: [], collections: [{ id: "b", version: "1.0.0", release: "rel_" + "b".repeat(32), inGame: false, entries: [entry("race", "Mothfolk")] }] }] };
  const html = Page.listHtml(told), first = html.split("</section>")[0], second = html.split("</section>")[1];
  assert.match(first, /<h3>Mira&#39;s &lt;Shop&gt; <small>5 entries · version 1\.2\.0<\/small><\/h3>/);
  assert.match(first, /<a href="https:\/\/example\.org\/mira\/\?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">https:\/\/example\.org\/mira\/\?a=1&amp;b=2<\/a>/, "the link is written out as the collection gives it"); assert.doesNotMatch(html, /javascript:/);
  assert.deepEqual([...first.matchAll(/<summary>(\w+) <small>(\d+)<\/small>/g)].map(m => [m[1], m[2]]), [["Items", "2"], ["Spells", "1"], ["Creatures", "1"], ["Other", "1"]]);
  assert.ok(first.indexOf("Candle") < first.indexOf("Glow Ring"), "by name within a kind"); assert.match(first, /<b>Glow Ring<\/b> <small>Magic item<\/small>/); assert.match(first, /<b>Glow Worm<\/b> <small>Monster · only the DM sees it<\/small>/);
  assert.match(first, /data-release="rel_a{32}" data-key="hb-a:magic-item:glow-ring"/);
  assert.match(first, /It is in the game that is open now/); assert.match(first, /<a href="\/">Open the table<\/a>/); assert.match(second, /not in the game that is open now/); assert.doesNotMatch(second, /hbc-links/);
  assert.equal(Page.listHtml({ creators: [] }), "");

  const ring = { kind: "magic-item", name: "Glow Ring", creator: "Mira's <Shop>" };
  assert.ok(Page.shows(ring, "", "")); assert.ok(Page.shows(ring, " gLoW ", "Items")); assert.ok(Page.shows(ring, "mira", "")); assert.ok(!Page.shows(ring, "glow", "Spells")); assert.ok(!Page.shows(ring, "candle", ""));
  assert.equal(Page.groupOf("subclass"), "Subclasses"); assert.equal(Page.groupOf("trap"), "Other");
});

test("a collection that is not installed is named, with how it gets here, and the switches when the server installs none", () => {
  const beside = [{ creator: "Mira's Shop", link: "https://example.org/mira", entries: 5 }, { creator: "No Link", link: "", entries: 1 }];
  const on = Page.noteHtml({ store: true, creators: [], beside }), off = Page.noteHtml({ store: false, creators: [], beside });
  for (const html of [on, off]) { assert.match(html, /<b>Mira&#39;s Shop<\/b> · <a href="https:\/\/example\.org\/mira"[^>]*>https:\/\/example\.org\/mira<\/a> · 5 entries/); assert.match(html, /<b>No Link<\/b> · 1 entry/); assert.match(html, /press <b>Install<\/b>/); }
  assert.match(on, /Not installed yet/); assert.doesNotMatch(on, /WORKSHOP/);
  assert.match(off, /<code>WORKSHOP=1<\/code> and <code>WORKSHOP_STORE=1<\/code>/); assert.match(off, /<code>DVTT_WORKSHOP=1<\/code> and <code>DVTT_WORKSHOP_STORE=1<\/code>/);
  assert.equal(Page.noteHtml({ store: false, creators: [], beside: [] }), ""); assert.equal(Page.noteHtml({ store: true }), "");
});

test("an entry's card: the words as they are kept, and no picture without whose it is", () => {
  const text = "It  glows <b>bright</b> & warm.\n\n- one\n- two\n\nCreated by Mira's Shop. Original post: https://example.org/p/one/";
  const set = { name: "Glow Ring", by: "Mira's Shop", page: "https://example.org/mira", post: "https://example.org/p/one/", pictures: ["/homebrew-pictures/miras-shop/glow-ring-art-1.webp", "https://evil.example/x.webp", "/homebrew-pictures/a/\"onerror=.webp"] };
  const html = Page.cardHtml({ kind: "magic-item", name: "Glow Ring", creator: "Mira's Shop", option: { kind: "magic-item", text, rarity: ["rare"], attunement: true, manual: ["charges: 3"] }, pictures: set });
  const shown = /<div class="hbc-text">([\s\S]*?)<\/div>/.exec(html)[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  assert.equal(shown, text, "not a letter of it is changed"); assert.doesNotMatch(html, /<b>bright/);
  assert.match(html, /<p class="hint">Magic item by Mira&#39;s Shop<\/p><p>rare · needs attunement<\/p>/); assert.match(html, /Not worked out by the app: charges: 3\./);
  assert.equal(html.match(/<img/g).length, 1); assert.match(html, /By <a href="https:\/\/example\.org\/mira"[^>]*>Mira&#39;s Shop<\/a> · <a href="https:\/\/example\.org\/p\/one\/"[^>]*>Original post<\/a>/); assert.doesNotMatch(html, /evil|onerror/);
  assert.doesNotMatch(Page.cardHtml({ kind: "magic-item", name: "X", creator: "Y", option: { text: "T" }, pictures: { ...set, by: "" } }), /<img/);
  const worm = Page.cardHtml({ kind: "monster", name: "Glow Worm", creator: "Mira's Shop", page: "## Glow Worm\n\n*Small beast*", credit: "Created by Mira's Shop.", pictures: null });
  assert.match(worm, /<div class="hbc-text">## Glow Worm\n\n\*Small beast\*<\/div><p class="hint">Created by Mira&#39;s Shop\.<\/p>/); assert.match(Page.cardHtml(null), /Reading/);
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

  const html = Page.listHtml(told);
  for (const [id, name] of NAMED) {
    const pack = packOf(id), raw = pack.entries.find(e => e.name === name), maker = told.creators.find(c => c.creator === pack.source.author), listed = maker.collections[0].entries.find(e => e.name === name);
    assert.ok(raw && listed, name); assert.ok(html.includes(`<b>${name}</b>`), name);
    const [ok, card] = await s.req(HB + "/entry?release=" + maker.collections[0].release + "&key=" + encodeURIComponent(listed.key)); assert.equal(ok, 200, JSON.stringify(card));
    assert.deepEqual([card.name, card.creator, card.kind], [name, pack.source.author, raw.kind]); assert.equal(card.option.text, raw.data.text, name + ": the creator's words as the file has them");
    assert.equal(card.pictures.by, pack.source.author); assert.ok(card.pictures.pictures.length && card.pictures.pictures.every(u => u.startsWith("/homebrew-pictures/" + id + "/")), name + " has its pictures");
    assert.ok(Page.cardHtml(card).includes("<img"), name); assert.equal((await fetch(s.base + card.pictures.pictures[0])).status, 200);
  }
  const monster = told.creators[2].collections[0].entries.find(e => e.kind === "monster"), [, page] = await s.req(HB + "/entry?release=" + told.creators[2].collections[0].release + "&key=" + encodeURIComponent(monster.key)); assert.ok(page.page.includes(monster.name), "a creature has its stat block");

  const code = ([st, out]) => [st, out.error && out.error.code];
  assert.deepEqual(code(await s.req(HB + "/entry?release=rel_" + "0".repeat(32) + "&key=hb-icearrowgames:magic-item:none")), [404, "NOT_FOUND"]); assert.deepEqual(code(await s.req(HB + "/entry")), [404, "NOT_FOUND"]);
  for (const p of [HB, HB + "/entry"]) assert.deepEqual(code(await s.req(p, { method: "POST", body: {} })), [405, "METHOD_NOT_ALLOWED"]);
  const player = await s.screen(null, "role=player&name=Ann"); for (const p of [HB, HB + "/entry"]) assert.deepEqual(code(await s.req(p, { headers: { "x-connection": player.id } })), [403, "DM_REQUIRED"], "the DM's");
});

test("a server that installs nothing still says whose homebrew came with it; protected mode tells only the DM", { timeout: 120000 }, async t => {
  const off = await table(t, {}), [status, told] = await off.req(HB); assert.equal(status, 200, JSON.stringify(told));
  assert.equal(told.store, false); assert.deepEqual(told.creators, []); assert.deepEqual(told.beside.map(c => c.creator).sort(), CREATORS); assert.match(Page.noteHtml(told), /WORKSHOP_STORE=1/);
  assert.equal((await off.req(HB + "/entry?release=rel_" + "0".repeat(32) + "&key=x"))[0], 404);
  assert.deepEqual((await (await game(t, { mode: "trusted", env: {} })).req(HB))[1].error.code, "BUILDERS_OFF");

  const s = await game(t, { env: { BUILDERS: "1", WORKSHOP: "1", WORKSHOP_STORE: "1" } }), dm = await s.dmLogin(), ann = await s.player(dm, "Ann");
  assert.equal((await s.req(HB))[0], 401); assert.equal((await s.req(HB, { cookie: ann.cookie }))[0], 403); assert.equal((await s.req(HB + "/entry", { cookie: ann.cookie }))[0], 403);
  const [ok, mine] = await s.req(HB, { cookie: dm }); assert.equal(ok, 200, JSON.stringify(mine)); assert.equal(mine.store, true);
});
