// engine/authentication.js: sign-in, sessions, join codes and the failed sign-in limits, with a clock the test moves.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Auth = require("../engine/authentication.js");

const clock = (start = 1_000_000) => { const c = { t: start, now: () => c.t, add: ms => { c.t += ms; } }; return c; };
const HOUR = 3600e3, MIN = 60e3;
const store = (extra = {}) => { const c = clock(); return { c, a: Auth.create({ dmPassphrase: "lantern and key", now: c.now, ...extra }) }; };

test("the DM signs in with the passphrase only, and the session it opens is a DM's", () => {
  const { a } = store();
  const bad = a.login({ role: "dm", secret: "lantern", address: "10.0.0.2" });
  assert.equal(bad.ok, false); assert.equal(bad.code, "BAD_CREDENTIALS"); assert.ok(!("token" in bad));
  const good = a.login({ role: "dm", secret: "lantern and key", address: "10.0.0.2" });
  assert.equal(good.ok, true);
  assert.match(good.token, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual({ role: good.session.role, name: good.session.name }, { role: "dm", name: "DM" });
  assert.equal(a.verify(good.token).role, "dm");
  assert.equal(a.login({ role: "dm", name: "Brin", secret: "lantern and key" }).session.name, "DM", "the DM is always the DM's name");
  const named = Auth.create({ dmPassphrase: "lantern and key", dmName: "Game Master" });
  assert.equal(named.login({ role: "dm", secret: "lantern and key" }).session.name, "Game Master");
  assert.throws(() => named.addPlayer("game master"), e => e.code === "BAD_NAME");
});

test("with no DM passphrase nobody signs in as the DM", () => {
  const a = Auth.create({});
  assert.equal(a.dmConfigured, false);
  assert.equal(a.login({ role: "dm", secret: "" }).code, "BAD_REQUEST");
  assert.equal(a.login({ role: "dm", secret: "anything" }).code, "BAD_CREDENTIALS");
});

test("a player signs in with their own name and join code; the code is shown once and only its hash is kept", () => {
  const { a } = store();
  const { name, code } = a.addPlayer("  Rowan   Ash ");
  assert.equal(name, "Rowan Ash");
  assert.match(code, /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  const saved = JSON.stringify(a.toJSON());
  assert.ok(!saved.includes(code) && !saved.includes(code.replace(/-/g, "")), "the code is never saved");
  // typed loosely: case, spaces and dashes do not matter; the name is matched without case
  const r = a.login({ role: "player", name: "rowan ash", secret: " " + code.toLowerCase().replace(/-/g, " ") + " " });
  assert.equal(r.ok, true);
  assert.deepEqual({ role: r.session.role, name: r.session.name }, { role: "player", name: "Rowan Ash" });
  // another player's code, or a name with no code, does not work
  const other = a.addPlayer("Brin");
  assert.equal(a.login({ role: "player", name: "Rowan Ash", secret: other.code }).code, "BAD_CREDENTIALS");
  assert.equal(a.login({ role: "player", name: "Nobody", secret: code }).code, "BAD_CREDENTIALS");
  assert.equal(a.login({ role: "player", name: "", secret: code }).code, "BAD_REQUEST");
});

test("player names: unique without case, never the DM's, never empty", () => {
  const { a } = store();
  a.addPlayer("Brin");
  assert.throws(() => a.addPlayer("BRIN"), e => e.code === "NAME_TAKEN");
  assert.throws(() => a.addPlayer("dm"), e => e.code === "BAD_NAME");
  assert.throws(() => a.addPlayer(" <> "), e => e.code === "BAD_NAME");
  assert.deepEqual(a.listPlayers().map(p => p.name), ["Brin"]);
});

test("a session ends when idle too long and at its full age, and using it keeps it alive", () => {
  const { a, c } = store({ idleMs: 2 * HOUR, maxAgeMs: 6 * HOUR });
  const { token } = a.login({ role: "dm", secret: "lantern and key" });
  c.add(HOUR + 59 * MIN); assert.ok(a.verify(token), "still in use");
  c.add(HOUR + 59 * MIN); assert.ok(a.verify(token), "the idle limit started again");
  c.add(HOUR + 59 * MIN); assert.ok(a.verify(token));
  c.add(30 * MIN); assert.equal(a.verify(token), null, "six hours is the most a session lives");
  const second = a.login({ role: "dm", secret: "lantern and key" }).token;
  c.add(2 * HOUR); assert.equal(a.verify(second), null, "two idle hours end it");
  assert.equal(a.listSessions().length, 0);
});

test("asking whether a session is alive (an open screen) does not keep it alive; the full age always applies", () => {
  const { a, c } = store({ idleMs: 2 * HOUR });
  const { token, session } = a.login({ role: "dm", secret: "lantern and key" });
  c.add(HOUR); assert.ok(a.sessionAlive(session.id));
  c.add(HOUR); assert.equal(a.sessionAlive(session.id), null, "two hours with no request: ended");
  assert.equal(a.verify(token), null);
  assert.equal(a.sessionAlive("no-such-id"), null);
});

test("signing out, revoking one session, a player's sessions or all of them", () => {
  const { a } = store();
  const { code } = a.addPlayer("Brin");
  const dm = a.login({ role: "dm", secret: "lantern and key" });
  const p1 = a.login({ role: "player", name: "Brin", secret: code }), p2 = a.login({ role: "player", name: "Brin", secret: code });
  assert.equal(a.listPlayers()[0].sessions, 2);
  assert.equal(a.logout(p1.token), true); assert.equal(a.verify(p1.token), null); assert.equal(a.logout(p1.token), false);
  assert.deepEqual(a.revokeSession(p2.session.id), [p2.session.id]); assert.equal(a.verify(p2.token), null);
  const p3 = a.login({ role: "player", name: "Brin", secret: code });
  assert.deepEqual(a.revokeName("brin"), [p3.session.id]);
  const p4 = a.login({ role: "player", name: "Brin", secret: code });
  assert.deepEqual(a.revokeAll({ keep: dm.session.id }), [p4.session.id]);
  assert.ok(a.verify(dm.token), "the DM's own session is kept");
});

test("resetting or removing a player's code ends their sessions and the old code stops working", () => {
  const { a } = store();
  const first = a.addPlayer("Brin").code;
  const s = a.login({ role: "player", name: "Brin", secret: first });
  const reset = a.resetCode("Brin");
  assert.notEqual(reset.code, first);
  assert.deepEqual(reset.endedSessions, [s.session.id]);
  assert.equal(a.verify(s.token), null);
  assert.equal(a.login({ role: "player", name: "Brin", secret: first }).code, "BAD_CREDENTIALS");
  const s2 = a.login({ role: "player", name: "Brin", secret: reset.code });
  assert.deepEqual(a.removePlayer("Brin").endedSessions, [s2.session.id]);
  assert.equal(a.login({ role: "player", name: "Brin", secret: reset.code }).code, "BAD_CREDENTIALS");
  assert.throws(() => a.resetCode("Brin"), e => e.code === "NO_PLAYER");
});

test("failed sign-ins: an account waits after five, an address after twenty, and both wait out the window", () => {
  const { a, c } = store();
  const { code } = a.addPlayer("Brin");
  for (let i = 0; i < 5; i++) assert.equal(a.login({ role: "player", name: "Brin", secret: "WRONG-CODE-" + i, address: "10.0.0.9" }).code, "BAD_CREDENTIALS");
  const held = a.login({ role: "player", name: "Brin", secret: code, address: "10.0.0.9" });
  assert.equal(held.code, "RATE_LIMITED", "even the right code waits");
  assert.ok(held.retryAfterS > 0 && held.retryAfterS <= 15 * 60);
  // another account from another address is not held up
  assert.equal(a.login({ role: "dm", secret: "lantern and key", address: "10.0.0.3" }).ok, true);
  c.add(15 * MIN);
  assert.equal(a.login({ role: "player", name: "Brin", secret: code, address: "10.0.0.9" }).ok, true);
  // one address guessing many names
  for (let i = 0; i < 20; i++) a.login({ role: "player", name: "Guess " + i, secret: "NOPE", address: "10.0.0.66" });
  assert.equal(a.login({ role: "player", name: "Brin", secret: code, address: "10.0.0.66" }).code, "RATE_LIMITED");
  assert.equal(a.login({ role: "player", name: "Brin", secret: code, address: "10.0.0.67" }).ok, true);
});

test("saved records come back: players, live sessions; expired and removed players' sessions do not", () => {
  const { a, c } = store({ idleMs: HOUR });
  const { code } = a.addPlayer("Brin");
  const keep = a.login({ role: "player", name: "Brin", secret: code }).token;
  const dm = a.login({ role: "dm", secret: "lantern and key" }).token;
  const json = JSON.parse(JSON.stringify(a.toJSON()));
  assert.ok(!JSON.stringify(json).includes(keep) && !JSON.stringify(json).includes(dm), "tokens are never saved, only their hashes");
  const b = Auth.create({ dmPassphrase: "lantern and key", now: c.now, idleMs: HOUR });
  b.load(json);
  assert.equal(b.verify(keep).name, "Brin");
  assert.equal(b.login({ role: "player", name: "Brin", secret: code }).ok, true);
  c.add(2 * HOUR);
  const d = Auth.create({ dmPassphrase: "lantern and key", now: c.now, idleMs: HOUR });
  d.load(json);
  assert.equal(d.verify(dm), null, "it had expired while the server was down");
  const without = { ...json, players: [] };
  const e = Auth.create({ dmPassphrase: "lantern and key", now: () => json.sessions[0].lastSeen });
  e.load(without);
  assert.equal(e.verify(keep), null, "a removed player's session does not come back");
  // nonsense is skipped, not trusted
  const f = Auth.create({});
  f.load({ version: 1, players: [{ name: "X", salt: "zz", hash: "00" }], sessions: [{ tokenHash: "00", role: "god", name: "X" }] });
  assert.deepEqual(f.listPlayers(), []); assert.deepEqual(f.listSessions(), []);
  f.load(null); f.load({ version: 2 });
});

test("changes are reported for saving; plain use only once a minute", () => {
  const seen = [], c = clock();
  const a = Auth.create({ dmPassphrase: "pw-pw-pw-pw", now: c.now, onChange: k => seen.push(k) });
  const { token } = a.login({ role: "dm", secret: "pw-pw-pw-pw" });
  assert.deepEqual(seen, ["session"]);
  a.verify(token); a.verify(token); assert.deepEqual(seen, ["session"]);
  c.add(MIN); a.verify(token); assert.deepEqual(seen, ["session", "touch"]);
  a.addPlayer("Brin"); assert.equal(seen.at(-1), "players");
});

test("the oldest sessions are dropped past the limit", () => {
  const { a, c } = store({ maxSessions: 3 });
  const tokens = [];
  for (let i = 0; i < 4; i++) { tokens.push(a.login({ role: "dm", secret: "lantern and key" }).token); c.add(1000); }
  assert.equal(a.verify(tokens[0]), null);
  assert.ok(a.verify(tokens[3]));
  assert.equal(a.listSessions().length, 3);
});

test("the token is read from a Bearer header or the session cookie; the cookie is HttpOnly and SameSite=Strict", () => {
  const t = "a".repeat(43);
  assert.equal(Auth.tokenFrom({ authorization: "Bearer " + t }), t);
  assert.equal(Auth.tokenFrom({ cookie: "x=1; dvtt_session=" + t + "; y=2" }), t);
  assert.equal(Auth.tokenFrom({ cookie: "dvtt_session=bad token" }), null);
  assert.equal(Auth.tokenFrom({ authorization: "Basic abc" }), null);
  assert.equal(Auth.tokenFrom({}), null);
  const cookie = Auth.sessionCookie(t, { maxAgeS: 60 });
  assert.match(cookie, /^dvtt_session=a{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=60$/);
  assert.match(Auth.sessionCookie(t, { secure: true }), /; Secure$/);
  assert.match(Auth.clearedCookie(), /Max-Age=0/);
});

test("join codes are random, unbiased letters without look-alikes", () => {
  const codes = new Set(Array.from({ length: 200 }, () => Auth.makeCode()));
  assert.equal(codes.size, 200);
  for (const code of codes) assert.doesNotMatch(code, /[01ILO]/);
  assert.equal(Auth.normalCode("ab-cd ef"), "ABCDEF");
});

test("another DM signs in with a name and a code of their own, and never with somebody else's", () => {
  const { a } = store(), { code } = a.addDm("Bob"), good = a.login({ role: "dm", name: "bob", secret: code.toLowerCase() });
  assert.equal(good.session.name, "Bob"); assert.equal(good.session.role, "dm"); assert.match(good.session.account, /^[0-9a-f]{16}$/);
  assert.equal(a.login({ role: "dm", name: "Bob", secret: "lantern and key" }).session.account, undefined, "the passphrase is the server's own DM's");
  for (const who of [{ role: "dm", name: "Cleo", secret: code }, { role: "dm", secret: code }, { role: "player", name: "Bob", secret: code }, { role: "dm", name: "Bob", secret: "nothing" }]) assert.equal(a.login(who).code, "BAD_CREDENTIALS", JSON.stringify(who));
  a.addPlayer("Mira"); for (const [act, name, why] of [["addDm", "Mira", "NAME_TAKEN"], ["addDm", "BOB", "NAME_TAKEN"], ["addPlayer", "Bob", "NAME_TAKEN"], ["addDm", "dm", "BAD_NAME"], ["addDm", " ", "BAD_NAME"], ["resetDm", "Mira", "NO_DM"], ["removeDm", "Cleo", "NO_DM"]]) assert.throws(() => a[act](name), e => e.code === why, act + " " + name);
  assert.deepEqual(a.listDms().map(d => [d.name, d.sessions]), [["Bob", 1]]);
});

test("wrong tries of all DMs are one count, whatever name is typed", () => {
  const { a } = store(); a.addDm("Bob");
  for (let i = 0; i < 5; i++) assert.equal(a.login({ role: "dm", name: ["Bob", "Cleo", "", "X", "Y"][i], secret: "wrong", address: "10.0.0." + i }).code, "BAD_CREDENTIALS");
  assert.equal(a.login({ role: "dm", name: "Z", secret: "lantern and key", address: "10.0.0.9" }).code, "RATE_LIMITED");
});

test("a new code and a removal end that DM's sessions; the name brings the same account back, also after a restart", () => {
  const { a, c } = store(), first = a.login({ role: "dm", name: "Bob", secret: a.addDm("Bob").code }), account = first.session.account;
  const second = a.resetDm("Bob"); assert.deepEqual(second.endedSessions, [first.session.id]); assert.equal(a.verify(first.token), null);
  const open = a.login({ role: "dm", name: "Bob", secret: second.code }), saved = JSON.parse(JSON.stringify(a.toJSON())); assert.ok(!JSON.stringify(saved).includes(second.code));
  const b = Auth.create({ dmPassphrase: "lantern and key", now: c.now }); b.load(saved); assert.equal(b.verify(open.token).account, account);
  b.removeDm("Bob"); assert.equal(b.verify(open.token), null); assert.equal(b.login({ role: "dm", name: "Bob", secret: second.code }).ok, false); assert.deepEqual([b.listDms(), b.dmNamed(account)], [[], "Bob"]);
  const gone = Auth.create({ dmPassphrase: "lantern and key", now: c.now }); gone.load({ ...JSON.parse(JSON.stringify(b.toJSON())), sessions: saved.sessions }); assert.equal(gone.verify(open.token), null, "an old session of a removed DM does not come back");
  assert.equal(gone.login({ role: "dm", name: "Bob", secret: gone.addDm("Bob").code }).session.account, account);
});
