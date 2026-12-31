// Run from repository root: node --test app/tests/library-manage.test.js
// Managing the library (docs/dm-dashboard.md): a saved game is renamed, duplicated (an independent copy) and deleted; a campaign
// of the DM's own is renamed, duplicated and deleted, one that came with the server only duplicated. Only the DM may; the open
// game is deleted only when the DM closes it with it, and the server's first game and a campaign that saved games use are never deleted; an id or a reference never names a
// folder outside the library; two requests at once and a failure halfway leave nothing half done.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { apiFixture, until } = require("./api-test-kit.js");
const { game: authGame } = require("./auth-kit.js");
const GameLibrary = require("../engine/game-library.js");
const Dashboard = require("../client/dashboard.js");

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l7sRKQAAAABJRU5ErkJggg==", "base64");
const J = { "content-type": "application/json" };
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
// every file under a folder with what it holds
const tree = dir => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => { const f = path.join(e.parentPath, e.name); return [path.relative(dir, f).replaceAll("\\", "/"), fs.readFileSync(f).toString("base64")]; }));
// a request: [status, answer]; keys: the DM keys the browser holds
function caller(f) {
  return async (p, body, keys = [], headers = {}) => {
    const h = { ...J, ...(keys.length ? { "x-game-key": keys.join(",") } : {}), ...headers };
    const r = body === undefined ? await f.get(p, h) : await f.post(p, body, h);
    const text = await r.text(); let out = text; try { out = JSON.parse(text); } catch {}
    return [r.status, out];
  };
}
const code = ([status, out]) => [status, out.error && out.error.code];
async function start(ask, campaign, name, keys = []) {
  const [status, out] = await ask("/api/games", { campaign, name }, keys);
  assert.equal(status, 201, JSON.stringify(out));
  return { id: out.game.id, key: out.dmKey, game: out.game };
}
// a published custom campaign of one map
function custom(f, id, title, extra = {}) {
  const dir = path.join(f.data, "campaigns", "custom", id);
  fs.mkdirSync(path.join(dir, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(dir, "Lairs", "images", "00 Start map.png"), png);
  fs.writeFileSync(path.join(dir, "00 Campaign Home.md"), "# " + title + "\n\n\n");
  fs.writeFileSync(path.join(dir, "campaign.json"), JSON.stringify({ version: 1, ruleset: "5e-2014", id, title, schemaVersion: 1, templateVersion: 3, status: "published", features: { splitParty: true }, ...extra }));
  return dir;
}

test("a saved game is renamed, duplicated with its heroes, and deleted; the copy shares nothing with the first", async t => {
  const f = await apiFixture(t), ask = caller(f), games = path.join(f.data, "games");
  const one = await start(ask, "mounted/diabolic-vtt", "Friday group");
  const dm = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(one.key));
  const act = async a => assert.equal((await f.post("/api/action", a, { ...J, "x-connection": dm.id })).status, 204, a.type);
  await act({ type: "sheet", sheet: { id: "hero-aa1", name: "Test Hero A", owner: "Player One", cls: "Fighter", level: 2, hp: 12, hpMax: 12, ac: 15 } });
  fs.writeFileSync(path.join(games, one.id, "uploads", "face.png"), png);
  fs.writeFileSync(path.join(games, one.id, "map-names.json"), "{}");
  fs.writeFileSync(path.join(games, one.id, "backups", "game-x.json"), "{}");

  // renamed while it is open: the list, the record and the next hello say the new name
  const [renamed, out] = await ask("/api/games/" + one.id + "/rename", { name: "  Saturday <b>group  " }, [one.key]);
  assert.equal(renamed, 200); assert.equal(out.game.name, "Saturday bgroup"); assert.equal(out.game.id, one.id);
  assert.equal((await f.screen("dm", "Again", "&gamekey=" + encodeURIComponent(one.key))).hello.game.name, "Saturday bgroup");
  for (const name of ["", "   ", undefined, 7, null, ["x"]]) assert.deepEqual(code(await ask("/api/games/" + one.id + "/rename", { name }, [one.key])), [400, "BAD_NAME"], String(name));
  assert.equal(read(path.join(games, one.id, "game.json")).name, "Saturday bgroup");

  // what it holds, then a copy: the open game as it is now, the chat line of a moment ago included
  const [, holds] = await ask("/api/games/" + one.id, undefined, [one.key]);
  assert.equal(holds.open, true);
  await act({ type: "chat", text: "said just now" });
  const [made, copy] = await ask("/api/games/" + one.id + "/duplicate", {}, [one.key]);
  assert.equal(made, 201, JSON.stringify(copy));
  assert.match(copy.game.id, /^g-[a-z0-9]{10}$/); assert.notEqual(copy.game.id, one.id);
  assert.equal(copy.game.name, "Copy of Saturday bgroup"); assert.notEqual(copy.game.joinCode, one.game.joinCode); assert.notEqual(copy.dmKey, one.key);
  const a = path.join(games, one.id), b = path.join(games, copy.game.id), ta = tree(a), tb = tree(b);
  assert.deepEqual(read(path.join(b, "state.json")).sheets.map(h => h.name), ["Test Hero A"]);
  assert.ok(read(path.join(b, "state.json")).chat.some(e => e.text === "said just now"));
  for (const k of Object.keys(ta).filter(k => k !== "game.json" && !k.startsWith("backups/"))) assert.equal(tb[k], ta[k], "copied: " + k);
  assert.ok(!Object.keys(tb).some(k => k.startsWith("backups/")), "backups stay with the first game");
  for (const k of Object.keys(tb)) assert.equal(fs.statSync(path.join(b, k)).nlink, 1, "no shared file: " + k);
  assert.equal((await ask("/api/games/running"))[1].id, one.id, "the open game stays open");
  assert.equal((await ask("/api/games/" + one.id + "/duplicate", {}, [one.key]))[1].game.name, "Copy of Saturday bgroup 2");
  assert.equal((await ask("/api/games/" + one.id + "/duplicate", { name: "Spare" }, [one.key]))[1].game.name, "Spare");

  // playing the copy changes nothing of the first, and the other way round
  assert.equal((await ask("/api/games/" + copy.game.id + "/resume", {}, [one.key, copy.dmKey]))[0], 200);
  const before = fs.readFileSync(path.join(a, "state.json"), "utf8"), dm2 = await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(copy.dmKey));
  assert.deepEqual(dm2.hello.state.sheets.map(h => [h.name, h.hp]), [["Test Hero A", 12]]);
  assert.equal((await f.post("/api/action", { type: "sheetDelete", id: "hero-aa1" }, { ...J, "x-connection": dm2.id })).status, 204);
  await until("the copy is saved without the hero", () => read(path.join(b, "state.json")).sheets.length === 0);
  assert.equal(fs.readFileSync(path.join(a, "state.json"), "utf8"), before);

  // deleted: the first game goes, with what it holds told first; the copy and the campaign stay
  const [, gone] = await ask("/api/games/" + one.id, undefined, [one.key]);
  assert.deepEqual([gone.open, gone.heroes, gone.pictures, gone.maps, gone.backups], [false, ["Test Hero A"], 1, 0, 1]);
  assert.deepEqual(await ask("/api/games/" + one.id + "/delete", {}, [one.key]), [200, { deleted: { id: one.id, name: "Saturday bgroup" } }]);
  assert.ok(!fs.existsSync(a)); assert.deepEqual(fs.readdirSync(games).filter(n => n.startsWith(".")), [], "nothing is left over");
  assert.ok(fs.existsSync(path.join(b, "state.json"))); assert.ok(fs.existsSync(path.join(f.content, "Lairs", "images", "00 Start map.png")));
  assert.deepEqual(code(await ask("/api/games/" + one.id + "/delete", {}, [one.key])), [404, "NO_GAME"]);
  assert.equal((await ask("/api/join?code=" + one.game.joinCode))[0], 404, "its join code opens nothing");
});

