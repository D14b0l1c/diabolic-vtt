// A campaign pack may carry content/room-materials.json: what belongs to each map. engine/room-materials.js checks it, the DM
// alone is sent it, and client/room-materials.js shows the DM only the materials of the map on screen.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const RoomMaterials = require("../engine/room-materials.js");
const Client = require("../client/room-materials.js");
const { server } = require("./server-test-kit.js");

const known = {
  maps: ["00 Hall", "01 Cellar", "02 Attic"], creatures: ["Rat", "Ghost", "Guide"], areas: [{ id: "house", events: [{ id: "knock" }, { id: "creak" }] }],
  books: [{ id: "b1", title: "The Old Book" }], essences: ["Essence of Rats"], noteExists: p => p !== "Notes/Gone.md", url: p => "/content/" + p
};
const FILE = { version: 1, everywhere: { creatures: ["Guide"], notes: ["Rules/"] }, rooms: {
  "00 Hall": { creatures: [], events: ["house"], tools: ["candy"], notes: ["Notes/Hall.md"] },
  "01 Cellar": { creatures: ["rat"], events: ["creak"], books: ["the old book"], essences: ["Essence of Rats"] } } };

test("a room's lists are joined with everywhere, and areas, titles and note paths become ids and addresses", () => {
  const warned = [], r = RoomMaterials.resolve(RoomMaterials.normalize(FILE), known, m => warned.push(m));
  assert.deepEqual(warned, []);
  assert.deepEqual(r.kinds, ["creatures", "events", "books", "essences", "tools", "notes"]);
  assert.deepEqual(r.rooms["00 Hall"], { creatures: ["Guide"], events: ["knock", "creak"], books: [], essences: [], tools: ["candy"], notes: ["/content/Rules/", "/content/Notes/Hall.md"] });
  assert.deepEqual(r.rooms["01 Cellar"].creatures, ["Guide", "Rat"]);
  assert.deepEqual(r.rooms["01 Cellar"].books, ["b1"]);
  assert.deepEqual(r.own["00 Hall"], ["creatures", "events", "tools", "notes"]);
  assert.ok(!("02 Attic" in r.rooms), "a map without an entry has none");
});
test("unknown names are each said once and passed over; a file that cannot be used is null", () => {
  const warned = [], r = RoomMaterials.resolve(RoomMaterials.normalize({ version: 1, rooms: {
    "00 Hall": { creatures: ["Dragon"], events: ["nothing"], books: ["No Book"], tools: ["x"], notes: ["Notes/Gone.md"] },
    "99 Nowhere": { creatures: ["Rat"] }, "01 Cellar": { creatures: ["Dragon"], pets: [] } } }, m => warned.push(m)), known, m => warned.push(m));
  assert.deepEqual(r.rooms["00 Hall"], { creatures: [], events: [], books: [], tools: [], notes: [] });
  for (const word of ["Dragon", "nothing", "No Book", "tool", "Gone", "99 Nowhere", "pets"]) assert.equal(warned.filter(w => w.includes(word)).length, 1, word + ": " + warned.join(" | "));
  for (const bad of [null, [], { version: 2, rooms: {} }, { version: 1 }]) assert.equal(RoomMaterials.normalize(bad), null);
  assert.equal(RoomMaterials.load(path.join(os.tmpdir(), "no-such-pack")), null);
});
test("the DM's screen allows a map's own materials, and everything on a map without an entry or without the file", () => {
  const cat = { maps: [{ name: "00 Hall", url: "/h" }, { name: "02 Attic", url: "/a" }], roomMaterials: RoomMaterials.resolve(RoomMaterials.normalize(FILE), known) };
  const L = Client.lists(cat, "/h");
  assert.equal(Client.allows(L, "creatures", "Rat"), false);
  assert.equal(Client.allows(L, "creatures", "Guide"), true);
  assert.equal(Client.allowsNote(L, "/content/Rules/Dice.md"), true);
  assert.equal(Client.allowsNote(L, "/content/Notes/Cellar.md"), false);
  for (const none of [Client.lists(cat, "/a"), Client.lists({ maps: cat.maps }, "/h"), Client.lists(cat, "/uploaded")]) {
    assert.equal(none, null);
    assert.equal(Client.allows(none, "creatures", "Rat"), true);
    assert.equal(Client.allowsNote(none, "/content/Notes/Cellar.md"), true);
  }
  const notes = [{ name: "Hall", url: "/content/Notes/Hall.md", hidden: true, group: "x" }, { name: "Rules", url: "/content/Rules/Dice.md", group: "y" }];
  assert.deepEqual(Client.extras({ ...cat, notes }, "/h").map(n => n.url), ["/content/Notes/Hall.md"], "a note the menu leaves out is offered on its map");
  assert.deepEqual(Client.extras({ ...cat, notes }, "/a"), []);
});

