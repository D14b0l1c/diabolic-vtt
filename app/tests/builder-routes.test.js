"use strict";
// The library of the builders over HTTP (docs/builder-library.md): a monster is made with no game running from a campaign, changed, copied
// and added as a copy to a campaign, to the open game and to a closed one. Only the DM may.
const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { apiFixture, until } = require("./api-test-kit.js");
const J = { "content-type": "application/json" };
const goblin = (() => { const { id, name, ...data } = require("../catalogs/srd-5.1/monsters.json").find(m => m.name === "Goblin"); return data; })();
const caller = f => async (method, p, body, keys = [], more = {}) => {
  const r = await fetch(f.base + p, { method, headers: { ...J, ...(keys.length ? { "x-game-key": keys.join(",") } : {}), ...more }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text(); let out = text; try { out = JSON.parse(text); } catch {} return [r.status, out];
};
const code = ([status, out]) => [status, out.error && out.error.code];
const add = (ask, id, body, keys, n = Math.random().toString(36).slice(2)) => ask("POST", "/api/builder/monster/" + id + "/add", { operationId: "operation-" + n, ...body }, keys);

test("a monster is made, changed on one of two screens, renamed, copied and deleted with no campaign and no joined screen", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), ask = caller(f);
  const [made, a] = await ask("POST", "/api/builder/monster", { name: "Snow Goblin", data: goblin, own: { notes: "Hates soup." } });
  assert.equal(made, 201, JSON.stringify(a)); assert.equal(a.rev, 1); assert.equal(a.data.ac, 15); assert.match(a.id, /^snow-goblin-/);
  assert.deepEqual((await ask("GET", "/api/builder/monster"))[1].things.map(x => x.name), ["Snow Goblin"]); assert.equal((await ask("GET", "/api/builder?kinds=monster"))[1].things[0].data, undefined);
  const at = "/api/builder/monster/" + a.id, [ok, b] = await ask("PUT", at, { rev: 1, name: "Ice Goblin", data: { ...goblin, ac: 17 } }); assert.equal(ok, 200); assert.equal(b.rev, 2);
  assert.deepEqual(code(await ask("PUT", at, { rev: 1, name: "Late" })), [409, "CHANGED_MEANWHILE"]);
  const [, c] = await ask("GET", at); assert.equal(c.name, "Ice Goblin"); assert.equal(c.data.ac, 17); assert.equal(c.own.notes, "Hates soup.");
  assert.equal((await ask("POST", at + "/copy", {}))[1].name, "Ice Goblin copy");
  const bad = await ask("PUT", at, { rev: 2, data: { ...goblin, ac: "very" } }); assert.deepEqual(code(bad), [400, "NOT_USABLE"]); assert.ok(bad[1].error.findings.some(x => x.path === "/data/ac"));
  assert.deepEqual(code(await ask("DELETE", at + "?rev=1")), [409, "CHANGED_MEANWHILE"]); assert.equal((await ask("DELETE", at + "?rev=2"))[0], 200); assert.deepEqual(code(await ask("GET", at)), [404, "NOT_FOUND"]);
  assert.deepEqual(code(await ask("POST", "/api/builder/boat", { name: "x", data: {} })), [404, "UNKNOWN_KIND"]); assert.deepEqual(code(await ask("PATCH", "/api/builder/monster", {})), [405, "METHOD_NOT_ALLOWED"]);
  const player = await f.screen("player", "Player One"); assert.deepEqual(code(await ask("GET", "/api/builder/monster", undefined, [], { "x-connection": player.id })), [403, "DM_REQUIRED"]);
});