test("the open game is deleted only when it is closed with it, the server's first game never; the first game is renamed and duplicated", async t => {
  const f = await apiFixture(t), ask = caller(f);
  await f.action({ type: "sheet", sheet: { id: "hero-root1", name: "Root Hero", owner: "Player One", cls: "Fighter", level: 2, hp: 12, hpMax: 12, ac: 15 } });
  assert.deepEqual(code(await ask("/api/games/main/delete", {})), [409, "ROOT_GAME"]);
  assert.equal((await ask("/api/games/main/rename", { name: "First table" }))[1].game.name, "First table");
  const [status, copy] = await ask("/api/games/main/duplicate", {});
  assert.equal(status, 201, JSON.stringify(copy)); assert.equal(copy.game.name, "Copy of First table");
  assert.equal(copy.game.campaign.ref, "mounted/diabolic-vtt"); assert.match(copy.game.campaign.fingerprint, /^[0-9a-f]{32}$/, "its campaign is pinned");
  const dir = path.join(f.data, "games", copy.game.id);
  assert.deepEqual(read(path.join(dir, "state.json")).sheets.map(h => h.name), ["Root Hero"]);
  assert.ok(!fs.existsSync(path.join(dir, "games")) && !fs.existsSync(path.join(dir, "campaigns")), "only the game is copied");
  assert.equal((await ask("/api/games/" + copy.game.id + "/resume", {}, [copy.dmKey]))[0], 200);
  assert.deepEqual(code(await ask("/api/games/" + copy.game.id + "/delete", {}, [copy.dmKey])), [409, "GAME_OPEN"]);
  assert.deepEqual(code(await ask("/api/games/main/delete", {}, [copy.dmKey])), [409, "ROOT_GAME"]);
  assert.ok(fs.existsSync(f.stateFile));
  // while a game with a key runs, the first game (which has none) answers only to that game's DM
  for (const what of ["rename", "duplicate", "delete"]) assert.deepEqual(code(await ask("/api/games/main/" + what, { name: "Mine now" })), [403, "DM_KEY_REQUIRED"], what);
  assert.deepEqual(code(await ask("/api/games/main")), [403, "DM_KEY_REQUIRED"]);
});

