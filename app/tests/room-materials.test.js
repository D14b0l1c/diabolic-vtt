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
  "00 Hall": { creatures: [], events: ["house"], tools: ["candyRolls"], notes: ["Notes/Hall.md"] },
  "01 Cellar": { creatures: ["rat"], events: ["creak"], books: ["the old book"], essences: ["Essence of Rats"] } } };

test("a room's lists are joined with everywhere, and areas, titles and note paths become ids and addresses", () => {
  const warned = [], r = RoomMaterials.resolve(RoomMaterials.normalize(FILE), known, m => warned.push(m));
  assert.deepEqual(warned, []);
  assert.deepEqual(r.kinds, ["creatures", "events", "books", "essences", "tools", "notes"]);
  assert.deepEqual(r.rooms["00 Hall"], { creatures: ["Guide"], events: ["knock", "creak"], books: [], essences: [], tools: ["candyRolls"], notes: ["/content/Rules/", "/content/Notes/Hall.md"] });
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
