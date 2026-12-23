// Run from repository root: node --test app/tests/campaign-extra-notes.test.js
// campaign.json may list extra notes for the DM's reference menu ("extraNotes") and mark maps as navigation maps with no grid
// ("navigationMaps"). An extra note is the DM's unless the list says audience "players" and its own front matter already says
// visibility: player-open; a bad entry is left out with one line in the log. A pack without campaign.json (the Halloween pack)
// has the catalog it always had.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const Manifest = require("../engine/campaign-manifest.js");
const Authz = require("../engine/authorization.js");
const GridStyle = require("../client/grid-style.js");
const { server, fetchTimed: fetch } = require("./server-test-kit");

const client = f => fs.readFileSync(path.join(__dirname, "..", "client", f), "utf8").replace(/\r/g, "");
const base = { version: 1, ruleset: "5e-2014", id: "test-pack", title: "Test pack", features: {} };
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const front = vis => `---\ntype: note\nvisibility: ${vis}\n---\n# Note\n\nText.\n`;

// ---------- the manifest's shape checks (engine/campaign-manifest.js) ----------
test("extraNotes: groups and audience default, and every bad entry is left out with one warning", () => {
  const warned = [];
  const m = Manifest.normalizeManifest({ ...base, extraNotes: [
    { path: "Maps/Map index.md", group: "Maps" },
    { path: "Storyline/Opening scene.md", group: " Story ", audience: "players" },
    { path: "Locations/Elf Routes.md" },
    { path: "../outside.md" }, { path: "/etc/passwd.md" }, { path: "C:/Windows/x.md" }, { path: "Maps\\Map index.md" },
    { path: "Maps/./x.md" }, { path: "Maps//x.md" }, { path: ".obsidian/x.md" }, { path: "Maps/picture.png" }, { path: "Maps/x.MD" },
    { path: "content/map-configs/x.md" }, { path: "Content/Map-Configs/sub/x.md" },
    { path: "Maps/a.md", audience: "everyone" }, { path: "Maps/b.md", group: 7 }, { path: "Maps/c.md", group: "x".repeat(61) },
    { path: "maps/map INDEX.md" }, "Maps/Map index.md", null, { path: 5 },
  ] }, w => warned.push(w));
  assert.deepEqual(m.extraNotes, [
    { path: "Maps/Map index.md", group: "Maps", audience: "dm" },
    { path: "Storyline/Opening scene.md", group: "Story", audience: "players" },
    { path: "Locations/Elf Routes.md", group: Manifest.DEFAULT_NOTE_GROUP, audience: "dm" },
  ]);
  assert.equal(warned.length, 18, warned.join("\n"));
  assert.ok(warned.every(w => /^extraNotes entry \d+.* was left out: /.test(w)));
  assert.match(warned.find(w => w.includes("map INDEX")), /listed twice/);
  assert.deepEqual(Manifest.normalizeManifest(base).extraNotes, [], "none listed: none");
  assert.deepEqual(Manifest.normalizeManifest({ ...base, extraNotes: "Maps/Map index.md" }, w => warned.push(w)).extraNotes, []);
  assert.match(warned.at(-1), /extraNotes is not a list/);
});

test("navigationMaps: names kept, anything else left out with a warning; a bad list never stops the manifest", () => {
  const warned = [];
  const m = Manifest.normalizeManifest({ ...base, navigationMaps: ["01 Village", " Archives ", "01 Village", "", 3, "x".repeat(121)] }, w => warned.push(w));
  assert.deepEqual(m.navigationMaps, ["01 Village", "Archives"]);
  assert.equal(warned.length, 3);
  assert.deepEqual(Manifest.normalizeManifest({ ...base, navigationMaps: {} }, () => {}).navigationMaps, []);
  assert.deepEqual(Manifest.normalizeManifest({ ...base, navigationMaps: {} }).features, Manifest.normalizeManifest(base).features);
});

test("a note the campaign opens to players is theirs; DM Secrets, other notes and other files are not", () => {
  const openNotes = new Set(["storyline/opening scene.md", "dm secrets/plan.md"]);
  assert.equal(Authz.contentNeed("/content/Storyline/Opening%20scene.md", { openNotes }), "player");
  assert.equal(Authz.contentNeed("/content/STORYLINE/opening%20SCENE.md", { openNotes }), "player", "however the address is spelled");
  assert.equal(Authz.contentNeed("/content/Storyline/Opening%20scene.md"), "dm", "without the fact, the DM's");
  assert.equal(Authz.contentNeed("/content/DM%20Secrets/Plan.md", { openNotes }), "dm", "never under DM Secrets");
  assert.equal(Authz.contentNeed("/content/Storyline/Other.md", { openNotes }), "dm");
  assert.equal(Authz.contentNeed("/content/Storyline/x/../Opening%20scene.md", { openNotes }), "player");
  assert.equal(Authz.contentNeed("/content/../Storyline/Opening%20scene.md", { openNotes }), "dm", "an address that climbs out is nothing");
});