test("the only saved game, open, is closed and deleted; not while a player is in it, and not by a player", async t => {
  const f = await apiFixture(t), ask = caller(f), at = p => "/api/games/" + one.id + p;
  const one = await start(ask, "mounted/diabolic-vtt", "Only game"), dir = path.join(f.data, "games", one.id);
  await f.screen("dm", "Table DM", "&gamekey=" + encodeURIComponent(one.key));
  const player = await f.screen("player", "Player One", "&code=" + one.game.joinCode);
  assert.equal((await ask(at(""), undefined, [one.key]))[1].open, true);
  assert.deepEqual(code(await ask(at("/delete"), { close: true }, [one.key])), [409, "GAME_IN_USE"]);
  assert.deepEqual(code(await ask(at("/delete"), { close: true }, [one.key], { "x-connection": player.id })), [403, "DM_REQUIRED"]);
  assert.deepEqual(code(await ask(at("/delete"), { close: true })), [403, "DM_KEY_REQUIRED"]);
  assert.equal((await ask("/api/games/running"))[1].id, one.id, "a refusal closes nothing"); assert.ok(fs.existsSync(dir));
  player.res.destroy();
  await until("the player leaves", async () => (await (await f.get("/api/health")).json()).clients === 1);
  assert.deepEqual(code(await ask(at("/delete"), { close: "yes" }, [one.key])), [409, "GAME_OPEN"], "only a plain yes closes it");
  const [status, out] = await ask(at("/delete"), { close: true }, [one.key]);
  assert.equal(status, 200, JSON.stringify(out)); assert.deepEqual(out.deleted, { id: one.id, name: "Only game" });
  assert.equal((await ask("/api/games/running"))[1].id, "main"); assert.ok(!fs.existsSync(dir));
  assert.ok(!(await ask("/api/games"))[1].games.some(g => g.id === one.id));
  await start(ask, "mounted/diabolic-vtt", "Next game"); // the table goes on
});

