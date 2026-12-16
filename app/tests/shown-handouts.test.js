// Run from repository root: node --test app/tests/shown-handouts.test.js
// What the DM shows the players by hand (the showContent action, docs/security-model.md):
// - a handout: a note campaign.json lists under "extraNotes" with reveal "dm" and whose own front matter says
//   visibility: player-open. The DM's until shown; then a player's screen may load it and is told of it (state.handouts).
// - a picture the campaign keeps for the DM (content/dm-only-pictures.json). The same.
// And the pictures the list keeps only until the party has been on a map ("arrival").
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Authz = require("../engine/authorization.js");
const Manifest = require("../engine/campaign-manifest.js");
const Handouts = require("../client/handouts.js");
const { apiFixture, until } = require("./api-test-kit.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const json = async r => { const text = await r.text(); try { return JSON.parse(text); } catch { return text; } };
const front = v => `---\nvisibility: ${v}\n---\n# A note\n\nText.\n`;
const urlOf = rel => "/content/" + encodeURI(rel);

// ---------- the engines ----------
test("the manifest keeps reveal \"dm\" on an extra note and leaves out any other value", () => {
  const warned = [], m = Manifest.normalizeManifest({ version: 1, ruleset: "5e-2014", id: "pack", title: "Pack",
    features: Object.fromEntries(Manifest.FEATURES.map(k => [k, false])),
    extraNotes: [{ path: "Story/Opening.md", group: "Story", reveal: "dm" }, { path: "Story/Plain.md" }, { path: "Story/Bad.md", reveal: "players" }] }, w => warned.push(w));
  assert.deepEqual(m.extraNotes.map(e => [e.path, e.audience, e.reveal]), [["Story/Opening.md", "dm", "dm"], ["Story/Plain.md", "dm", undefined]]);
  assert.ok(warned.some(w => /Story\/Bad\.md/.test(w) && /reveal/.test(w)), warned.join(" | "));
});

test("arrival pictures are kept for the DM and named by their map; folders and bad entries are left out", () => {
  const file = { version: 1, paths: ["Artwork/End.png"], arrival: [
    { map: " 01 Village ", paths: ["Artwork/Village.png", "Artwork/Folder/", 7] }, { map: "", paths: ["Artwork/x.png"] }, { paths: ["Artwork/y.png"] }, "x", { map: "02 Yard", paths: [] }] };
  assert.deepEqual(Authz.arrivalPictures(file), [{ map: "01 village", paths: ["artwork/village.png"] }]);
  assert.deepEqual(Authz.dmOnlyPictures(file), ["artwork/end.png", "artwork/village.png"], "an arrival picture is in the DM-only list too");
  assert.deepEqual(Authz.arrivalPictures({ version: 1, paths: [] }), []);
  assert.deepEqual(Authz.arrivalPictures({ version: 1, arrival: [{ map: "a", paths: ["b.png"] }] }), [], "a file the list cannot read keeps nothing");
  const dmOnly = Authz.dmOnlyPictures(file);
  assert.equal(Authz.contentNeed("/content/Artwork/Village.png", { dmOnly }), "dm");
  assert.equal(Authz.contentNeed("/content/Artwork/Village.png", { dmOnly, shown: new Set(["artwork/village.png"]) }), "player");
});

test("the DM's bar offers the handout note and the kept pictures drawn in it; a player's list shows what was shown", () => {
  const cat = { notes: [{ url: "/content/Story/Opening.md", showable: true }, { url: "/content/Story/Other.md" }], keptPictures: ["artwork/end.png", "artwork/monsters/"] };
  const pics = ["/content/Artwork/End.png?ck=abc", "/content/Artwork/Open.png", "/content/Artwork/Monsters/A%20Beast.webp", "/content/Artwork/End.png?ck=abc"];
  assert.deepEqual(Handouts.choices("/content/Story/Opening.md", pics, cat, [{ kind: "picture", name: "End", url: "/content/Artwork/End.png" }]), [
    { url: "/content/Story/Opening.md", label: "this note", shown: false }, { url: "/content/Artwork/End.png", label: "End", shown: true },
    { url: "/content/Artwork/Monsters/A%20Beast.webp", label: "A Beast", shown: false }]);
  assert.deepEqual(Handouts.choices("/content/Story/Other.md", ["/content/Artwork/Open.png"], cat, []), [], "nothing to show: no bar");
  assert.equal(Handouts.barHtml([]), "");
  const bar = Handouts.barHtml(Handouts.choices("/content/Story/Opening.md", pics, cat, []));
  assert.match(bar, /data-show="\/content\/Story\/Opening\.md" data-shown="0"[^>]*>Show this note</);
  assert.equal(Handouts.relOf("https://x.test/content/Art/A%20b.PNG?ck=1"), "art/a b.png");
  assert.equal(Handouts.relOf("/api/x"), "");
  assert.equal(Handouts.playerHtml([], false), "");
  const list = Handouts.playerHtml([{ kind: "note", name: "Opening <b>", url: "/content/Story/Opening.md", pictures: ["/content/Artwork/Open.png", "javascript:x"] }, { kind: "picture", name: "End", url: "/content/Artwork/End.png" }, { kind: "note", name: "x", url: "https://elsewhere/" }], true);
  assert.match(list, /Handouts \(2\)/);
  assert.match(list, /Opening &lt;b&gt;/);
  assert.match(list, /data-text="\/content\/Story\/Opening\.md"/);
  assert.match(list, /src="\/content\/Artwork\/Open\.png"/);
  assert.ok(!list.includes("javascript:") && !list.includes("elsewhere"));
});

// ---------- a running game ----------
const ROOM = urlOf("Lairs/images/00 Start map.png"), VILLAGE = urlOf("Lairs/images/01 Village map.png");
async function started(t) {
  const f = await apiFixture(t, { rooms: ["00 Start", "01 Village"] });
  const put = (rel, body) => { const file = path.join(f.content, ...rel.split("/")); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, body); };
  for (const rel of ["Artwork/Relic.png", "Artwork/Village Map.png", "Artwork/Elder.png", "Artwork/Covers/Book.png"]) put(rel, png);
  put("Storyline/Opening scene.md", "---\nvisibility: player-open\n---\n# The opening\n\nYou arrive.\n\n![[Elder.png]]\n![[Relic.png|300]]\n");
  put("Storyline/Kept scene.md", front("dm-only"));
  put("Storyline/Open scene.md", front("player-open"));
  put("DM Secrets/Plan.md", front("player-open"));
  put("content/dm-only-pictures.json", JSON.stringify({ version: 1, paths: ["Artwork/Relic.png", "Artwork/Covers/Book.png"], arrival: [{ map: "01 Village", paths: ["Artwork/Village Map.png"] }] }));
  put("campaign.json", JSON.stringify({ version: 1, ruleset: "5e-2014", id: "handout-pack", title: "Handout Pack",
    features: Object.fromEntries(Manifest.FEATURES.map(k => [k, false])),
    extraNotes: [{ path: "Storyline/Opening scene.md", group: "Story", reveal: "dm" }, { path: "Storyline/Kept scene.md", group: "Story", reveal: "dm" },
      { path: "Storyline/Open scene.md", group: "Story" }, { path: "DM Secrets/Plan.md", group: "Story", reveal: "dm" }] }));
  const [c] = await json(await f.get("/api/library/campaigns"));
  const r = await f.post("/api/games", { campaign: c.ref, name: "Opening night" }, { "content-type": "application/json" });
  assert.equal(r.status, 201, await r.clone().text());
  const game = await r.json();
  const dm = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(game.dmKey));
  const send = (a, sc, role) => f.post("/api/action", { who: sc.name, role, ...a }, { "content-type": "application/json", "x-connection": sc.id });
  const status = async p => { const res = await f.get(p); await res.arrayBuffer(); return res.status; };
  return { f, game, dm, send, status, player: name => f.screen("player", name, "&code=" + game.game.joinCode) };
}
const stateOf = sc => (sc.last("state") || sc.hello).state;
const catalogOf = sc => (sc.last("catalog") || sc.hello).catalog;