test("a copy goes into a campaign of the DM's own once, and into its Create session; what came with the server is not changed", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), ask = caller(f), [, m] = await ask("POST", "/api/builder/monster", { name: "Snow Goblin", data: goblin, own: { notes: "Hates soup." } });
  const [, camp] = await ask("POST", "/api/library/campaigns", { title: "Mine" }), ref = camp.ref, dir = path.join(f.data, "campaigns", "custom", camp.id);
  assert.deepEqual(code(await add(ask, m.id, { campaign: "mounted/diabolic-vtt" })), [409, "READ_ONLY_CAMPAIGN"]); assert.deepEqual(code(await add(ask, m.id, { campaign: "custom/none" })), [404, "NO_CAMPAIGN"]);
  for (const target of [{}, { campaign: ref, game: "main" }, { campaign: 1 }]) assert.deepEqual(code(await add(ask, m.id, target)), [400, "TARGET_NEEDED"]);
  const [, session] = await ask("POST", "/api/games", { campaign: ref, mode: "authoring" }), keys = [session.dmKey];
  const [status, out] = await add(ask, m.id, { campaign: ref }, keys, "once-1"); assert.equal(status, 200, JSON.stringify(out)); assert.equal(out.status, "added");
  assert.equal((await add(ask, m.id, { campaign: ref }, keys, "once-1"))[1].repeated, true);
  const note = path.join("Monsters", "Snow Goblin.md");
  for (const d of [dir, path.join(f.data, "games", session.game.id, "campaign")]) assert.match(fs.readFileSync(path.join(d, note), "utf8"), /Hates soup\./);
  assert.deepEqual(code(await add(ask, m.id, { campaign: ref }, keys)), [409, "NAME_TAKEN"]);
  await ask("PUT", "/api/builder/monster/" + m.id, { rev: 1, data: { ...goblin, ac: 18 } });
  assert.match(fs.readFileSync(path.join(dir, note), "utf8"), /ac: 15/, "the campaign's copy is its own"); assert.equal((await add(ask, m.id, { campaign: ref, replace: true }, keys))[0], 200);
  assert.match(fs.readFileSync(path.join(dir, note), "utf8"), /ac: 18/);
  assert.equal((await ask("POST", "/api/games/" + session.game.id + "/save-to-library", {}, keys))[0], 200); assert.match(fs.readFileSync(path.join(dir, note), "utf8"), /ac: 18/, "saving the session keeps it");
  assert.deepEqual(code(await add(ask, m.id, { campaign: ref })), [403, "DM_KEY_REQUIRED"]);
});

test("the open game gets a copy at once and can fight it; a closed game gets its copy when it is opened", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" }, setup: dir => { fs.mkdirSync(path.join(dir, "Monsters")); fs.writeFileSync(path.join(dir, "Monsters", "Bog Cat.md"), "---\ntype: monster\n---\nIt waits.\n"); } }), ask = caller(f), [, m] = await ask("POST", "/api/builder/monster", { name: "Snow Goblin", data: goblin });
  const [, one] = await ask("POST", "/api/games", { campaign: "mounted/diabolic-vtt", name: "One" }), k = [one.dmKey];
  assert.deepEqual(code(await add(ask, m.id, { game: one.game.id })), [403, "DM_KEY_REQUIRED"]); assert.deepEqual(code(await add(ask, m.id, { game: "g-aaaaaaaaaa" }, k)), [404, "NO_GAME"]);
  assert.equal((await add(ask, m.id, { game: one.game.id }, k))[1].status, "added"); assert.deepEqual(code(await add(ask, m.id, { game: one.game.id }, k)), [409, "NAME_TAKEN"]);
  const dm = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(one.dmKey)), listed = dm.hello.catalog ? dm.hello.catalog.homebrew : (await (await f.get("/api/catalog?role=dm", { "x-connection": dm.id })).json()).homebrew;
  const mine = listed.find(x => x.name === "Snow Goblin"); assert.ok(mine);
  const page = await f.get("/api/v1/workshop/creatures/" + mine.brew, { "x-connection": dm.id }); assert.equal(page.status, 200); assert.equal((await page.json()).name, "Snow Goblin");
  const theirs = "Bog Cat", [, n] = await ask("POST", "/api/builder/monster", { name: theirs, data: goblin }), twin = (await add(ask, n.id, { game: one.game.id }, k))[1];
  assert.deepEqual([twin.status, twin.sameName], ["added", true], "a monster of the campaign with that name is said, and stays");
  const map = (dm.hello.catalog || {}).maps[0].url, built = await f.post("/api/action", { type: "encounter", brew: mine.brew, count: 2, map }, { ...J, "x-connection": dm.id }); assert.equal(built.status, 204, await built.text());
  const [, two] = await ask("POST", "/api/games", { campaign: "mounted/diabolic-vtt", name: "Two" }, k), both = [one.dmKey, two.dmKey];
  await ask("PUT", "/api/builder/monster/" + m.id, { rev: 1, name: "Late Goblin" });
  assert.equal((await add(ask, m.id, { game: one.game.id }, both))[1].status, "waiting"); await ask("DELETE", "/api/builder/monster/" + m.id + "?rev=2");
  assert.equal((await ask("POST", "/api/games/" + one.game.id + "/resume", {}, both))[0], 200);
  const saved = () => JSON.parse(fs.readFileSync(path.join(f.data, "games", one.game.id, "state.json"), "utf8"));
  await until("the waiting monster arrives", () => (saved().builderCreatures || []).length === 3); assert.deepEqual(saved().builderCreatures.map(c => c.name), ["Snow Goblin", theirs, "Late Goblin"]);
  assert.equal(saved().tokens.filter(x => x.brew === mine.brew).length, 2);
});