test("a campaign of the DM's own is renamed, duplicated and deleted; one that came with the server is only duplicated", async t => {
  const f = await apiFixture(t), ask = caller(f), lib = "/api/library/campaigns", dir = custom(f, "crypt", "Crypt");
  const [status, out] = await ask(lib + "/rename", { ref: "custom/crypt", title: "The Old Crypt" });
  assert.equal(status, 200, JSON.stringify(out)); assert.equal(out.campaign.ref, "custom/crypt", "its id stays"); assert.equal(out.campaign.title, "The Old Crypt"); assert.equal(out.campaign.templateVersion, 3);
  assert.match(fs.readFileSync(path.join(dir, "00 Campaign Home.md"), "utf8"), /^# The Old Crypt\n/);
  for (const title of ["", " ", undefined, 5]) assert.deepEqual(code(await ask(lib + "/rename", { ref: "custom/crypt", title })), [400, "BAD_NAME"]);

  const [made, copy] = await ask(lib + "/duplicate", { ref: "custom/crypt" });
  assert.equal(made, 201, JSON.stringify(copy));
  assert.deepEqual([copy.campaign.ref, copy.campaign.title, copy.campaign.status, copy.campaign.templateVersion], ["custom/copy-of-the-old-crypt", "Copy of The Old Crypt", "published", 1]);
  assert.equal(copy.campaign.features.splitParty, true);
  const copyDir = path.join(f.data, "campaigns", "custom", "copy-of-the-old-crypt");
  assert.ok(fs.readFileSync(path.join(copyDir, "Lairs", "images", "00 Start map.png")).equals(png));
  fs.writeFileSync(path.join(copyDir, "Lairs", "images", "00 Start map.png"), "changed");
  assert.ok(fs.readFileSync(path.join(dir, "Lairs", "images", "00 Start map.png")).equals(png), "no shared file");

  // the campaign that came with the server (no campaign.json: every feature is on, and stays on in the copy)
  for (const what of ["rename", "delete"]) {
    const r = await ask(lib + "/" + what, { ref: "mounted/diabolic-vtt", title: "Mine" });
    assert.deepEqual(code(r), [409, "READ_ONLY_CAMPAIGN"]); assert.match(r[1].error.message, /Duplicate it/);
  }
  const [, own] = await ask(lib + "/duplicate", { ref: "mounted/diabolic-vtt", title: "My own table" });
  assert.equal(own.campaign.ref, "custom/my-own-table"); assert.ok(Object.values(own.campaign.features).every(Boolean));
  assert.ok(!fs.existsSync(path.join(f.content, "campaign.json")), "the server's own is not touched");
  const session = await ask("/api/games", { campaign: own.campaign.ref, mode: "authoring" });
  assert.equal(session[0], 201, "the copy can be edited: " + JSON.stringify(session[1]));

  // in use: refused, with how many games use it and which
  const keys = [session[1].dmKey], g1 = await start(ask, "custom/crypt", "Friday group", keys), g2 = await start(ask, "custom/crypt", "Monday group", [g1.key]);
  const used = await ask(lib + "/delete", { ref: "custom/crypt" }, [g2.key]);
  assert.deepEqual(code(used), [409, "CAMPAIGN_IN_USE"]); assert.match(used[1].error.message, /^2 saved games use The Old Crypt \(.*(Friday group|Monday group).*\)\. Delete those games first, under Join\.$/);
  assert.ok(fs.existsSync(dir));
  assert.equal((await ask("/api/games/main/resume", {}, [g2.key]))[0], 200);
  assert.equal((await ask("/api/games/" + g1.id + "/delete", {}, [g1.key]))[0], 200);
  assert.match((await ask(lib + "/delete", { ref: "custom/crypt" }))[1].error.message, /^1 saved game uses The Old Crypt \(Monday group\)\. Delete that game first/);
  assert.equal((await ask("/api/games/" + g2.id + "/delete", {}, [g2.key]))[0], 200);
  assert.deepEqual(await ask(lib + "/delete", { ref: "custom/crypt" }), [200, { deleted: { ref: "custom/crypt", title: "The Old Crypt" } }]);
  assert.ok(!fs.existsSync(dir)); assert.deepEqual(fs.readdirSync(path.join(f.data, "campaigns", "custom")).sort(), ["copy-of-the-old-crypt", "my-own-table"]);
  assert.deepEqual(code(await ask(lib + "/delete", { ref: "custom/crypt" })), [404, "NO_CAMPAIGN"]);
});

test("a campaign renamed while a Create session is open keeps its new title when the session is saved, and a title set in the session wins", async t => {
  const f = await apiFixture(t), ask = caller(f), dir = custom(f, "crypt", "Crypt"), title = () => read(path.join(dir, "campaign.json")).title;
  const [, s] = await ask("/api/games", { campaign: "custom/crypt", mode: "authoring" }), k = [s.dmKey], save = async () => assert.equal((await ask("/api/games/" + s.game.id + "/save-to-library", {}, k))[0], 200);
  assert.equal((await ask("/api/library/campaigns/rename", { ref: "custom/crypt", title: "Deep Crypt" }, k))[0], 200);
  await save(); assert.equal(title(), "Deep Crypt"); assert.match(fs.readFileSync(path.join(dir, "00 Campaign Home.md"), "utf8"), /^# Deep Crypt\n/);
  await save(); assert.equal(title(), "Deep Crypt", "a second save keeps it too");
  const dm = await f.screen("dm", "Builder", "&gamekey=" + encodeURIComponent(s.dmKey));
  assert.equal((await ask("/api/creator/settings", { title: "Session Crypt" }, k, { "x-connection": dm.id }))[0], 200);
  await save(); assert.equal(title(), "Session Crypt");
  assert.equal((await ask("/api/library/campaigns/rename", { ref: "custom/crypt", title: "Last Crypt" }, k))[0], 200);
  await save(); assert.equal(title(), "Last Crypt");
});

test("only ids and references of the library: nothing a request names reaches another folder", async t => {
  const f = await apiFixture(t), ask = caller(f), lib = "/api/library/campaigns";
  custom(f, "crypt", "Crypt");
  fs.mkdirSync(path.join(f.root, "outside")); fs.writeFileSync(path.join(f.root, "outside", "campaign.json"), read.toString());
  const one = await start(ask, "mounted/diabolic-vtt", "One"), before = tree(f.root);
  for (const id of ["..", "%2e%2e", "..%2f..%2foutside", "..%5c..%5coutside", "g-0000000000", "G-" + one.id.slice(2), one.id + "%2f..", ".new-" + one.id, "active.json", "constructor", "g-1", one.id + " "])
    for (const what of ["rename", "duplicate", "delete"]) assert.equal((await ask("/api/games/" + id + "/" + what, { name: "x" }, [one.key]))[0], 404, id + " " + what);
  for (const ref of ["custom/../crypt", "custom/..", "../outside", "custom/crypt/", "custom\\crypt", "custom/CRYPT", "/etc", "crypt", "", "custom/", "custom/../../../outside", null, 7, ["custom/crypt"], { ref: "custom/crypt" }, undefined])
    for (const what of ["rename", "duplicate", "delete"]) {
      const r = await ask(lib + "/" + what, { ref, title: "x" }, [one.key]);
      assert.deepEqual(code(r), [404, "NO_CAMPAIGN"], JSON.stringify(ref) + " " + what); assert.doesNotMatch(r[1].error.message, /outside|[\\/]/);
    }
  for (const bad of ["not json", "[]", "7"]) assert.deepEqual(code(await ask(lib + "/delete", bad, [one.key])), [400, "BAD_REQUEST"]);
  assert.deepEqual(code(await ask(lib + "/delete", undefined, [one.key])), [405, "METHOD_NOT_ALLOWED"]);
  assert.deepEqual(code(await ask("/api/games/" + one.id + "/delete", undefined, [one.key])), [405, "METHOD_NOT_ALLOWED"]);
  assert.deepEqual(code(await ask("/api/games/" + one.id, {}, [one.key])), [405, "METHOD_NOT_ALLOWED"]);
  // a name is never a file name
  assert.equal((await ask(lib + "/duplicate", { ref: "custom/crypt", title: "../../outside/x" }, [one.key]))[1].campaign.ref, "custom/outside-x");
  const after = tree(f.root);
  for (const [k, v] of Object.entries(before)) assert.equal(after[k], v, "untouched: " + k);
});

test("two requests at once: one delete wins, two copies are two games, and every file is whole", async t => {
  const f = await apiFixture(t), ask = caller(f), lib = "/api/library/campaigns";
  custom(f, "crypt", "Crypt");
  const one = await start(ask, "custom/crypt", "One"), k = [one.key];
  const copies = await Promise.all([1, 2, 3].map(() => ask("/api/games/" + one.id + "/duplicate", {}, k)));
  assert.deepEqual(copies.map(c => c[0]), [201, 201, 201]);
  assert.equal(new Set(copies.map(c => c[1].game.id)).size, 3); assert.equal(new Set(copies.map(c => c[1].game.name)).size, 3); assert.equal(new Set(copies.map(c => c[1].game.joinCode)).size, 3);
  const c = copies[0][1], del = await Promise.all([1, 2].map(() => ask("/api/games/" + c.game.id + "/delete", {}, [c.dmKey])));
  assert.deepEqual(del.map(d => d[0]).sort(), [200, 404]);
  const camps = await Promise.all([1, 2].map(() => ask(lib + "/duplicate", { ref: "custom/crypt" }, k)));
  assert.deepEqual(camps.map(x => x[1].campaign.ref).sort(), ["custom/copy-of-crypt", "custom/copy-of-crypt-2"]);
  assert.deepEqual((await Promise.all([1, 2].map(() => ask(lib + "/delete", { ref: "custom/copy-of-crypt" }, k)))).map(d => d[0]).sort(), [200, 404]);
  // a game started from a campaign while it is deleted: one of the two, never a game without its campaign
  const [del2, start2] = await Promise.all([ask(lib + "/delete", { ref: "custom/copy-of-crypt-2" }, k), ask("/api/games", { campaign: "custom/copy-of-crypt-2" }, k)]);
  assert.ok((del2[0] === 200 && start2[0] === 404) || (start2[0] === 201 && [403, 409].includes(del2[0])), del2[0] + " " + start2[0]);
  const names = await Promise.all(["A", "B"].map(name => ask("/api/games/" + copies[1][1].game.id + "/rename", { name }, [copies[1][1].dmKey])));
  assert.deepEqual(names.map(n => n[0]), [200, 200]);
  assert.ok(["A", "B"].includes(read(path.join(f.data, "games", copies[1][1].game.id, "game.json")).name));
  for (const d of [path.join(f.data, "games"), path.join(f.data, "campaigns", "custom")]) assert.deepEqual(fs.readdirSync(d).filter(n => /\.(new|deleted|copy|tmp)/.test(n)), []);
});

test("a trusted table: a player changes nothing, with a screen of the game or without a key", async t => {
  const f = await apiFixture(t), ask = caller(f), lib = "/api/library/campaigns";
  custom(f, "crypt", "Crypt");
  const one = await start(ask, "mounted/diabolic-vtt", "One"), two = await start(ask, "mounted/diabolic-vtt", "Two", [one.key]);
  const player = await f.screen("player", "Player One", "&code=" + two.game.joinCode), before = tree(path.join(f.data, "campaigns"));
  const tries = [...["rename", "duplicate", "delete"].flatMap(w => [["/api/games/" + one.id + "/" + w, { name: "Mine" }], ["/api/games/" + two.id + "/" + w, { name: "Mine" }], ["/api/games/main/" + w, { name: "Mine" }], [lib + "/" + w, { ref: "custom/crypt", title: "Mine" }]]), ["/api/games/" + one.id, undefined]];
  for (const [p, body] of tries) {
    assert.deepEqual(code(await ask(p, body)), [403, "DM_KEY_REQUIRED"], p + " without a key");
    assert.deepEqual(code(await ask(p, body, ["wrong"])), [403, "DM_KEY_REQUIRED"], p + " with a wrong key");
    assert.deepEqual(code(await ask(p, body, [one.key, two.key], { "x-connection": player.id })), [403, "DM_REQUIRED"], p + " from a player's screen");
  }
  assert.deepEqual(code(await ask("/api/games/" + one.id + "/delete", {}, [two.key])), [403, "DM_KEY_REQUIRED"], "another game's DM");
  assert.deepEqual(tree(path.join(f.data, "campaigns")), before);
  assert.equal((await ask("/api/games"))[1].games.length, 3);
  // with a passphrase: nothing of the dashboard without it, everything with it
  const g = await apiFixture(t, { env: { DM_PASSPHRASE: "a long passphrase" } }), pass = caller(g), H = { "x-dm-key": "a long passphrase" };
  custom(g, "crypt", "Crypt");
  assert.deepEqual(code(await pass(lib + "/delete", { ref: "custom/crypt" })), [403, "DM_REQUIRED"]);
  assert.deepEqual(code(await pass("/api/games/main/rename", { name: "x" })), [403, "DM_REQUIRED"]);
  assert.equal((await pass(lib + "/delete", { ref: "custom/crypt" }, [], H))[0], 200);
});

test("protected mode: nobody and a player are refused every change; the signed-in DM may", async t => {
  const s = await authGame(t), lib = "/api/library/campaigns";
  custom(s, "crypt", "Crypt");
  const dm = await s.dmLogin(), player = await s.player(dm, "Player One");
  const cookie = typeof player === "string" ? player : player.cookie;
  const [made, out] = await s.req("/api/games/main/duplicate", { cookie: dm, method: "POST", body: {} });
  assert.equal(made, 201, JSON.stringify(out));
  const all = [...["rename", "duplicate", "delete"].flatMap(w => [["/api/games/" + out.game.id + "/" + w, { name: "Mine" }], ["/api/v1/games/" + out.game.id + "/" + w, { name: "Mine" }], [lib + "/" + w, { ref: "custom/crypt", title: "Mine" }]]), ["/api/games/" + out.game.id]];
  for (const [p, body] of all) {
    const opts = body ? { method: "POST", body, headers: { "x-game-key": out.dmKey } } : { headers: { "x-game-key": out.dmKey } };
    assert.equal((await s.req(p, opts))[0], 401, p + " for nobody");
    assert.equal((await s.req(p, { ...opts, cookie }))[0], 403, p + " for a player, even with the game's key");
  }
  const post = (p, body) => s.req(p, { cookie: dm, method: "POST", body });
  assert.equal((await post(lib + "/rename", { ref: "custom/crypt", title: "Vault" }))[1].campaign.title, "Vault");
  assert.equal((await post(lib + "/delete", { ref: "custom/crypt" }))[0], 200);
  assert.equal((await post("/api/games/" + out.game.id + "/delete", {}))[0], 200, "no game key is asked of a signed-in DM");
});

// ---------- a failure halfway: the library itself, with one file operation made to fail ----------
function bench(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-library-")), data = path.join(root, "data"), content = path.join(root, "content"), warnings = [];
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 10 }));
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.writeFileSync(path.join(content, "Lairs", "images", "00 Start map.png"), png);
  const open = () => GameLibrary.create({ dataDir: data, contentDir: content, title: "Test", warn: m => warnings.push(m) });
  custom({ data }, "crypt", "Crypt");
  const lib = open(), { game } = lib.createGame({ campaignRef: "custom/crypt", name: "One" });
  const dir = lib.gameDir(game);
  fs.writeFileSync(path.join(dir, "state.json"), JSON.stringify({ sheets: [{ name: "Test Hero A" }, { name: "Ghoul", role: "monster" }] }));
  fs.mkdirSync(path.join(dir, "uploads")); for (const n of ["a.png", "b.png"]) fs.writeFileSync(path.join(dir, "uploads", n), png);
  return { data, lib, open, game, dir, warnings };
}
// fs[name] fails when when(args, count) says so, while fn runs
function failing(name, when, fn) {
  const real = fs[name]; let n = 0;
  fs[name] = (...a) => { if (when(a, ++n)) throw Object.assign(new Error("test failure: " + a[0]), { code: "EIO" }); return real(...a); };
  try { return fn(); } finally { fs[name] = real; }
}

