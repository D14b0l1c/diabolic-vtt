// What the DM gives or shows to chosen players (the grant action): only they are sent it, its files open only at the address
// they were sent, and the DM takes it back. client/given.js offers all players, a group or chosen heroes.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { apiFixture, until } = require("./api-test-kit.js");
const Given = require("../client/given.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const STARTER = path.join(__dirname, "..", "..", "VTT Engine", "Starter Campaign");
const hero = (id, name, owner) => ({ id, name, owner, cls: "Fighter", level: 1, hp: 12, hpMax: 12, ac: 16 });

async function table(t, cards) {
  const f = await apiFixture(t, { env: {}, setup: content => {
    fs.rmSync(content, { recursive: true, force: true }); fs.cpSync(STARTER, content, { recursive: true });
    fs.writeFileSync(path.join(content, "Lairs", "images", "Secret drawing.png"), png);
    if (cards) { fs.mkdirSync(path.join(content, "content"), { recursive: true }); fs.writeFileSync(path.join(content, "content", "room-materials.json"), JSON.stringify({ version: 1, rooms: {}, itemCards: cards })); }
  } });
  const dm = await f.screen("dm", "DM");
  const act = (screen, a) => f.post("/api/action", a, { "content-type": "application/json", "x-connection": screen.id });
  for (const [id, name, owner] of [["hero-pat", "Hero Pat", "Pat"], ["hero-sam", "Hero Sam", "Sam"], ["hero-kim", "Hero Kim", "Kim"]]) assert.ok((await act(dm, { type: "sheet", owner, sheet: hero(id, name, owner) })).status < 300);
  const pat = await f.screen("player", "Pat", "&hero=hero-pat"), sam = await f.screen("player", "Sam", "&hero=hero-sam"), kim = await f.screen("player", "Kim", "&hero=hero-kim");
  // what a screen has been sent last; a chat line sent after the action tells when its state has arrived
  let marks = 0;
  const view = async s => {
    if (s === dm) return (await f.get("/api/v1/game/state?view=dm", { "x-connection": dm.id })).json();
    const text = "sync " + (++marks);
    await act(dm, { type: "chat", text });
    await until(s.name + " is up to date", () => JSON.stringify(s.messages).includes(text));
    return (s.messages.filter(m => m.type === "state").at(-1) || s.hello).state;
  };
  const picture = "/content/" + encodeURI("Lairs/images/Secret drawing.png");
  return { f, dm, pat, sam, kim, act, view, picture };
}

for (const [audience, to, gets] of [["all players", "all", [true, true, true]], ["a group", ["hero-pat", "hero-sam"], [true, true, false]], ["one player", ["hero-kim"], [false, false, true]]]) {
  test("a picture shown to " + audience + " reaches those screens and no other", async t => {
    const { f, dm, pat, sam, kim, act, view, picture } = await table(t);
    assert.ok((await act(dm, { type: "grant", kind: "picture", ref: picture, to })).status < 300);
    for (const [i, screen] of [pat, sam, kim].entries()) {
      const v = await view(screen), got = v.granted || [];
      assert.equal(got.length, gets[i] ? 1 : 0, "screen " + i);
      assert.ok(!v.grants, "a player is never sent the list of who holds what");
      if (!gets[i]) continue;
      const url = got[0].files.pictures[0];
      assert.match(url, /^\/granted\/[a-f0-9]{48}\/p0\.png$/);
      const r = await f.get(url);
      assert.equal(r.status, 200);
      assert.deepEqual(Buffer.from(await r.arrayBuffer()), png);
    }
    const held = (await view(dm)).grants;
    assert.equal(held.length, to === "all" ? 1 : to.length);
  });
}

test("taken back, its address stops working; a player cannot give; a hero sent nothing sees nothing", async t => {
  const { f, dm, pat, sam, act, view, picture } = await table(t);
  assert.equal((await act(pat, { type: "grant", kind: "picture", ref: picture, to: "all" })).status, 403);
  assert.ok(!(await view(pat)).granted);
  assert.ok((await act(dm, { type: "grant", kind: "picture", ref: picture, to: ["hero-pat"] })).status < 300);
  const url = (await view(pat)).granted[0].files.pictures[0];
  assert.ok(!JSON.stringify(sam.messages).includes(url.split("/")[2]), "nobody else is sent the address");
  const id = (await view(dm)).grants[0].id;
  assert.equal((await act(pat, { type: "grantTake", id })).status, 403);
  assert.ok((await act(dm, { type: "grantTake", id })).status < 300);
  assert.ok(!(await view(pat)).granted);
  assert.equal((await f.get(url)).status, 404);
  for (const ref of ["/content/campaign.json", "/content/../server.js", "/content/nothing.png"]) {
    await act(dm, { type: "grant", kind: "picture", ref, to: "all" });
    assert.ok(!(await view(pat)).granted, ref);
  }
});

test("an item given to chosen heroes goes into each one's inventory through the party ledger", async t => {
  const { dm, act, view } = await table(t);
  assert.ok((await act(dm, { type: "grant", kind: "item", ref: "Brass Bell", to: ["hero-pat", "hero-kim"] })).status < 300);
  const sheets = (await view(dm)).sheets, carried = id => (sheets.find(s => s.id === id).carried || []).map(c => c.name);
  assert.deepEqual([carried("hero-pat"), carried("hero-kim"), carried("hero-sam")], [["Brass Bell"], ["Brass Bell"], []]);
});

test("the audience picker's groups come from the party's groups and the groups sent into lairs", () => {
  const heroes = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(Given.groupsOf(heroes, { a: 2, b: 1, c: 2 }, [{ lair: "The Cellar", heroes: ["b", "gone"] }]),
    [{ label: "Group 1", ids: ["b"] }, { label: "Group 2", ids: ["a", "c"] }, { label: "In The Cellar", ids: ["b"] }]);
  assert.equal(Given.pictureOf("http://host:1/content/A%20b.PNG?ck=x"), "/content/A%20b.PNG");
  assert.equal(Given.pictureOf("/uploads/x.png"), "");
});

// ---------- what a hero carries is for that hero's player ----------
const everything = screen => JSON.stringify(screen.messages) + JSON.stringify(screen.hello);

test("a given item, and loot taken from the party's list, is sent to its holder and no other player", async t => {
  const { dm, pat, sam, act, view } = await table(t);
  assert.ok((await act(dm, { type: "grant", kind: "item", ref: "Brass Bell", to: ["hero-pat"] })).status < 300);
  assert.ok((await act(dm, { type: "partyLoot", op: "add", name: "Silver Spoon", qty: 1 })).status < 300);
  const id = (await view(dm)).party.items[0].id;
  assert.ok((await act(dm, { type: "partyTake", id, sheetId: "hero-pat" })).status < 300);
  const mine = (await view(pat)).sheets.find(s => s.id === "hero-pat"), seen = (await view(sam)).sheets.find(s => s.id === "hero-pat");
  assert.deepEqual(mine.carried.map(c => c.name), ["Brass Bell", "Silver Spoon"]);
  assert.ok(seen && !seen.carried, "the other player is told of the hero, not of what it carries");
  for (const secret of ["Brass Bell", "Silver Spoon"]) {
    assert.ok(everything(pat).includes(secret));
    assert.ok(!everything(sam).includes(secret), "nothing sent to another player names " + secret);
  }
});

test("another player's save of a hero keeps what that hero carries, and its attacks named after it", async t => {
  const { dm, pat, sam, act, view } = await table(t);
  assert.ok((await act(dm, { type: "grant", kind: "item", ref: "Moon Blade", to: ["hero-pat"] })).status < 300);
  const before = (await view(dm)).sheets.find(s => s.id === "hero-pat");
  assert.ok((await act(pat, { type: "sheetPatch", id: "hero-pat", patch: { attacks: [{ name: "Moon Blade", hit: 5, dmg: "1d8" }, { name: "Fist", hit: 2, dmg: "1" }], inventory: "a rope" } })).status < 300);
  const seen = (await view(sam)).sheets.find(s => s.id === "hero-pat");
  assert.deepEqual([seen.attacks.map(a => a.name), seen.inventory, seen.carried], [["Fist"], "", undefined]);
  assert.ok((await act(sam, { type: "sheet", sheet: { ...seen, name: "Renamed" } })).status < 300);
  assert.ok((await act(sam, { type: "sheetPatch", id: "hero-pat", patch: { inventory: "", attacks: [] } })).status < 300);
  const after = (await view(dm)).sheets.find(s => s.id === "hero-pat");
  assert.equal(after.name, "Renamed");
  assert.equal(after.inventory, "a rope");
  assert.deepEqual(after.carried, before.carried);
  assert.deepEqual(after.attacks.map(a => a.name), ["Moon Blade"]);
});

// ---------- what a held item reads and shows ----------
test("a held item's text and picture reach its holder only, and the picture's address ends when it is given back", async t => {
  const g = await table(t, { "Brass Bell": { text: "It hums when nobody is near.", art: "Lairs/images/Secret drawing.png" } });
  assert.ok((await g.act(g.dm, { type: "grant", kind: "item", ref: "Brass Bell", to: ["hero-pat"] })).status < 300);
  const card = (await g.view(g.pat)).itemCards["brass bell"];
  assert.equal(card.text, "It hums when nobody is near.");
  assert.match(card.art, /^\/granted\/[a-f0-9]{48}\/item\.png$/);
  assert.equal((await g.f.get(card.art)).status, 200);
  assert.ok(!(await g.view(g.sam)).itemCards);
  assert.ok(!everything(g.sam).includes("It hums") && !everything(g.sam).includes(card.art));
  assert.ok((await g.act(g.pat, { type: "partyPut", sheetId: "hero-pat", index: 0, key: "Brass Bell" })).status < 300);
  assert.equal((await g.f.get(card.art)).status, 404);
});

test("an item card needs a text or a picture inside the pack", () => {
  const said = [], out = require("../engine/room-materials.js").normalize({ version: 1, rooms: {}, itemCards: { Bell: { text: " Ring. " }, Bad: { art: "../server.js.png" }, Empty: {} } }, m => said.push(m));
  assert.deepEqual([...out.cards], [["bell", { text: "Ring." }]]);
  assert.equal(said.length, 2);
});
