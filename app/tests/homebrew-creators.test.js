// Run from repository root: node --test app/tests/homebrew-creators.test.js
// People the DM invites to send homebrew (engine/workshop-creators.js, client/send-homebrew.js, docs/workshop.md "Invited creators"): a key opens
// the sending of files and the reading of the answers and nothing else, it stops when it is taken back or over, and the DM decides on every file.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const Creators = require("../engine/workshop-creators.js");
const UI = require("../client/workshop.js");
const Page = require("../client/send-homebrew.js");
const { folder } = require("./storage/storage-kit.js");
const { game } = require("./auth-kit.js");

const DAY = 24 * 3600e3, key = () => crypto.randomUUID();
const refusal = (status, code) => e => { if (!(e instanceof Creators.CreatorError) || e.status !== status || e.code !== code) throw e; return true; };
function desk(t, limits) {
  const d = { dir: folder(t), at: Date.parse("2027-01-01T00:00:00Z"), said: [] }; d.start = () => (d.c = Creators.create({ dir: d.dir, now: () => d.at, limits, warn: m => d.said.push(m) })); d.start();
  d.send = (who, text, more = {}) => { const bytes = Buffer.from(text), s = d.c.announce(who, { fileName: "a.json", declaredBytes: bytes.length, ...more }, key()); return d.c.receive(who, s.id, bytes); };
  d.files = () => fs.readdirSync(d.dir).filter(n => n.endsWith(".bin")); d.all = () => fs.readFileSync(path.join(d.dir, "creators.json"), "utf8"); return d;
}

test("a key is shown once and kept as a hash; it ends by itself, stops when it is taken back, and a wrong one is nobody's", t => {
  const d = desk(t), { invitation, key: token } = d.c.invite({ name: "  Ann <b> ", days: 2 }, "DM"), who = d.c.whose(token); assert.equal(who, invitation.id); assert.equal(invitation.name, "Ann b"); assert.equal(d.c.inbox(who).name, "Ann b");
  assert.ok(!d.all().includes(token.split("_").slice(2).join("_"))); assert.ok(!JSON.stringify(d.c.list()).includes("hash")); if (process.platform !== "win32") assert.equal(fs.statSync(path.join(d.dir, "creators.json")).mode & 0o777, 0o600);
  for (const bad of [undefined, "", "dvc_", token.slice(0, -1), token.slice(0, -1) + (token.endsWith("A") ? "B" : "A"), token.replace(/_[a-f0-9]{16}_/, "_" + "0".repeat(16) + "_")]) assert.equal(d.c.whose(bad), null);
  d.start(); assert.equal(d.c.whose(token), who); d.at += 2 * DAY; assert.equal(d.c.whose(token), null); assert.throws(() => d.c.inbox(who), refusal(401, "KEY_REFUSED"));
  const two = d.c.invite({ name: "Ben" }, "DM"), ben = d.c.whose(two.key); d.c.revoke(ben, "DM"); assert.equal(d.c.whose(two.key), null); assert.throws(() => d.c.announce(ben, { declaredBytes: 1 }, key()), refusal(401, "KEY_REFUSED")); assert.throws(() => d.c.revoke("x", "DM"), refusal(404, "NOT_FOUND"));
  for (const [input, code] of [[{ name: " " }, "BAD_NAME"], [{ name: "A", source: "Not An Id" }, "BAD_SOURCE"], [{ name: "A", days: 0 }, "BAD_REQUEST"], [{ name: "A", days: 366 }, "BAD_REQUEST"], [{ name: "A", days: "7" }, "BAD_REQUEST"]]) assert.throws(() => d.c.invite(input, "DM"), refusal(400, code));
  assert.deepEqual(d.c.list().log.map(e => [e.who, e.what, e.name]), [["DM", "revoked", "Ben"], ["DM", "invited", "Ben"], ["DM", "invited", "Ann b"]]);
});