test("a copy that fails halfway leaves nothing behind, wherever it fails", t => {
  const b = bench(t), before = tree(b.data), names = () => fs.readdirSync(b.data, { recursive: true }).map(String).sort(), all = names();
  for (const job of [() => b.lib.duplicateGame(b.game.id), () => b.lib.duplicateCampaign("custom/crypt")]) {
    let ran = 0;
    for (const op of ["copyFileSync", "writeFileSync", "renameSync", "mkdirSync"]) {
     for (let at = 1; at < 40; at++) {
      let threw = false;
      try { failing(op, (a, n) => n === at, job); } catch (e) { threw = true; assert.match(e.message, /test failure/); }
      if (!threw) break; // it has fewer than that many: the copy was made
      ran++; assert.deepEqual(names(), all, op + " " + at); assert.deepEqual(tree(b.data), before, op + " " + at);
    }
     // the copy that was made in the end is taken away again
     for (const g of b.lib.games()) if (g.id !== b.game.id) b.lib.deleteGame(g.id);
     for (const c of b.lib.campaigns()) if (c.kind === "custom" && c.id !== "crypt") b.lib.deleteCampaign(c.ref);
     assert.deepEqual(names(), all);
    }
    assert.ok(ran >= 8, "failed in many places: " + ran);
  }
});