test("a monster no map names, one the DM added to the campaign, is listed on every map", () => {
  const cat = { roomMaterials: { rooms: { "00 Hall": { creatures: [] }, "01 Cellar": { creatures: ["Rat"] } } } };
  assert.equal(Client.unlisted(cat, "Bog Shambler"), true); assert.equal(Client.unlisted(cat, "Rat"), false); assert.equal(Client.unlisted({}, "Rat"), true);
});

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l5k8VwAAAABJRU5ErkJggg==", "base64");
async function pack(t, file) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-rooms-")), data = path.join(root, "data"), content = path.join(root, "content");
  const put = (rel, body) => { const f = path.join(content, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
  fs.mkdirSync(data);
  put("Lairs/images/00 Hall map.png", png); put("Lairs/00 Hall.md", "# Hall\n\nSize: 20 x 15 squares\n");
  if (file) put("content/room-materials.json", JSON.stringify(file));
  const s = server(t, { root, data, content });
  await s.start();
  return s;
}
const hello = (s, role) => s.connect(`${s.base}/api/events?role=${role}&name=${role}`, (res, done) => {
  let text = "";
  res.on("data", d => { text += d; const m = text.match(/data: (\{[^\n]*"type":"hello"[^\n]*\})\n/); if (m) done(JSON.parse(m[1])); });
});
test("the DM's catalog has the materials; a player is sent nothing of them and cannot fetch the file", async t => {
  const s = await pack(t, { version: 1, rooms: { "00 Hall": { creatures: [], notes: [] } } });
  const dm = await hello(s, "dm"), player = await hello(s, "player");
  assert.deepEqual(dm.catalog.roomMaterials.rooms, { "00 Hall": { creatures: [], notes: [] } });
  assert.ok(!("roomMaterials" in player.catalog));
  assert.ok(!("roomMaterials" in await (await fetch(s.base + "/api/catalog")).json()));
  const r = await fetch(s.base + "/content/content/room-materials.json"); await r.arrayBuffer();
  assert.equal(r.status, 404);
});
test("a pack without the file sends the DM nothing new", async t => {
  const s = await pack(t, null), dm = await hello(s, "dm");
  assert.ok(!("roomMaterials" in dm.catalog));
});

// the shipped campaigns, where their packs are present: every name in their file is one the campaign has
for (const campaign of ["halloween-haunted-mansion", "winter-wonderland"]) {
  const content = path.join(__dirname, "../../campaigns", campaign);
  const skip = !fs.existsSync(path.join(content, "content", "room-materials.json")) && "the pack has no room materials";
  test(campaign + ": the room materials name only what the campaign has", { skip }, async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-rooms-real-")), data = path.join(root, "data");
    fs.mkdirSync(data);
    const s = server(t, { root, data, content });
    await s.start();
    const { catalog } = await hello(s, "dm");
    assert.ok(Object.keys(catalog.roomMaterials.rooms).length > 0);
    assert.ok(!/room-materials\.json/.test(s.output), s.output);
  });
}

