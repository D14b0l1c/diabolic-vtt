// Run from repository root: node --test app/tests/storage/shared-homebrew.test.js
// Homebrew of several DMs on one server (docs/shared-homebrew.md): what a DM keeps is private until they share it; another DM then finds and
// uses it and changes nothing of it. With the games in files and in the database, across a move between the two, and from an older database.
"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict"), http = require("node:http"), path = require("node:path"), fs = require("node:fs");
const { W, ALL, host, imported, lamps, tool, key, until } = require("./play-workshop-kit.js");
const { installed, opened, raw } = require("./storage-kit.js");

const TIME = { timeout: 300000 }, ON = { ...ALL, BUILDERS: "1" }, L = "/api/builder", B = "/api/v1/game/backups";
// Somebody who signs in with a name and a code, with an open screen of their own. Answers their ask, as the kit's: { status, body, code, etag }.
async function person(h, role, name, secret) {
  const json = { "content-type": "application/json" }, r = await fetch(h.s.base + "/api/auth/login", { method: "POST", headers: json, body: JSON.stringify({ role, name, secret }) });
  assert.equal(r.status, 200, await r.clone().text()); const cookie = r.headers.getSetCookie()[0].split(";")[0], who = await r.json();
  const id = await new Promise((done, failed) => {
    let text = ""; const req = http.get(h.s.base + "/api/events?role=" + role, { headers: { cookie } }, res => { res.setEncoding("utf8"); res.on("error", () => {}); res.on("data", d => { text += d; const m = text.match(/"connection":"([^"]+)"/); if (m) done(m[1]); }); });
    req.on("error", failed); h.s.streams.push(req);
  });
  const ask = async (at, body, { method, headers = {} } = {}) => {
    const r = await fetch(h.s.base + at, { method: method || (body === undefined ? "GET" : "POST"), headers: { cookie, "x-connection": id, ...(Buffer.isBuffer(body) ? {} : json), ...headers }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
    const text = await r.text(); let out = text; try { out = JSON.parse(text); } catch {} return { status: r.status, body: out, etag: r.headers.get("etag"), code: out?.error?.code };
  };
  const good = async (...a) => { const r = await ask(...a); assert.ok(r.status < 300, a[0] + ": " + r.status + " " + JSON.stringify(r.body)); return r.body; };
  const check = async pack => {
    const bytes = Buffer.from(JSON.stringify(pack)), { id } = await good(W + "/imports", { purpose: "content", fileName: "a.json", declaredBytes: bytes.length }, { headers: { "idempotency-key": key() } });
    await good(W + "/imports/" + id + "/file", bytes, { method: "PUT" });
    return until("checked", async () => { const r = await ask(W + "/imports/" + id); return r.body.state === "ready" && { id, tag: r.etag, preview: r.body.preview }; });
  };
  return { who, ask, good, check,
    install: async pack => { const job = await check(pack), r = await ask(W + "/imports/" + job.id + "/install", { digest: job.preview.digest }, { headers: { "if-match": job.tag, "idempotency-key": key() } }); assert.ok(r.status < 300, JSON.stringify(r.body)); return r.body; },
    use: async releases => { const at = W + "/games/main/sources", { etag } = await ask(at); return ask(at, { releases }, { method: "PUT", headers: { "if-match": etag, "idempotency-key": key() } }); },
    sources: async () => (await good(W + "/sources")).sources, share: (sourceKey, sharing) => ask(W + "/sources/" + sourceKey + "/sharing", { sharing }, { method: "PUT" }) };
}
const another = async (h, name) => person(h, "dm", name, (await h.good("/api/auth/dms", { action: "add", name })).code);
const seen = s => s.map(({ sourceId, mine, keeper, sharing, creator, releases }) => ({ sourceId, mine, keeper, sharing, creator, versions: releases.map(r => r.version) }));
const wick = { name: "Wick", data: { text: "Burns." }, own: { notes: "Stolen by the mayor." } };

for (const [where, more] of [["files", {}], ["the database", { EXPERIMENTAL_DATABASE: "1" }]]) test("collections, with games in " + where + ": private at first, then used by another DM and changed by nobody else", TIME, async t => {
  const h = await host(t, { protect: true, env: ON });
  if (more.EXPERIMENTAL_DATABASE) { await until("there is a game", () => fs.existsSync(path.join(h.data, "state.json"))); await h.stop(); await h.start({ data: imported(h).target, env: { ...ON, ...more } }); }
  const bob = await another(h, "Bob"); assert.equal(bob.who.name, "Bob");
  const pack = lamps(); pack.source.sharing = "shared"; // what the file says is its author's wish and opens nothing here
  const done = await h.install(pack); assert.deepEqual(await bob.sources(), []);
  assert.equal((await bob.use([done.releaseId])).code, "USE_REFUSED"); assert.equal((await bob.share(done.sourceKey, "shared")).code, "NOT_FOUND");
  assert.equal((await bob.ask(W + "/export", { collections: [done.releaseId] })).code, "NOT_FOUND");
  // shared: found by its author and its keeper, and used
  assert.equal((await h.ask(W + "/sources/" + done.sourceKey + "/sharing", { sharing: "everybody" }, { method: "PUT" })).code, "BAD_REQUEST");
  assert.equal((await h.good(W + "/sources/" + done.sourceKey + "/sharing", { sharing: "shared" }, { method: "PUT" })).sharing, "shared");
  assert.deepEqual(seen(await bob.sources()), [{ sourceId: pack.source.id, mine: false, keeper: "DM", sharing: "shared", creator: pack.source.author, versions: ["1.0.0"] }]);
  const used = await bob.use([done.releaseId]); assert.equal(used.status, 200, JSON.stringify(used.body)); assert.ok((await h.list("spell")).some(o => o.collection && o.collection.author === pack.source.author));
  // and still the keeper's alone to share, to pass on and to give a new version: the same file from Bob is a collection of Bob's own
  assert.equal((await bob.share(done.sourceKey, "private")).code, "NOT_FOUND"); assert.equal((await bob.ask(W + "/export", { collections: [done.releaseId] })).code, "NOT_FOUND"); assert.deepEqual((await bob.good(W + "/export")).collections, []);
  assert.equal((await bob.check(lamps("2.0.0"))).preview.summary.changed, 0, "it is not compared with somebody else's");
  const his = await bob.install(lamps("2.0.0")); assert.notEqual(his.sourceKey, done.sourceKey);
  assert.deepEqual(seen((await h.good(W + "/sources")).sources).map(s => [s.mine, s.versions]), [[true, ["1.0.0"]]], "Bob's is private");
  // a new version stays shared, and changes no game
  const next = await h.install(lamps("3.0.0")); assert.deepEqual((await bob.sources()).find(s => !s.mine).releases.map(r => r.version), ["3.0.0", "1.0.0"]); assert.deepEqual((await h.using("main")).map(u => u[1]), ["1.0.0"]);
  // private again: the game keeps what it uses, also when it is opened anew, and gets nothing more
  await h.good(W + "/sources/" + done.sourceKey + "/sharing", { sharing: "private" }, { method: "PUT" });
  assert.equal((await bob.use([next.releaseId])).code, "USE_REFUSED"); assert.deepEqual((await bob.sources()).find(s => !s.mine).releases.map(r => r.version), ["1.0.0"]);
  const copy = await bob.good("/api/games/main/duplicate", { name: "Another" }); await h.good("/api/games/" + copy.game.id + "/resume", {}); await h.join(); assert.deepEqual((await h.using(copy.game.id)).map(u => u[1]), ["1.0.0"]);
  await h.start(); assert.ok((await h.list("spell")).some(o => o.collection)); assert.deepEqual((await h.using(copy.game.id)).map(u => u[1]), ["1.0.0"]);
});

test("what another DM has sent to be checked is theirs, a player gets nowhere, and a DM who is removed keeps what they had for when they are back", TIME, async t => {
  const h = await host(t, { protect: true, env: ON }), made = await h.good("/api/auth/dms", { action: "add", name: "Bob" }), bob = await person(h, "dm", "bob", made.code), job = await bob.check(lamps()), his = await bob.install(lamps());
  assert.equal((await h.ask(W + "/imports/" + job.id)).status, 404);
  const { code } = await h.good("/api/auth/players", { action: "add", name: "Mira" }), mira = await person(h, "player", "Mira", code);
  for (const [at, body, method] of [[W + "/sources"], [W + "/sources/" + his.sourceKey + "/sharing", { sharing: "shared" }, "PUT"], [L + "/item"], [L + "/sharing", { things: [], shared: true }], ["/api/auth/dms"]]) assert.equal((await mira.ask(at, body, { method })).status, 403, at);
  // only the server's own DM looks after the DMs
  for (const [at, body] of [["/api/auth/dms"], ["/api/auth/dms", { action: "add", name: "Cleo" }]]) assert.equal((await bob.ask(at, body)).code, "OWN_DM_REQUIRED");
  const mine = (await h.good("/api/auth/sessions")).sessions.find(s => s.current); assert.equal((await bob.ask("/api/auth/sessions", { action: "revoke", id: mine.id })).code, "OWN_DM_REQUIRED");
  await bob.good("/api/auth/sessions", { action: "revokeOthers" }); await h.good("/api/auth/sessions"); assert.equal((await mira.ask("/api/catalog")).status, 401);
  assert.equal((await h.ask("/api/auth/players", { action: "add", name: "Bob" })).code, "NAME_TAKEN"); assert.equal((await h.ask("/api/auth/dms", { action: "add", name: "Mira" })).code, "NAME_TAKEN");
  await bob.good(W + "/sources/" + his.sourceKey + "/sharing", { sharing: "shared" }, { method: "PUT" });
  await h.good("/api/auth/dms", { action: "remove", name: "Bob" }); assert.equal((await bob.ask(W + "/sources")).status, 401);
  assert.deepEqual(seen((await h.good(W + "/sources")).sources).map(s => [s.mine, s.keeper]), [[false, "Bob"]]);
  await h.start(); const again = await another(h, "Bob"); assert.deepEqual((await again.sources()).map(s => [s.sourceKey, s.mine]), [[his.sourceKey, true]]);
});

test("another DM's copy of a shared pack holds copies of its things, and a thing a shared pack needs is not taken back without a question", TIME, async t => {
  const h = await host(t, { protect: true, env: ON }), bob = await another(h, "Bob"), item = await h.good(L + "/item", wick), ref = id => "hb-homebrew-builder:item:" + id;
  const set = await h.good(L + "/item", { name: "Lamp set", data: { pack: true, contents: [{ id: ref(item.id), quantity: 2 }] } });
  const share = (things, shared, more) => h.ask(L + "/sharing", { things: things.map(x => ({ kind: x.kind, id: x.id })), shared, ...more });
  assert.equal((await share([set], true, { withNeeded: true })).status, 200);
  // the copy is whole and Bob's own: it holds a copy of the wick, private, without the owner's notes
  const copy = await bob.good(L + "/item/" + set.id + "/copy", {}), held = copy.data.contents[0].id;
  assert.equal(copy.name, "Lamp set copy"); assert.notEqual(held, ref(item.id), "it holds a wick of Bob's own");
  const mine = (await bob.good(L + "/item?data=1")).things.filter(x => !x.keeper); assert.deepEqual(mine.map(x => x.name).sort(), ["Lamp set copy", "Wick copy"]);
  const part = mine.find(x => x.name === "Wick copy"); assert.equal(held, ref(part.id)); assert.deepEqual([part.shared, part.own, part.origin.author], [undefined, undefined, "DM"]);
  assert.equal((await h.ask(L + "/item/" + part.id)).status, 404, "private to Bob");
  // the owner's own copy of the pack goes on holding the owner's wick
  assert.equal((await h.good(L + "/item/" + set.id + "/copy", {})).data.contents[0].id, ref(item.id));
  // taking back the wick alone is asked about, and nothing changes until it is said again
  const no = await share([item], false); assert.equal(no.code, "STILL_NEEDED"); assert.match(no.body.error.message, /Lamp set/); assert.equal((await bob.good(L + "/item/" + item.id)).shared, true);
  // the owner changes the wick and takes everything back: Bob's copy is as it was and still goes into a file
  const now = await h.good(L + "/item/" + item.id); await h.good(L + "/item/" + item.id, { rev: now.rev, data: { ...now.data, text: "Changed by its owner." } }, { method: "PUT" });
  assert.equal((await share([item], false, { anyway: true })).status, 200); assert.equal((await bob.ask(L + "/item/" + item.id)).status, 404);
  const file = await bob.good("/api/homebrew-builder/file", { things: [{ kind: "item", id: copy.id }], title: "Bob's lamps" }); assert.ok(!JSON.stringify(file).includes("Changed by its owner."), "Bob's wick did not change with the owner's");
  // a pack whose thing the owner keeps private is not copied: nothing private goes along
  assert.equal((await bob.ask(L + "/item/" + set.id + "/copy", {})).code, "MISSING_PART"); assert.deepEqual((await bob.good(L)).things.filter(x => !x.keeper).map(x => x.name).sort(), ["Lamp set copy", "Wick copy"]);
});

test("the builders' library: private, shared with what it needs, copied, added and never changed by another DM", TIME, async t => {
  const h = await host(t, { protect: true, env: ON }), bob = await another(h, "Bob"), item = await h.good(L + "/item", wick), at = L + "/item/" + item.id;
  const set = await h.good(L + "/item", { name: "Lamp set", data: { pack: true, contents: [{ id: "hb-homebrew-builder:item:" + item.id, quantity: 2 }] } });
  const own = await bob.good(L + "/item", { name: "Bob's rope", data: { text: "Long." } });
  assert.deepEqual((await bob.good(L)).things.map(x => x.name), ["Bob's rope"]); assert.deepEqual((await h.good(L)).things.map(x => x.name).sort(), ["Lamp set", "Wick"]);
  for (const [p, body, method] of [[at], [at, { rev: 1, name: "Mine" }, "PUT"], [at + "?rev=1", undefined, "DELETE"], [at + "/copy", {}], [at + "/add", { operationId: "bob-adds-1", game: "main" }], [L + "/sharing", { things: [{ kind: "item", id: item.id }], shared: true }], ["/api/homebrew-builder/file", { things: [{ kind: "item", id: item.id }], title: "x" }]])
    assert.equal((await bob.ask(p, body, { method })).status, 404, (method || "") + " " + p);
  // sharing a pack asks about what is in it
  const share = (things, shared, more) => h.ask(L + "/sharing", { things: things.map(x => ({ kind: x.kind, id: x.id })), shared, ...more }), no = await share([set], true);
  assert.equal(no.code, "NEEDS_SHARED"); assert.match(no.body.error.message, /Wick/); assert.deepEqual((await bob.good(L)).things.map(x => x.name), ["Bob's rope"], "nothing was shared");
  assert.deepEqual((await share([set], true, { withNeeded: true })).body.things.map(x => x.name).sort(), ["Lamp set", "Wick"]);
  const his = await bob.good(at); assert.deepEqual([his.keeper, his.shared, his.own, his.origin.author], ["DM", true, undefined, "DM"], "whose it is, without the owner's notes"); assert.equal((await h.good(at)).keeper, undefined); assert.equal((await h.good(at)).own.notes, wick.own.notes);
  for (const [p, body, method] of [[at, { rev: his.rev, name: "Mine" }, "PUT"], [at + "?rev=" + his.rev, undefined, "DELETE"], [L + "/sharing", { things: [{ kind: "item", id: item.id }], shared: false }]]) assert.equal((await bob.ask(p, body, { method })).code, "NOT_YOURS");
  // Bob's copy is Bob's, private, and says whose it was
  const copy = await bob.good(at + "/copy", {}); assert.deepEqual([copy.keeper, copy.shared, copy.origin.author], [undefined, undefined, "DM"]); assert.equal((await h.ask(L + "/item/" + copy.id)).status, 404); await bob.good(L + "/item/" + copy.id, { rev: copy.rev, name: "Better wick" }, { method: "PUT" });
  await bob.good(L + "/item/" + set.id + "/add", { operationId: "bob-adds-2", game: "main" }); assert.deepEqual((await h.list("item")).map(o => o.name).filter(n => ["Wick", "Lamp set"].includes(n)).sort(), ["Lamp set", "Wick"]);
  // a save keeps the mark; taken back, the game and Bob's copy stay
  await h.good(at, { rev: his.rev, name: "Long wick" }, { method: "PUT" }); assert.equal((await bob.good(at)).name, "Long wick");
  assert.equal((await share([set, item], false)).status, 200); assert.equal((await bob.ask(at)).status, 404); assert.deepEqual((await bob.good(L)).things.map(x => x.name), ["Better wick", "Bob's rope"]); assert.ok((await h.list("item")).some(o => o.name === "Lamp set"));
  assert.equal((await h.ask(L + "/item/" + own.id)).status, 404);
  // a monster names its maker in itself, so a game's copy does too; the owner's own stays as it was written
  const beast = await h.good(L + "/monster", { name: "Lamp crab", data: { size: "Medium", type: "beast", ac: 12, hp: 9, abilities: { str: 10, dex: 10, con: 10, int: 2, wis: 10, cha: 5 }, cr: "1/4" } }); await share([beast], true);
  assert.equal((await h.good(L + "/monster/" + beast.id)).data.source, undefined); assert.equal((await bob.good(L + "/monster/" + beast.id)).data.source.name, "DM"); assert.equal((await bob.good(L + "/monster/" + beast.id + "/copy", {})).data.source.attribution, "Made by DM.");
  await bob.good(L + "/monster/" + beast.id + "/add", { operationId: "bob-adds-4", game: "main" }); const inGame = h.dm.messages.filter(m => m.catalog).at(-1).catalog.homebrew.find(m => m.name === "Lamp crab"); assert.match((await h.good(W + "/creatures/" + inGame.brew)).note, /Made by DM/);
  // added to a game that is not open: it goes in as it was, though the one who opens the game may not see it in the library
  const { game } = await h.good("/api/games/main/duplicate", { name: "Later" }), kit = await bob.good(L + "/item", { name: "Rope kit", data: { pack: true, contents: [{ id: "hb-homebrew-builder:item:" + own.id, quantity: 1 }] } });
  assert.equal((await bob.good(L + "/item/" + kit.id + "/add", { operationId: "bob-adds-3", game: game.id })).status, "waiting");
  await h.good("/api/games/" + game.id + "/resume", {}); await h.join(); await until("it went in", async () => (await h.list("item")).filter(o => ["Rope kit", "Bob's rope"].includes(o.name)).length === 2);
});

test("both marks go to the database and back to files, and a backup brings back only what its DM may see", TIME, async t => {
  const h = await host(t, { protect: true, env: ON }), bob = await another(h, "Bob"), one = await h.install(lamps()), item = await h.good(L + "/item", wick), secret = await bob.good(L + "/item", { name: "Bob's rope", data: { text: "Long." } });
  await h.good(W + "/sources/" + one.sourceKey + "/sharing", { sharing: "shared" }, { method: "PUT" }); await h.good(L + "/sharing", { things: [{ kind: "item", id: item.id }], shared: true });
  const marks = file => raw(file, db => [db.prepare("SELECT source_key, sharing FROM content_sources WHERE source_type = 'homebrew' ORDER BY 1").all(), db.prepare("SELECT entry_id, owner, shared FROM library_entries ORDER BY 1").all()].map(rows => rows.map(r => ({ ...r })))), Generations = require("../../storage/sqlite/generations.js");
  const at = dir => Generations.databaseFile(dir, Generations.inspect(dir).generation);
  // Bob's private collection in the game, and a backup that names it
  const his = JSON.parse(JSON.stringify(lamps("5.0.0")).replaceAll("lamp-keepers", "bobs-lamps")); const own = await bob.install(his); assert.equal((await bob.use([own.releaseId])).status, 200); const { id } = await h.good(B, {}); assert.equal((await bob.use([])).status, 200);
  const back = await h.good(B + "/" + id + "/restore", {}); assert.match(back.warnings.join(), /bobs-lamps 5\.0\.0 .*its keeper does not share it/); assert.deepEqual(await h.using("main"), []); assert.deepEqual((await bob.good(B + "/" + id + "/restore", {})).warnings, []); assert.equal((await h.using("main")).length, 1);
  await h.stop(); const had = marks(at(h.data)); assert.deepEqual([had[0].map(r => r.sharing).sort(), had[1].find(r => r.entry_id === item.id).shared, had[1].find(r => r.entry_id === secret.id).shared], [["private", "shared"], 1, 0]);
  const { target } = imported(h); assert.deepEqual(marks(at(target)), had); const out = path.join(h.root, "as-files"); tool("--target", target, "--export", out); assert.deepEqual(marks(at(out)), had);
});

test("a database from before: what a file said about sharing opens nothing, and what is in the library is the server's DM's", async t => {
  const { dir, file } = await installed(t, { steps: 10 });
  raw(file, db => db.exec("INSERT INTO rulesets VALUES ('dnd-5e-2014', '5e', 'srd-5-1'); INSERT INTO creators VALUES ('c1', 'dm', 'Ann', NULL, 'then'); INSERT INTO content_sources VALUES ('s1', 'c1', 'dnd-5e-2014', 'lamps', 'hb-lamps', 'homebrew', NULL, 'Lamps', NULL, 'shared', 'then'), ('s2', 'c1', 'dnd-5e-2014', 'srd-5-1', 'srd-5-1', 'built-in', NULL, 'SRD', NULL, 'shared', 'then');"
    + "INSERT INTO library_entries (kind, entry_id, name, data, rev, created_at, updated_at) VALUES ('item', 'wick', 'Wick', '{}', 1, 'then', 'then')"));
  const s = await opened(t, dir, { migrate: true }); await s.close();
  assert.deepEqual(raw(file, db => db.prepare("SELECT source_key AS k, sharing FROM content_sources ORDER BY 1").all().map(r => [r.k, r.sharing])), [["s1", "private"], ["s2", "shared"]]);
  assert.deepEqual(raw(file, db => ({ ...db.prepare("SELECT owner, shared FROM library_entries").get() })), { owner: null, shared: 0 });
});
