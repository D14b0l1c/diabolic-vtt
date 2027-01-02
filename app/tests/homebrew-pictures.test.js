// Run from repository root: node --test app/tests/homebrew-pictures.test.js
// The creators' pictures of the community homebrew (engine/homebrew-pictures.js, client/homebrew-pictures.js): which belong to an entry, never
// without whose they are, nothing served that is not listed, and in a game: found, on a monster's card, on a carried item, shown to the players.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path");
const Pictures = require("../engine/homebrew-pictures.js"), View = require("../client/homebrew-pictures.js"), UI = require("../client/workshop.js");
const { game, until } = require("./auth-kit.js"), { folder } = require("./storage/storage-kit.js"), { fetchTimed: fetch } = require("./server-test-kit.js");

const ROOT = path.join(__dirname, "../../homebrew"), WEBP = Buffer.from("RIFF\0\0\0\0WEBPVP8 ");
const post = n => "https://example.org/p/" + n + "/", ends = n => "What it does.\n\nCreated by Mira's Shop. Original post: " + post(n);
// a creator's folder made for the test
function shop(t) {
  const dir = folder(t), at = path.join(dir, "miras-shop", "original-cards"); fs.mkdirSync(at, { recursive: true });
  const entries = [{ kind: "magic-item", id: "glow-ring", name: "Glow Ring", data: { rarity: ["rare"], text: ends("one") } }, { kind: "spell", id: "big-glow", name: "Big Glow", data: { level: 1, text: ends("two") } },
    { kind: "spell", id: "small-glow", name: "Small Glow", data: { level: 1, text: ends("two") } }, { kind: "monster", id: "glow-worm", name: "Glow Worm", data: { size: "Small", type: "beast", ac: 10, hp: 4, speed: "10 ft.", cr: "0",
      abilities: { str: 4, dex: 10, con: 10, int: 2, wis: 10, cha: 4 }, actions: [{ name: "Bite", text: "Melee Weapon Attack: +2 to hit, reach 5 ft., one target. Hit: 1 piercing damage." }], source: { attribution: "Created by Mira's Shop. Original post: " + post("three") } } }, { kind: "magic-item", id: "plain-ring", name: "Plain Ring", data: { rarity: ["common"], text: "Nothing." } }];
  const pack = { format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id: "miras-shop", name: "Mira's", author: "Mira's Shop", url: "https://example.org/mira" }, packVersion: "1.0.0", ruleset: "5e-2014", license: { redistribution: "not-allowed" }, entries };
  fs.writeFileSync(path.join(dir, "miras-shop", "collection.json"), JSON.stringify(pack)); fs.writeFileSync(path.join(dir, "secret.webp"), WEBP);
  for (const f of ["glow-ring-1.webp", "glow-ring-10.webp", "glow-ring-2.webp", "glow-ring-art-1.webp", "big-glow-1.webp", "small-glow-1.webp", "glow-worm-1.webp", "nobodys-1.webp", "README.md"]) fs.writeFileSync(path.join(at, f), WEBP);
  return { dir, pack };
}

test("an entry has its art first and then its cards, with whose they are; a copy is known by its original post", t => {
  const { dir } = shop(t), p = Pictures.create({ dir }), ring = p.of("hb-miras-shop:magic-item:glow-ring");
  assert.deepEqual(ring.pictures.map(u => u.split("/").pop()), ["glow-ring-art-1.webp", "glow-ring-1.webp", "glow-ring-2.webp", "glow-ring-10.webp"]);
  assert.deepEqual([ring.by, ring.page, ring.post, ring.credit], ["Mira's Shop", "https://example.org/mira", post("one"), "Picture by Mira's Shop. Original post: " + post("one")]);
  assert.equal(p.of("hb-miras-shop:spell:glow-ring"), null); assert.equal(p.of("hb-miras-shop:magic-item:plain-ring"), null); assert.equal(p.of("hb-other:magic-item:glow-ring"), null);
  assert.equal(p.byPost(ends("one"), "My own ring"), ring); assert.equal(p.byPost("*" + ends("one") + "*\n\n## The DM's part\n\n- More", ""), ring, "as a monster's page has it");
  assert.equal(p.byPost(ends("two"), "small glow").name, "Small Glow"); assert.equal(p.byPost(ends("two"), "Another"), null, "never another's of the same post"); assert.equal(p.byPost("No post", "Glow Ring"), null);
});