test("the Creator ticks a map's own materials, locks every map's and keeps names it does not offer", () => {
  const Creator = require("../client/creator.js");
  const boxes = Creator.materialsBoxes({ file: RoomMaterials.normalize(FILE), choices: { creatures: [{ value: "Guide", label: "Guide" }, { value: "Rat", label: "Rat" }], events: [], notes: [] } }, "00 Hall");
  const of = kind => boxes.find(g => g.kind === kind).items.map(i => [i.value, i.on, i.everywhere]);
  assert.deepEqual(of("creatures"), [["Guide", true, true], ["Rat", false, false]]);
  assert.deepEqual(of("notes"), [["Rules/", true, true], ["Notes/Hall.md", true, false]]);
  assert.deepEqual(of("events"), [["house", true, false]]);
});
test("a save keeps the other rooms, takes a map's list out, and never writes over a file it cannot read", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-rooms-save-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  RoomMaterials.save(root, "00 Hall", { creatures: ["Rat"], notes: [] });
  RoomMaterials.save(root, "01 Cellar", { creatures: [] });
  RoomMaterials.save(root, "00 Hall", { creatures: ["Ghost"] });
  const read = () => JSON.parse(fs.readFileSync(path.join(root, "content", "room-materials.json"), "utf8")).rooms;
  assert.deepEqual(read(), { "00 Hall": { creatures: ["Ghost"] }, "01 Cellar": { creatures: [] } });
  RoomMaterials.save(root, "00 Hall", null);
  assert.deepEqual(Object.keys(read()), ["01 Cellar"]);
  for (const [map, lists] of [["", {}], ["__proto__", {}], ["01 Cellar", { pets: [] }], ["01 Cellar", []]]) assert.throws(() => RoomMaterials.save(root, map, lists), { code: "BAD_MATERIALS" }, map);
  fs.writeFileSync(path.join(root, "content", "room-materials.json"), "not json");
  assert.throws(() => RoomMaterials.save(root, "00 Hall", {}), { code: "BAD_MATERIALS" });
  assert.equal(fs.readFileSync(path.join(root, "content", "room-materials.json"), "utf8"), "not json");
});
test("a map's reminder is kept until its book has been shown, and a Creator save keeps it", t => {
  const file = { version: 1, rooms: { "00 Hall": { creatures: [], reminders: [{ text: "Give the book.", until: "The Old Book" }, { text: "Ring the bell." }] } } };
  const L = RoomMaterials.resolve(RoomMaterials.normalize(file), known).rooms["00 Hall"];
  assert.deepEqual(L.reminders, [{ text: "Give the book.", until: "b1" }, { text: "Ring the bell." }]);
  assert.equal(Client.reminders(L, []).length, 2);
  assert.deepEqual(Client.reminders(L, ["b1"]).map(r => r.text), ["Ring the bell."]);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-rooms-remind-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, "content"));
  fs.writeFileSync(path.join(root, "content", "room-materials.json"), JSON.stringify(file));
  RoomMaterials.save(root, "00 Hall", { creatures: ["Rat"] });
  assert.equal(RoomMaterials.load(root).rooms["00 Hall"].reminders.length, 2);
});

test("a part of a note that belongs to a room is left out on other maps, down to the next heading of its level", () => {
  const Client = require("../client/room-materials.js"), url = "/content/Guide.md";
  const note = "# Guide\n## Candy\nrolls\n### Table\n| 1 |\n## Combat\nhit\n## Door\nroll\n";
  const owned = [url + "#Candy", url + "#Door", "/content/Other.md#Combat"];
  assert.equal(Client.cut(note, url, owned, []), "# Guide\n## Combat\nhit");
  assert.equal(Client.cut(note, url, owned, [url + "#Candy"]), "# Guide\n## Candy\nrolls\n### Table\n| 1 |\n## Combat\nhit");
  assert.equal(Client.cut(note, "/content/Else.md", owned, []), note);
});