test("a pack added to a closed game arrives with what it holds, though that was deleted from the library meanwhile", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), ask = caller(f), [, wick] = await ask("POST", "/api/builder/item", { name: "Wick", data: { text: "Burns." } });
  const [, kit] = await ask("POST", "/api/builder/item", { name: "Lamp kit", data: { pack: true, text: "A kit.", contents: [{ id: "hb-homebrew-builder:item:" + wick.id, quantity: 2 }] } });
  const [, one] = await ask("POST", "/api/games", { campaign: "mounted/diabolic-vtt", name: "One" }), [, two] = await ask("POST", "/api/games", { campaign: "mounted/diabolic-vtt", name: "Two" }, [one.dmKey]), both = [one.dmKey, two.dmKey];
  assert.equal((await ask("POST", "/api/builder/item/" + kit.id + "/add", { operationId: "operation-kit-1", game: one.game.id }, both))[1].status, "waiting");
  assert.equal((await ask("DELETE", "/api/builder/item/" + wick.id + "?rev=1"))[0], 200);
  assert.equal((await ask("POST", "/api/games/" + one.game.id + "/resume", {}, both))[0], 200);
  const saved = () => JSON.parse(fs.readFileSync(path.join(f.data, "games", one.game.id, "state.json"), "utf8"));
  await until("the waiting pack arrives", () => (saved().builderEntries || []).length === 2); assert.deepEqual(saved().builderEntries.map(e => e.name), ["Lamp kit", "Wick"]);
});

test("sharing a pack that misses one of its things is refused in words", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), ask = caller(f), [, wick] = await ask("POST", "/api/builder/item", { name: "Wick", data: { text: "Burns." } });
  const [, kit] = await ask("POST", "/api/builder/item", { name: "Lamp kit", data: { pack: true, text: "A kit.", contents: [{ id: "hb-homebrew-builder:item:" + wick.id, quantity: 2 }] } });
  assert.equal((await ask("DELETE", "/api/builder/item/" + wick.id + "?rev=1"))[0], 200);
  assert.deepEqual(code(await ask("POST", "/api/builder/sharing", { things: [{ kind: "item", id: kit.id }], shared: true })), [409, "MISSING_PART"]);
  assert.equal((await ask("GET", "/api/builder/item/" + kit.id))[1].shared, undefined);
});

test("the Monster Builder page is served with every file it names, and its import never offers to replace", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), page = await (await f.get("/monsters.html")).text(), files = [...page.matchAll(/(?:src|href)="([\w./-]+\.(?:js|css))"/g)].map(m => m[1]);
  assert.ok(files.length > 10); for (const file of files) assert.equal((await f.get("/" + file.replace(/^\//, ""))).status, 200, file);
  assert.ok(!/ style=| on\w+="/.test(page)); assert.match(await (await f.get("/")).text(), /href="monsters\.html"/);
  const B = require("../client/monster-builder.js"), S = require("../engine/monster-statblock.js"), result = S.readFile(JSON.stringify({ name: "Goblin", ...goblin }));
  const here = [{ name: "goblin" }], mine = B.importHtml({ text: "", result, library: true }, here), camp = B.importHtml({ text: "", result }, here);
  assert.ok(!mine.includes('name="replace"') && mine.includes("You have one of this name")); assert.ok(camp.includes('name="replace"') && camp.includes("Already in the campaign"));
});

test("what was made is there after a restart; without the switch there is no library", async t => {
  const f = await apiFixture(t, { env: { BUILDERS: "1" } }), ask = caller(f); assert.equal((await ask("GET", "/api/games/running"))[1].builders, true);
  const [, m] = await ask("POST", "/api/builder/monster", { name: "Snow Goblin", data: goblin, own: { notes: "Hates soup." } });
  await f.s.stop(); await f.s.start(); assert.deepEqual((({ findings, ...x }) => x)(m), (await ask("GET", "/api/builder/monster/" + m.id))[1]);
  const off = await apiFixture(t), no = caller(off); assert.deepEqual(code(await no("GET", "/api/builder/monster")), [404, "BUILDERS_OFF"]); assert.equal((await no("GET", "/api/games/running"))[1].builders, undefined);
});