test("a handout is the DM's until the DM shows it; then the players may open it, and it can be taken back", async t => {
  const g = await started(t), opening = urlOf("Storyline/Opening scene.md"), ann = await g.player("Ann");
  const extra = catalogOf(g.dm).notes.filter(n => n.extra);
  assert.deepEqual(extra.filter(n => n.showable).map(n => n.name), ["Opening scene"], "only a listed handout whose own front matter is player-open, never one under DM Secrets");
  assert.ok(!extra.some(n => n.players), "none is the players' from the start");
  assert.ok(catalogOf(g.dm).keptPictures.includes("artwork/relic.png"), "the DM's catalog names the kept pictures");
  assert.ok(!("keptPictures" in catalogOf(ann)) && !catalogOf(ann).notes.some(n => n.name === "Opening scene"), "a player's catalog has neither");
  assert.equal(await g.status(opening), 404, "refused before it is shown");
  assert.equal(stateOf(ann).handouts, undefined);

  // only the DM shows; what is not a handout is refused with a message and nothing changes
  assert.equal((await g.send({ type: "showContent", url: opening }, ann, "player")).status, 403);
  for (const url of [urlOf("Storyline/Kept scene.md"), urlOf("Storyline/Open scene.md"), urlOf("DM Secrets/Plan.md"), urlOf("Artwork/Elder.png"), urlOf("Artwork/Covers/Missing.png"), "/content/../state.json", 7]) {
    const res = await g.send({ type: "showContent", url }, g.dm, "dm");
    assert.equal(res.status, 200, String(url));
    assert.match((await res.json()).message, /Only a handout/, String(url));
  }
  assert.equal(stateOf(g.dm).shownContent, undefined);
  assert.equal(await g.status(urlOf("DM Secrets/Plan.md")), 404);

  assert.equal((await g.send({ type: "showContent", url: opening }, g.dm, "dm")).status, 204);
  await until("the player is told of the handout", () => (stateOf(ann).handouts || []).length === 1);
  // the note's own pictures come with it where a player may load them: the open one, not the one kept for the DM
  assert.deepEqual(stateOf(ann).handouts, [{ kind: "note", name: "Opening scene", url: opening, pictures: [urlOf("Artwork/Elder.png")] }]);
  assert.equal(await g.status(opening), 200, "served once shown");
  assert.equal(await g.status(urlOf("Artwork/Relic.png")), 404, "showing a note does not open a picture kept for the DM");
  await until("the player's catalog lists it", () => catalogOf(ann).notes.some(n => n.name === "Opening scene" && n.players === true && !("showable" in n)));
  assert.ok(ann.messages.some(m => m.type === "chat" && /handout for the players: Opening scene/.test(JSON.stringify(m))), "the table is told");
  const again = await g.send({ type: "showContent", url: opening }, g.dm, "dm");
  assert.match((await again.json()).message, /already have it/);

  // saved with the game: a restart keeps it shown
  await new Promise(r => setTimeout(r, 2200)); // the game is written within two seconds of a change
  await g.f.s.stop(); await g.f.s.start();
  const late = await g.player("Ben");
  assert.equal(stateOf(late).handouts.length, 1);
  assert.equal(await g.status(opening), 200);

  const dm2 = await g.f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(g.game.dmKey));
  assert.equal((await g.send({ type: "showContent", url: opening, shown: false }, dm2, "dm")).status, 204);
  await until("the handout is taken back", () => stateOf(late).handouts === undefined);
  assert.equal(await g.status(opening), 404);
});