test("only what a creator's folder lists is served, a missing folder is no fault, and one without its maker shows nothing", t => {
  const { dir, pack } = shop(t), p = Pictures.create({ dir }), at = f => p.at("/homebrew-pictures/" + f);
  assert.ok(at("miras-shop/glow-ring-1.webp").file.endsWith("glow-ring-1.webp")); assert.equal(at("miras-shop/glow-ring-1.webp").credit, "Picture by Mira's Shop. Original post: " + post("one"));
  for (const f of ["miras-shop/nobodys-1.webp", "miras-shop/README.md", "secret.webp", "miras-shop/../../secret.webp", "miras-shop/..%2f..%2fsecret.webp", "", "miras-shop"]) assert.equal(at(f), null, f);
  const none = Pictures.create({ dir: path.join(dir, "not-there"), warn: assert.fail }); assert.equal(none.of("hb-miras-shop:magic-item:glow-ring"), null); assert.equal(none.at("/homebrew-pictures/miras-shop/glow-ring-1.webp"), null);
  const said = []; fs.writeFileSync(path.join(dir, "miras-shop", "collection.json"), JSON.stringify({ ...pack, source: { id: "miras-shop" } })); assert.equal(Pictures.create({ dir, warn: m => said.push(m) }).at("/homebrew-pictures/miras-shop/glow-ring-1.webp"), null); assert.match(said[0], /miras-shop.*who made it/);
});

test("every picture of the repository belongs to an entry and names its creator and post", () => {
  const p = Pictures.create({ dir: ROOT, warn: assert.fail });
  for (const c of fs.readdirSync(ROOT, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name)) {
    const pack = JSON.parse(fs.readFileSync(path.join(ROOT, c, "collection.json"), "utf8")), cards = path.join(ROOT, c, "original-cards"); if (!fs.existsSync(cards)) continue;
    for (const f of fs.readdirSync(cards).filter(f => f.endsWith(".webp"))) { const x = p.at(`/homebrew-pictures/${c}/${f}`); assert.ok(x, c + "/" + f); assert.ok(x.credit.startsWith(`Picture by ${pack.source.author}. Original post: https://`), x.credit); }
  }
});