test("a delete that cannot start changes nothing; one that stops halfway is gone from the list and finished later", t => {
  const b = bench(t), before = tree(b.data), games = path.join(b.data, "games"), customs = path.join(b.data, "campaigns", "custom");
  custom({ data: b.data }, "spare", "Spare"); const withSpare = tree(b.data);
  assert.throws(() => failing("renameSync", () => true, () => b.lib.deleteGame(b.game.id)), /test failure/);
  assert.throws(() => failing("renameSync", () => true, () => b.lib.deleteCampaign("custom/spare")), /test failure/);
  assert.deepEqual(tree(b.data), withSpare);
  failing("rmSync", () => true, () => { b.lib.deleteGame(b.game.id); b.lib.deleteCampaign("custom/spare"); });
  assert.deepEqual(b.lib.games(), []); assert.equal(b.lib.game(b.game.id), null);
  assert.equal(fs.readdirSync(games).filter(n => n.startsWith(".deleted-")).length, 1); assert.equal(fs.readdirSync(customs).filter(n => n.startsWith("spare.deleted-")).length, 1);
  assert.ok(b.warnings.some(w => /could not be removed now/.test(w)));
  assert.deepEqual(b.lib.campaigns().filter(c => c.kind === "custom").map(c => c.ref), ["custom/crypt"]);
  fs.mkdirSync(path.join(games, ".new-g-0123456789")); // a copy the server stopped in the middle of
  const again = b.open(); again.campaigns();
  assert.deepEqual(fs.readdirSync(games), []); assert.deepEqual(fs.readdirSync(customs), ["crypt"]);
  assert.ok(Object.keys(before).length > 0);
});