test("a file is sent, answered, sent better and installed; each sees only their own, and what is decided is not kept", t => {
  const d = desk(t), ann = d.c.whose(d.c.invite({ name: "Ann" }, "DM").key), ben = d.c.whose(d.c.invite({ name: "Ben" }, "DM").key), first = d.send(ann, "one", { note: "Mind the\u0007 lamp\r\nplease" });
  assert.deepEqual([first.state, first.note], ["sent", "Mind the lamp\nplease"]); assert.equal(d.c.waiting(), 1); assert.deepEqual(d.c.inbox(ben).submissions, []); for (const act of ["takeBack", "receive"]) assert.throws(() => d.c[act](ben, first.id, Buffer.from("one")), refusal(404, "NOT_FOUND")); assert.throws(() => d.send(ben, "x", { replaces: first.id }), refusal(404, "NOT_FOUND"));
  assert.throws(() => d.c.answer(first.id, { state: "returned", text: " " }, "DM"), refusal(400, "BAD_REQUEST")); assert.throws(() => d.c.answer(first.id, { state: "accepted" }, "DM"), refusal(400, "BAD_REQUEST"));
  d.c.answer(first.id, { state: "returned", text: "It weighs too much." }, "DM"); const seen = d.c.inbox(ann).submissions[0]; assert.deepEqual([seen.state, seen.answers.map(a => [a.by, a.text])], ["returned", [["DM", "It weighs too much."]]]); assert.equal(d.c.open(first.id).bytes.toString(), "one");
  const second = d.send(ann, "two", { replaces: first.id }); assert.deepEqual(d.c.inbox(ann).submissions.map(s => s.state), ["sent", "replaced"]); assert.deepEqual(d.files(), [second.id + ".bin"]); assert.throws(() => d.c.open(first.id), refusal(409, "DECIDED"));
  d.c.installed(second.id, "sha256:a", "DM"); d.c.installed(second.id, "sha256:a", "DM"); d.c.installed(second.id, "sha256:b", "DM"); assert.deepEqual(d.c.list().submissions[0].installed, ["sha256:a", "sha256:b"]); assert.deepEqual(d.files(), []);
  const mine = d.c.inbox(ann).submissions[0]; assert.equal(mine.state, "accepted"); assert.doesNotMatch(JSON.stringify(mine), /installed|sha256:a"/); assert.throws(() => d.c.takeBack(ann, second.id), refusal(409, "DECIDED")); assert.throws(() => d.c.answer(second.id, { state: "declined" }, "DM"), refusal(409, "DECIDED"));
  const third = d.send(ann, "three"); d.start(); d.c.takeBack(ann, third.id); assert.deepEqual([d.c.inbox(ann).submissions[0].state, d.files()], ["withdrawn", []]);
});

test("there is a limit to what one person and all of them send; a repeat is one file; what cannot be read lets nobody in", t => {
  const d = desk(t, { waitingEach: 2, waiting: 3, sentPerDay: 4, bytes: 10, kept: 5 }), [ann, ben] = ["Ann", "Ben"].map(name => d.c.whose(d.c.invite({ name }, "DM").key)), k = key(), about = { fileName: "C:\\x\\<a>.json", declaredBytes: 3 };
  const s = d.c.announce(ann, about, k); assert.equal(s.fileName, "a.json"); assert.equal(d.c.announce(ann, about, k).id, s.id); assert.throws(() => d.c.announce(ann, { ...about, declaredBytes: 4 }, k), refusal(409, "KEY_REUSED")); assert.throws(() => d.c.announce(ann, about, "x"), refusal(400, "KEY_REQUIRED"));
  assert.throws(() => d.c.receive(ann, s.id, Buffer.from("four")), refusal(400, "SIZE_MISMATCH")); assert.deepEqual(d.c.list().submissions, [], "announced is not sent"); d.c.receive(ann, s.id, Buffer.from("one")); assert.equal(d.c.receive(ann, s.id, Buffer.from("one")).id, s.id); assert.throws(() => d.c.receive(ann, s.id, Buffer.from("two")), refusal(409, "FILE_FIXED"));
  assert.throws(() => d.c.announce(ann, { declaredBytes: 11 }, key()), refusal(413, "LIMIT_EXCEEDED")); d.send(ann, "b"); assert.throws(() => d.send(ann, "c"), refusal(507, "SPACE_REQUIRED")); d.send(ben, "d"); assert.throws(() => d.send(ben, "e"), refusal(507, "SPACE_REQUIRED"));
  d.send(ann, "f", { replaces: s.id }); for (const x of d.c.list().submissions) if (x.state === "sent") d.c.answer(x.id, { state: "declined" }, "DM"); d.send(ann, "g"); assert.throws(() => d.send(ann, "h"), refusal(429, "TOO_MANY")); d.at += DAY; d.send(ann, "h"); assert.equal(d.c.list().submissions.length, 5, "the oldest decided one is forgotten");
  fs.writeFileSync(path.join(d.dir, "creators.json"), "{"); const files = d.files(); d.start(); assert.equal(d.said.length, 1); assert.equal(d.c.whose("dvc_x"), null); assert.throws(() => d.c.list(), refusal(503, "STORAGE_UNAVAILABLE")); assert.throws(() => d.c.invite({ name: "A" }, "DM"), refusal(503, "STORAGE_UNAVAILABLE")); assert.deepEqual(d.files(), files); assert.equal(d.all(), "{");
});

const packOf = (id, data) => JSON.stringify({ format: "diabolic-vtt-homebrew", schemaVersion: 1, source: { id, author: "Ann" }, packVersion: "1.0.0", ruleset: "5e-2014", entries: [{ kind: "item", id: "lamp", name: "Tide Lamp", data }] });
test("on a server: the key opens the inbox and no other address; the DM looks, answers and installs, and the sender learns no more than that", { timeout: 180000 }, async t => {
  const s = await game(t, { env: { WORKSHOP: "1", WORKSHOP_STORE: "1", WORKSHOP_CREATORS: "1" } }), cookie = await s.dmLogin(), ann = await s.player(cookie, "Brin"), dm = await s.screen(cookie, "role=dm&name=DM"), W = "/api/v1/workshop";
  const c = UI.controller({ fetch: (u, o = {}) => fetch(s.base + u, { ...o, headers: { ...o.headers, Cookie: cookie } }), headers: () => ({ "x-connection": dm.id }), confirm: () => true, wait: ms => new Promise(r => setTimeout(r, ms)), newKey: key, render() {} }), did = async (c, p) => assert.equal(await p, true, c.message);
  await did(c, c.refresh()); await did(c, c.invite({ name: "Ann", source: "tide-things", days: 30 })); const token = c.key.key; assert.match(UI.HTML(c), new RegExp(token));
  let kept = null; const p = Page.controller({ fetch: (u, o) => fetch(s.base + u, o), newKey: key, keep: k => { kept = k; }, render() {} }), file = (text, name = "lamp.json") => Object.assign(new Blob([text]), { name });
  assert.equal(await p.open("nonsense"), false); assert.equal(await p.open(token.slice(0, -1) + (token.endsWith("A") ? "B" : "A")), false); assert.equal(kept, null); await did(p, p.open(" " + token + " ")); assert.equal(kept, token); assert.match(Page.HTML(p), /tide-things/);

  // with the key as a session, or the inbox with a session, nothing opens
  const bearer = { headers: { authorization: "Bearer " + token } };
  for (const at of ["/api/catalog", "/api/events", W + "/capabilities", W + "/creators", W + "/imports", W + "/sources", "/api/saved-heroes", "/api/auth/players", "/content/Player%20Guide/Start.md"]) assert.equal((await s.req(at, bearer))[0], 401, at);
  for (const who of [cookie, ann.cookie, undefined]) assert.equal((await s.req(W + "/inbox", { cookie: who }))[0], 401); assert.equal((await s.req(W + "/creators", { cookie: ann.cookie }))[0], 403); assert.equal((await s.req(W + "/inbox?key=" + token))[0], 401);
  assert.equal((await s.req(W + "/inbox", { ...bearer, method: "POST", body: {}, headers: { ...bearer.headers, origin: "http://elsewhere.example" } }))[0], 403);

  await did(p, p.send(file(packOf("tide-things", { weight: "heavy" })), "My first one.")); await did(c, c.refresh()); const one = c.people.submissions[0]; assert.deepEqual([one.name, one.note, one.state], ["Ann", "My first one.", "sent"]); assert.match(UI.HTML(c), /1 to look at/);
  await did(c, c.take(one.id)); assert.equal(c.file.from, one.id); assert.equal(c.file.preview.usable, false); const html = UI.HTML(c); assert.match(html, /data-w="said"[^>]*>Tide Lamp, weight: /);
  await did(c, c.answer(one.id, "returned", "Say the weight in pounds.")); assert.equal(c.file, null); await did(p, p.refresh()); assert.match(Page.HTML(p), /came back with an answer[^]*Say the weight in pounds\./);
  await did(p, p.send(file(packOf("tide-things", { weight: 2 })), "", one.id)); await did(c, c.refresh()); const two = c.people.submissions[0]; assert.deepEqual([two.replaces, c.people.submissions[1].state], [one.id, "replaced"]); await did(c, c.take(two.id)); await did(c, c.install());
  assert.deepEqual(c.sources.map(x => x.sourceId), ["tide-things"]); assert.equal(c.people.submissions[0].state, "accepted"); assert.deepEqual(c.people.submissions[0].installed, [c.sources[0].releases[0].digest]); await did(p, p.refresh()); assert.equal(p.inbox.submissions[0].state, "accepted"); assert.doesNotMatch(JSON.stringify(p.inbox), /installed|"DM Secrets|rel_|imp_/);

  // another collection than theirs is not installed as theirs; a key taken back stops at once, and what is installed stays
  await did(p, p.send(file(packOf("other-things", {})), "")); await did(c, c.refresh()); await did(c, c.take(c.people.submissions[0].id)); assert.equal(await c.install(), false); assert.match(c.message, /invited to send tide-things/); assert.equal(c.sources.length, 1);
  await did(c, c.revoke(c.people.invitations[0].id)); assert.equal(await p.refresh(), false); assert.equal(p.inbox, null); assert.equal(kept, null); await did(c, c.refresh()); assert.equal(c.sources.length, 1);
  assert.ok(!fs.readFileSync(path.join(s.data, "workshop-creators", "creators.json"), "utf8").includes(token.slice(21)));
  const wrong = []; for (let i = 0; i < 25; i++) wrong.push((await s.req(W + "/inbox", bearer))[0]); assert.equal(wrong.at(-1), 429);
});

test("it is off unless it is switched on, and stays off where nobody signs in", { timeout: 120000 }, async t => {
  for (const o of [{ mode: "protected", env: { WORKSHOP: "1" } }, { mode: "trusted", env: { WORKSHOP: "1", WORKSHOP_CREATORS: "1" } }, { mode: "protected", env: { WORKSHOP_CREATORS: "1" } }]) {
    const s = await game(t, o), cookie = o.mode === "protected" ? await s.dmLogin() : undefined, dm = await s.screen(cookie, "role=dm&name=DM"), as = { cookie, headers: { "x-connection": dm.id } };
    for (const at of ["/creators", "/inbox"]) assert.equal((await s.req("/api/v1/workshop" + at, as))[0], 404, JSON.stringify(o) + at); if (o.env.WORKSHOP) assert.ok(!(await s.req("/api/v1/workshop/capabilities", as))[1].operations.includes("creators")); assert.ok(!fs.existsSync(path.join(s.data, "workshop-creators")));
  }
});