test("a picture kept for the DM is the players' once the DM shows it, or once the party reaches its map", async t => {
  const g = await started(t), relic = urlOf("Artwork/Relic.png"), map = urlOf("Artwork/Village Map.png"), ann = await g.player("Ann");
  const ck = "?ck=" + g.dm.hello.you.contentKey;
  assert.equal(await g.status(relic), 404);
  assert.equal(await g.status(relic + ck), 200, "the DM");
  assert.equal(await g.status(map), 404, "an arrival picture is kept until its map is reached");

  assert.equal((await g.send({ type: "showContent", url: relic + ck }, g.dm, "dm")).status, 204, "the address as the DM's page has it");
  await until("the player is told of the picture", () => (stateOf(ann).handouts || []).length === 1);
  assert.deepEqual(stateOf(ann).handouts, [{ kind: "picture", name: "Relic", url: relic }]);
  assert.equal(await g.status(relic), 200);
  assert.equal(await g.status(map), 404, "showing one picture opens no other");
  const cover = await g.send({ type: "showContent", url: urlOf("Artwork/Covers/Book.png") }, g.dm, "dm");
  assert.equal(cover.status, 204, "a listed picture that is no Library cover");

  // the party moves to the village: its arrival pictures open, and stay open after it leaves
  assert.equal((await g.send({ type: "map", url: VILLAGE }, g.dm, "dm")).status, 204);
  await until("the village map picture is served", async () => await g.status(map) === 200);
  assert.equal((await g.send({ type: "map", url: ROOM }, g.dm, "dm")).status, 204);
  assert.equal(await g.status(map), 200);

  // a campaign reset forgets what was shown by hand
  assert.equal((await g.send({ type: "campaignReset" }, g.dm, "dm")).status, 204);
  await until("the handouts are gone", () => stateOf(ann).handouts === undefined);
  assert.equal(await g.status(relic), 404);
});