test("a room's tools and sections: a tool no entry names is not filtered, sections are checked against the notes", () => {
  const Engine = require("../engine/room-materials.js"), said = [];
  const pack = Engine.normalize({ version: 1, rooms: { Hall: { tools: ["candy", "fifthToll"], sections: ["Guide.md#Candy", "Gone.md#Candy"] }, Cellar: { tools: [] } } });
  const out = Engine.resolve(pack, { maps: ["Hall", "Cellar"], noteExists: p => p === "Guide.md", url: p => "/content/" + p }, m => said.push(m));
  assert.deepEqual(out.tools, ["candy", "fifthToll"]); // the others are not filtered
  assert.deepEqual(out.rooms.Cellar.tools, []);
  assert.deepEqual(out.rooms.Hall.sections, ["/content/Guide.md#Candy"]);
  assert.equal(said.length, 1);
});

test("the tracker leaves out the summoning and a resurrection off their room", () => {
  const Panel = require("../client/campaign-ledger-panel.js"), st = { sheets: [{ id: "h", name: "Hero" }] };
  const c = { fallen: { h: 1 } };
  assert.match(Panel.html(c, st), /Fifth Toll[\s\S]*data-led="revive"/);
  const off = Panel.html(c, st, { toll: false, revive: false });
  assert.doesNotMatch(off, /Fifth Toll|data-led="revive"/);
  assert.match(off, /class="dead">dead/);
});

// ---------- the Library Discovery Roll: a search in any library room finds any book ----------
test("a rolled book is recovered in the room that shelves it and only located from another room or behind a ward", () => {
  const LP = require("../client/library-panel.js"), book = { id: "b" };
  const rooms = { Reception: { books: ["a", "b", "c"] }, Hall: { books: ["b"] }, Study: { books: [] }, Sealed: { books: ["c"], warded: true } };
  assert.deepEqual(LP.shelvesOf(rooms, "b"), [{ name: "Hall", warded: false }], "a directory is not where a book stands");
  const ops = (id, room, entry) => LP.rollResult(book, LP.shelvesOf(rooms, id), room, entry).ops.map(o => o[1]);
  assert.equal(LP.placeOf({ rooms }, "b"), "Hall");
  assert.equal(LP.placeOf({ rooms, places: { b: "A gift - Hall" } }, "b"), "A gift - Hall");
  assert.deepEqual(ops("b", "Hall"), ["Recover"]);
  assert.deepEqual(ops("b", "Study"), ["Mark as Located"]);
  assert.deepEqual(ops("b", "Reception"), ["Mark as Located"]);
  assert.deepEqual(ops("c", "Sealed"), ["Recover", "Mark as Located"]);
  assert.deepEqual(ops("b", "Study", { id: "b", located: true }), []);
  assert.deepEqual(ops("b", "Hall", { id: "b", located: true }), ["Recover"]);
  assert.deepEqual(ops("b", "Hall", { id: "b" }), []);
});

test("the campaign's library rooms can roll every numbered book, and each book has one shelf", t => {
  const root = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland"), file = path.join(root, "content", "room-materials.json");
  if (!fs.existsSync(file)) return t.skip("no room materials in this checkout");
  const LP = require("../client/library-panel.js"), rooms = JSON.parse(fs.readFileSync(file, "utf8")).rooms;
  const books = JSON.parse(fs.readFileSync(path.join(root, "campaign.json"), "utf8")).library.books.filter(b => b.discovery);
  assert.equal(books.length, 30);
  const titled = Object.fromEntries(Object.entries(rooms).map(([n, r]) => [n, { ...r, books: r.books || [] }]));
  for (const b of books) assert.equal(LP.shelvesOf(titled, b.title).length, 1, b.title);
  for (const name of Object.keys(rooms)) if (/^(0[2-9]|10) /.test(name)) assert.ok(rooms[name].books, name + " offers the roll");
});

test("the map's reminder and the show-everything switch are not folded away with the other tools", () => {
  assert.match(fs.readFileSync(path.join(__dirname, "..", "client", "dm-modes.js"), "utf8"), /keep = el\.id === "roomReminder" \|\|[^\n]*rm-switch/);
});