test("a rename that fails halfway keeps the old title and note", t => {
  const b = bench(t), dir = path.join(b.data, "campaigns", "custom", "crypt"), before = tree(dir);
  assert.throws(() => failing("renameSync", a => String(a[1]).endsWith("Home.md"), () => b.lib.renameCampaign("custom/crypt", "Vault")), /test failure/);
  assert.deepEqual(tree(dir), before);
  assert.throws(() => failing("renameSync", a => String(a[1]).endsWith("game.json"), () => b.lib.renameGame(b.game.id, "Two")), /test failure/);
  assert.equal(b.lib.game(b.game.id).name, "One"); assert.deepEqual(fs.readdirSync(b.dir).filter(n => n.endsWith(".tmp")), []);
  assert.deepEqual(b.lib.contents(b.game.id).heroes, ["Test Hero A"], "a monster's sheet is not a hero");
});

// ---------- the dashboard ----------
test("More shows a game's join code to copy, and its DM key only where this browser holds it, hidden until asked for", () => {
  const plain = Dashboard.gameCodes({ joinCode: "ABC234", mode: "play" }, "");
  assert.match(plain, /Code: <b class="code">ABC234<\/b> <button class="mini" data-copy="ABC234">Copy code<\/button>/); assert.doesNotMatch(plain, /DM key/);
  const held = Dashboard.gameCodes({ joinCode: "ABC234", mode: "play" }, "key<1>");
  assert.match(held, /data-showkey>Show DM key<\/button><span hidden>DM key: <code>key&lt;1&gt;<\/code>/);
  assert.match(Dashboard.gameCodes({ joinCode: "ABC234", mode: "play", protected: true }, ""), /This browser does not have this game's DM key/);
  assert.equal(Dashboard.gameCodes({ joinCode: "ABC234", mode: "authoring" }, ""), "", "a Create session has no players");
  const one = Dashboard.gameCodes({ joinCode: "ABC234", mode: "play", protected: true }, "key1", true);
  assert.match(one, /ABC234/); assert.doesNotMatch(one, /DM key/, "with one code for everybody there is no other");
  assert.equal(Dashboard.gameCodes({ joinCode: null, mode: "play" }, ""), "");
});

test("the question before a delete names what goes and says it cannot be undone; a campaign in use names its games", () => {
  const q = Dashboard.deleteGameQuestion({ game: { name: "Friday group", mode: "play", campaign: { title: "Crypt" } }, heroes: ["Test Hero A", "Test Hero B"], pictures: 1, maps: 2, backups: 0 });
  assert.equal(q.title, "Delete Friday group?"); assert.equal(q.warn, "This cannot be undone."); assert.equal(q.cancel, "Keep it");
  assert.deepEqual(q.goes, ["2 heroes: Test Hero A, Test Hero B", "Its maps as they were left, its chat and its progress", "Its 1 uploaded picture, 2 uploaded maps", "Its join code and DM key, which stop working"]);
  assert.equal(q.stays, "The campaign Crypt stays in the library."); assert.equal(q.intro, "This goes for good:");
  assert.match(Dashboard.deleteGameQuestion({ open: true, game: { name: "Friday group", mode: "play" }, heroes: [] }).intro, /^This game is open\. It is closed first/);
  // a Create session: the library has only what was saved there, and a campaign never saved has nothing
  const making = status => Dashboard.deleteGameQuestion({ game: { name: "Create session", mode: "authoring", campaign: { title: "Crypt", status, templateVersion: status === "draft" ? 0 : 3 } }, heroes: [] });
  assert.equal(making("draft").stays, "Crypt was never saved to the library. Only its name stays there, with nothing in it."); assert.equal(making("draft").ok, "Delete session");
  assert.equal(making("published").stays, "The library keeps Crypt as it was last saved there, version 3. Nothing newer is kept."); assert.ok(making("draft").goes.includes("Everything made in it that was not saved to the library"));
  const c = { ref: "custom/crypt", title: "Crypt" }, games = [{ name: "A", campaign: { ref: "custom/crypt" } }, { name: "B", campaign: { ref: "custom/crypt" } }, { name: "C", campaign: { ref: "custom/other" } }];
  const used = Dashboard.deleteCampaignQuestion(c, games, null);
  assert.equal(used.ok, "", "no Delete button"); assert.equal(used.intro, "2 saved games use it:"); assert.deepEqual(used.goes, ["A", "B"]);
  const free = Dashboard.deleteCampaignQuestion(c, games.slice(2), { maps: 1, monsters: 2, npcs: 0 });
  assert.deepEqual(free.goes, ["The campaign and everything written in it", "1 map, 2 monsters, 0 NPCs"]); assert.equal(free.warn, "This cannot be undone.");
  const page = fs.readFileSync(path.join(__dirname, "..", "client", "dashboard.js"), "utf8");
  assert.doesNotMatch(page, /\b(prompt|confirm|alert)\(/, "the dashboard asks in the page, never in a browser window");
});