test("the page draws no picture without its credit, and nothing a server's answer smuggles in", () => {
  const set = { name: "Glow <Ring>", by: "Mira's <b>Shop</b>", page: "javascript:alert(1)", post: post("one"), pictures: ["/homebrew-pictures/a/b-1.webp", "https://evil.example/x.webp", "/homebrew-pictures/a/\"onerror=.webp"] };
  const html = View.setHtml(set); assert.equal(html.match(/<img/g).length, 1); assert.match(html, /<span class="hbp-by">By Mira&#39;s &lt;b&gt;Shop&lt;\/b&gt;<\/span>$/); assert.doesNotMatch(html, /https?:|<a |Original post/, "the creator is named, and nothing leads outside the server"); assert.doesNotMatch(html, /javascript:|evil|onerror/);
  assert.equal(View.setHtml({ ...set, by: "" }), ""); assert.equal(View.setHtml(null), "");
  assert.match(View.viewHtml(set, 0, true), /data-gv="choose" data-kind="picture"[^>]*>Show to players/); assert.doesNotMatch(View.viewHtml(set, 0, false), /Show to players/); assert.match(View.viewHtml(set, 0, false), /By Mira/);
  assert.equal(View.toldHtml({ set: null, text: "" }, "Nothing is written."), "<p>Nothing is written.</p>"); assert.equal(View.toldHtml({ set: null, text: "It glows." }, "Nothing is written."), "<p>It glows.</p>"); assert.equal(View.toldHtml({ set: null, text: "It glows." }, ""), "");
});

test("in a game: Find, the monster's card, a carried item, and shown to the players with the creator's name", { timeout: 120000 }, async t => {
  const { dir, pack } = shop(t), s = await game(t, { env: { WORKSHOP: "1", WORKSHOP_STORE: "1", HOMEBREW_DIR: dir } }), cookie = await s.dmLogin(), dm = await s.screen(cookie, "role=dm&name=DM");
  const c = UI.controller({ fetch: (u, o = {}) => fetch(s.base + u, { ...o, headers: { ...o.headers, cookie, "x-connection": dm.id } }), headers: () => ({}), confirm: () => true, wait: ms => new Promise(r => setTimeout(r, ms)), newKey: () => crypto.randomUUID(), save() {}, render() {} }), did = async p => assert.equal(await p, true, c.message);
  await did(c.refresh()); await did(c.send(Object.assign(new Blob([JSON.stringify(pack)]), { name: "shop.json" }))); await did(c.install()); await did(c.use());
  const { cookie: player } = await s.player(cookie, "Brin"), theirs = await s.screen(player, "role=player&name=Brin");
  const ask = async (query, who = cookie, screen = dm) => (await s.req("/api/homebrew-pictures?" + new URLSearchParams(query), { cookie: who, headers: { "x-connection": screen.id } }))[1];
  const [, { options }] = await s.req("/api/rules-catalog?own=1", { cookie: player, headers: { "x-connection": theirs.id } }), ring = options.find(o => o.name === "Glow Ring");
  const { set } = await ask({ id: ring.id }, player, theirs); assert.equal(set.by, "Mira's Shop"); assert.equal(set.pictures.length, 4);
  const got = await fetch(s.base + set.pictures[0], { headers: { cookie: player } }); assert.equal(got.status, 200); assert.equal(got.headers.get("content-type"), "image/webp"); assert.equal((await fetch(s.base + set.pictures[0])).status, 401, "only for those in the game");
  assert.equal((await fetch(s.base + "/homebrew-pictures/miras-shop/nobodys-1.webp", { headers: { cookie } })).status, 404);
  const [worm] = await until("the monster is listed", () => { const l = dm.messages.filter(m => m.catalog).at(-1).catalog.homebrew; return l && l.length && l; });
  assert.equal((await ask({ id: worm.brew })).set.name, "Glow Worm"); assert.deepEqual(await ask({ id: worm.brew }, player, theirs), { set: null }, "a monster's card is the DM's");
  // Browse by creator: every card asks by the key its list gave it, for each kind and whether or not the game uses the collection
  const { creators } = (await s.req("/api/v1/workshop/browse", { cookie, headers: { "x-connection": dm.id } }))[1], listed = creators.find(m => m.creator === "Mira's Shop").collections[0].entries;
  for (const [name, n] of [["Glow Ring", 4], ["Small Glow", 1], ["Glow Worm", 1]]) { const { set } = await ask({ id: listed.find(e => e.name === name).key }); assert.deepEqual([set.name, set.by, set.pictures.length], [name, "Mira's Shop", n]); }
  globalThis.HomebrewPictures = { html: q => `<i>pictures of ${q.id}</i>` }; t.after(() => delete globalThis.HomebrewPictures);
  assert.match(UI.cardHtml({ key: listed[0].key, name: listed[0].name, creator: "Mira's Shop", page: "Words." }), new RegExp(`By Mira&#39;s Shop.*Words\\..*<i>pictures of ${listed[0].key}</i>$`)); assert.doesNotMatch(UI.cardHtml(null), /pictures of/);
  const carried = await ask({ item: "glow ring" }, player, theirs); assert.equal(carried.set.name, "Glow Ring"); assert.match(carried.text, /^What it does\./); assert.deepEqual(await ask({ item: "Torch" }, player, theirs), { set: null });
  // shown to everybody: under an address of its own, with whose it is
  const [status, why] = await s.act(cookie, { type: "grant", kind: "picture", ref: set.pictures[0], to: "all", show: true }, dm.id); assert.ok(status < 300, JSON.stringify(why));
  const shown = await until("the player is shown it", () => (theirs.state().granted || [])[0]); assert.deepEqual([shown.name, shown.words, shown.peek], ["Glow Ring", set.credit, true]);
  assert.equal((await fetch(s.base + shown.files.pictures[0], { headers: { cookie: player } })).status, 200);
  await s.act(cookie, { type: "grant", kind: "picture", ref: "/homebrew-pictures/miras-shop/nobodys-1.webp", to: "all", show: true }, dm.id); assert.equal((theirs.state().granted || []).length, 1);
});