// ---------- a running server with a pack that lists extra notes ----------
// The DM's screen: its hello (catalog and content key).
function dmHello(s) {
  return new Promise((resolve, reject) => {
    const req = http.get(s.base + "/api/events?role=dm&name=DM", res => {
      let rest = ""; res.setEncoding("utf8");
      res.on("data", chunk => {
        rest += chunk;
        for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
          const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
          const m = JSON.parse(line.slice(6)); if (m.type === "hello") resolve(m);
        }
      });
      res.on("error", () => {});
    });
    req.on("error", reject); s.streams.push(req);
  });
}
async function pack(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-extra-notes-")), data = path.join(root, "data"), content = path.join(root, "content");
  const put = (rel, body) => { const f = path.join(content, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
  fs.mkdirSync(data);
  put("Lairs/images/01 Village map.png", png); put("Lairs/images/02 Hall map.png", png); put("Lairs/02 Hall.md", "# Hall\n\nSize: 20 x 15 squares\n");
  put("Lairs/01 Village.md", "# Village\n\nSize: 24 x 16 squares\n");
  put("Player Guide/Welcome.md", front("player-open"));
  put("Story & Rules/Rules.md", "# Rules\n\nSee [[Map index]] and [[Storyline/Opening scene]].\n");
  put("Maps/Map index.md", front("dm-only"));
  put("Storyline/Opening scene.md", front("player-open"));
  put("Storyline/Secret scene.md", front("dm-only"));
  put("Locations/Discoverable.md", front("player-discoverable"));
  put("Locations/Plain.md", "# No front matter\n");
  put("DM Secrets/Deep/Plan.md", front("player-open"));
  put("content/map-configs/x.md", front("player-open"));
  put("Planning/Not a note.md/keep.txt", "a folder named like a note");
  fs.writeFileSync(path.join(root, "outside.md"), front("player-open"));
  fs.mkdirSync(path.join(root, "elsewhere")); fs.writeFileSync(path.join(root, "elsewhere", "out.md"), front("player-open"));
  let linked = true; try { fs.symlinkSync(path.join(root, "elsewhere"), path.join(content, "Linked"), "junction"); } catch { linked = false; }
  put("campaign.json", JSON.stringify({ ...base, navigationMaps: ["01 Village"], extraNotes: [
    { path: "Maps/Map index.md", group: "Maps" },
    { path: "Storyline/Opening scene.md", group: "Story", audience: "players" },
    { path: "Storyline/Secret scene.md", group: "Story", audience: "players" },
    { path: "Locations/Discoverable.md", group: "Places", audience: "players" },
    { path: "Locations/Plain.md", group: "Places", audience: "players" },
    { path: "DM Secrets/Deep/Plan.md", group: "Secrets", audience: "players" },
    { path: "Story & Rules/Rules.md", group: "Again" },
    { path: "../outside.md" }, { path: "Maps/Missing.md" }, { path: "content/map-configs/x.md" },
    { path: "Linked/out.md" }, { path: "Planning/Not a note.md" },
  ] }));
  const s = server(t, { root, data, content });
  await s.start();
  return { s, linked };
}
const EXTRAS = ["Maps/Map index.md", "Storyline/Opening scene.md", "Storyline/Secret scene.md", "Locations/Discoverable.md", "Locations/Plain.md", "DM Secrets/Deep/Plan.md"];
const urlOf = rel => "/content/" + encodeURI(rel);

test("extra notes are in the DM's catalog by group, served by the same route, and opened to players only where both agree", async t => {
  const { s, linked } = await pack(t), hello = await dmHello(s), cat = hello.catalog;
  const extra = cat.notes.filter(n => n.extra);
  assert.deepEqual(extra.map(n => [n.group, n.name, n.url]), [
    ["Maps", "Map index", urlOf("Maps/Map index.md")], ["Story", "Opening scene", urlOf("Storyline/Opening scene.md")],
    ["Story", "Secret scene", urlOf("Storyline/Secret scene.md")], ["Places", "Discoverable", urlOf("Locations/Discoverable.md")],
    ["Places", "Plain", urlOf("Locations/Plain.md")], ["Secrets", "Plan", urlOf("DM Secrets/Deep/Plan.md")]]);
  assert.deepEqual(extra.filter(n => n.players).map(n => n.name), ["Opening scene"], "only the listed note whose front matter is player-open");
  assert.equal(cat.notes.filter(n => n.name === "Rules").length, 1, "a note the catalog already has is not listed twice");
  // every bad entry: one line in the log, and the server runs
  for (const [bad, why] of [["../outside.md", "climbs out"], ["Maps/Missing.md", "no such file"], ["content/map-configs/x.md", "private folder"], ["Planning/Not a note.md", "not a file"]])
    assert.match(s.output, new RegExp(`"${bad.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}".* was left out: .*${why}`), bad);
  if (linked) assert.match(s.output, /"Linked\/out\.md" was left out: it leads outside the campaign folder/);
  assert.ok(!cat.notes.some(n => /outside|Missing|map-configs|Linked|Not a note/.test(n.url)));
  // the DM's menu groups them (story.js draws an optgroup per group)
  const groups = {}; for (const n of cat.notes.filter(n => !n.hidden)) (groups[n.group] = groups[n.group] || []).push(n.name);
  assert.deepEqual(groups.Maps, ["Map index"]); assert.deepEqual(groups.Story, ["Opening scene", "Secret scene"]);

  const ck = "?ck=" + hello.you.contentKey, status = async p => { const r = await fetch(s.base + p); await r.arrayBuffer(); return r.status; };
  for (const rel of EXTRAS) {
    assert.equal(await status(urlOf(rel) + ck), 200, "the DM: " + rel);
    assert.equal(await status(urlOf(rel)), rel === "Storyline/Opening scene.md" ? 200 : 404, "a player: " + rel);
  }
  assert.equal(await status(urlOf("content/map-configs/x.md") + ck), 403, "the private folder stays refused, to the DM too");
  const player = await (await fetch(s.base + "/api/catalog")).json();
  assert.deepEqual(player.notes.map(n => n.name).sort(), ["Opening scene", "Welcome"], "a player's catalog: the Player Guide and the opened note");
});

test("wiki links to extra notes open in the app (notes.js noteLink, unchanged)", async t => {
  const { s } = await pack(t), cat = (await dmHello(s)).catalog;
  const ctx = vm.createContext({ catalog: cat, isDM: () => true, decodeURI, String });
  vm.runInContext(client("notes.js"), ctx);
  assert.equal(ctx.noteLink("Map index"), urlOf("Maps/Map index.md"));
  assert.equal(ctx.noteLink("Storyline/Opening scene#Arrival"), urlOf("Storyline/Opening scene.md"));
  assert.equal(ctx.noteLink("DM Secrets/Deep/Plan"), urlOf("DM Secrets/Deep/Plan.md"));
  assert.equal(ctx.noteLink("Missing"), null);
});

test("a navigation map is flagged with no grid; other maps are unchanged", async t => {
  const { s } = await pack(t), cat = (await dmHello(s)).catalog;
  const village = cat.maps.find(m => m.name === "01 Village"), hall = cat.maps.find(m => m.name === "02 Hall");
  assert.deepEqual([village.navigation, village.grid, village.cols], [true, false, null], "its room note's size is not used for a grid");
  assert.deepEqual([hall.navigation, hall.grid, hall.cols], [undefined, undefined, 20]);
  const player = await (await fetch(s.base + "/api/catalog")).json();
  assert.equal(player.maps.find(m => m.url === village.url).grid, false);
});

// drawGrid() as the page has it, on a page made of plain objects (as grid-style-play.test.js)
function drawn(maps, view) {
  const app = client("app.js"), els = {}, $ = k => els[k] ??= { style: {} };
  const ctx = vm.createContext({ $, GridStyle, state: {}, catalog: { maps }, localStorage: { getItem: () => null }, viewMap: () => view, cell: () => 50, isDM: () => true });
  vm.runInContext(app.slice(app.indexOf("function drawGrid()"), app.indexOf("// ---------- tokens ----------")) + "\ndrawGrid();", ctx);
  return els["#tokens"].style.backgroundImage;
}
test("the board draws no grid on a navigation map, and the map list names it", () => {
  const maps = [{ url: "/nav", grid: false, navigation: true }, { url: "/room", cols: 20 }];
  assert.equal(drawn(maps, "/nav"), "none");
  assert.notEqual(drawn(maps, "/room"), "none");
  assert.notEqual(drawn([], "/room"), "none");
  assert.match(client("app.js"), /\$\("#maps"\)\.innerHTML = catalog\.maps\.map\(m => `<option[^`]*\$\{m\.navigation \? " \(navigation map\)" : ""\}<\/option>`\)/);
});

// ---------- the Halloween pack (no campaign.json): exactly the catalog it had ----------
test("the Halloween catalog is unchanged: 31 notes, 21 maps, 21 monsters, 23 tokens, 20 doors for the DM", async t => {
  const halloween = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
  assert.ok(!fs.existsSync(path.join(halloween, "campaign.json")));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-extra-notes-h-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const s = server(t, { root, data, content: halloween }); await s.start();
  const cat = (await dmHello(s)).catalog;
  assert.deepEqual([cat.notes.length, cat.maps.length, cat.monsters.length, cat.tokens.length, cat.doors.length], [31, 21, 21, 23, 20]);
  assert.ok(!cat.notes.some(n => "extra" in n || "players" in n));
  assert.ok(!cat.maps.some(m => "navigation" in m || "grid" in m));
  assert.ok(cat.maps.every(m => Number.isInteger(m.cols)), "every Halloween room keeps its grid size");
  assert.ok(!/extra note|navigationMaps|campaign\.json/.test(s.output));
  const player = await (await fetch(s.base + "/api/catalog")).json();
  assert.ok(player.notes.length >= 1 && player.notes.every(n => n.url.startsWith("/content/Player%20Guide/")));
});
