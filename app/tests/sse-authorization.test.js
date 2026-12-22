// Protected mode: the event stream (/api/events) and the files are checked on the server. No session, no stream; the role and
// name are the session's whatever the address asks for; a screen shows only its player's own hero; a connection id is no key
// for anybody else's session.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { MAP, until, game } = require("./auth-kit.js");

const AUTH_REQUIRED = JSON.stringify({ error: { code: "AUTH_REQUIRED", message: "Sign in to this game first." } });

test("no session, a made-up cookie or an ended one: the stream is refused 401 in JSON and never opened", async t => {
  const s = await game(t);
  assert.deepEqual(await s.refusedStream(null, "role=dm&name=DM"), [401, "application/json", AUTH_REQUIRED]);
  assert.deepEqual(await s.refusedStream("dvtt_session=" + "x".repeat(43), "role=player&name=Brin"), [401, "application/json", AUTH_REQUIRED]);
  const dm = await s.dmLogin();
  await s.req("/api/auth/logout", { cookie: dm, method: "POST" });
  assert.equal((await s.refusedStream(dm, ""))[0], 401);
  // the v1 alias is the same route, checked the same way
  assert.equal((await s.req("/api/v1/events"))[0], 401);
});

test("the role and name come from the session: a player asking to be the DM, with any key or name, is still that player", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  const screen = await s.screen(brin.cookie, "role=dm&name=DM&key=" + encodeURIComponent("lantern and key") + "&guest=1&device=d1");
  assert.deepEqual({ name: screen.hello.you.name, dm: screen.hello.you.dm }, { name: "Brin", dm: false });
  assert.ok(!("doors" in screen.hello.catalog), "a player's catalog");
  const dmScreen = await s.screen(dm, "role=player&name=Somebody");
  assert.deepEqual({ name: dmScreen.hello.you.name, dm: dmScreen.hello.you.dm }, { name: "DM", dm: true });
  assert.ok("doors" in dmScreen.hello.catalog, "the DM's catalog");
});

test("a screen shows its player's own hero only: another player's hero in the address is not taken, nor in a hero switch", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  await s.player(dm, "Rowan");
  assert.equal((await s.act(dm, { type: "sheet", owner: "Brin", sheet: s.sheet("hero-brin1", "Ash") }))[0], 204);
  assert.equal((await s.act(dm, { type: "sheet", owner: "Rowan", sheet: s.sheet("hero-rowan", "Oak") }))[0], 204);
  const watcher = await s.screen(dm);
  const playing = name => (s.users(watcher).find(u => u.name === name) || {}).playing;
  const other = await s.screen(brin.cookie, "hero=hero-rowan");
  await until("Brin is online", () => s.users(watcher).some(u => u.name === "Brin"));
  assert.equal(playing("Brin"), undefined, "Rowan's hero was not taken");
  const [status, body] = await s.act(brin.cookie, { type: "playing", id: "hero-rowan", connection: other.id }, other.id);
  assert.deepEqual([status, body.error.code], [403, "NOT_YOUR_CHARACTER"]);
  await s.screen(brin.cookie, "hero=hero-brin1");
  await until("Brin plays Ash", () => playing("Brin") === "hero-brin1");
});

test("a connection id is no key: another session's connection is nobody's, and does not make a player the DM", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  const dmScreen = await s.screen(dm);
  // Brin sends the DM's connection id with Brin's own cookie
  const [status, body] = await s.act(brin.cookie, { type: "campaignReset" }, dmScreen.id);
  assert.deepEqual([status, body.error.code], [403, "DM_REQUIRED"]);
  assert.equal((await s.req("/api/map-setups/status", { cookie: brin.cookie, headers: { "x-connection": dmScreen.id } }))[0], 403);
  // and a chat line is said under the session's name, whatever the body claims
  await s.act(brin.cookie, { type: "chat", text: "who am i", who: "DM", role: "dm" });
  await until("the line arrives", () => dmScreen.messages.some(m => m.type === "chat" && m.entry.text === "who am i"));
  assert.equal(dmScreen.messages.find(m => m.type === "chat" && m.entry.text === "who am i").entry.who, "Brin");
  // the DM's own connection with the DM's own cookie works
  assert.equal((await s.req("/api/map-setups/status", { cookie: dm, headers: { "x-connection": dmScreen.id } }))[0], 200);
  // the old x-role and x-name headers count for nothing here
  assert.equal((await s.req("/api/map-setups/status", { cookie: brin.cookie, headers: { "x-role": "dm", "x-name": "DM" } }))[0], 403);
});

test("files: the campaign pack and uploads need a session; the DM's secret notes are the DM's; the page itself is open", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  for (const p of ["/", "/app.js", "/style.css", "/api/health", "/api/version"]) assert.equal((await s.req(p))[0], 200, p);
  assert.equal((await s.req(MAP))[0], 401);
  assert.equal((await s.req(MAP, { cookie: brin.cookie }))[0], 200);
  assert.equal((await s.req("/content/Player%20Guide/Start.md", { cookie: brin.cookie }))[0], 200);
  // the campaign's notes are the DM's, wherever they are (a 404, as a file that is not there); rulebooks and monster profiles too
  assert.equal((await s.req("/content/Lairs/Crypt.md", { cookie: brin.cookie }))[0], 404);
  for (const p of ["/books/rules.pdf", "/monster-profiles/x.json"]) assert.equal((await s.req(encodeURI(p), { cookie: brin.cookie }))[0], 403, p);
  assert.match((await s.req("/content/Lairs/Crypt.md", { cookie: dm }))[1], /crypt/i);
  // the sign-in records are never served, by any path
  for (const p of ["/auth.json", "/uploads/../auth.json", "/uploads/..%2fauth.json", "/map-uploads/%2e%2e/auth.json"])
    assert.ok(![200, 304].includes((await s.req(p, { cookie: dm }))[0]), p);
  const secret = await s.req("/content/DM%20Secrets/Plot.md", { cookie: brin.cookie });
  assert.equal(secret[0], 404); assert.ok(!String(secret[1]).includes("butler"));
  assert.match((await s.req("/content/DM%20Secrets/Plot.md", { cookie: dm }))[1], /butler/);
  assert.equal((await s.req("/api/catalog"))[0], 401);
  assert.equal((await s.req("/api/rules-catalog"))[0], 401);
});

test("an ended session closes its open screen, and a reconnect with it is refused", async t => {
  const s = await game(t);
  const dm = await s.dmLogin();
  const brin = await s.player(dm, "Brin");
  const screen = await s.screen(brin.cookie);
  await s.req("/api/auth/logout", { cookie: brin.cookie, method: "POST" });
  await until("the screen is told and closed", () => screen.ended && screen.messages.at(-1).type === "signedOut");
  assert.equal((await s.refusedStream(brin.cookie))[0], 401);
});

// ----- player information isolation, on a copy of the shipped Halloween campaign, in both modes -----
const path = require("node:path");
const HALLOWEEN = path.join(__dirname, "..", "..", "campaigns", "halloween-haunted-mansion");
const LAIR_MAP = /\/content\/Lairs\/images\/(0[1-9]|1\d|20)%20[^"]*/g; // a numbered lair: its door number is in its name
const ESSENCE = n => "/content/Handouts/images/Essences/" + encodeURIComponent(n) + ".webp";
const BANSHEE = "/content/Monsters/images/Banshee%20token.png";
const FILES = { start: MAP, guide: "/content/Player%20Guide/Player's%20Guide.md", cover: "/content/Handouts/Mansion%20Cover.webp",
  essenceNote: "/content/Handouts/Essence.md", monsterList: "/content/Handouts/Monster-List.md", lairNote: "/content/Lairs/04%20Mummy%20Cursed%20Tomb.md",
  lairMap: "/content/Lairs/images/04%20Mummy%20Cursed%20Tomb%20map.jpg", counterplay: "/content/content/counterplay.json",
  scenes: "/content/content/room-scenes.json", candy: "/content/content/candy.json", monster: "/content/Monsters/Banshee.md",
  villain: "/content/Villain/images/Umbraeth,%20Lord%20of%20Shadows.jpg", dread: ESSENCE("Essence of Dread"), fear: ESSENCE("Essence of Fear"), banshee: BANSHEE };
const PLAYER_GETS = ["start", "guide", "cover"];

// One night: two players with a hero each, then the DM awards an Essence, shows a monster, rolls the die and a candy.
// who: { dmScreen, dm and player (how a file request is sent as each: a session cookie, or the DM's content key), act(action)
// as the DM, screens of the two players }
async function night(t, mode) {
  const s = await game(t, { mode, campaign: HALLOWEEN });
  let who;
  if (mode === "protected") {
    const dm = await s.dmLogin(), brin = await s.player(dm, "Brin"), rowan = await s.player(dm, "Rowan");
    const dmScreen = await s.screen(dm, "");
    who = { dmScreen, dm: { cookie: dm }, player: { cookie: brin.cookie }, act: a => s.act(dm, a, dmScreen.id) };
    await who.act({ type: "sheet", owner: "Brin", sheet: s.sheet("hero-brin", "Hero One") });
    await who.act({ type: "sheet", owner: "Rowan", sheet: s.sheet("hero-rowan", "Hero Two") });
    who.one = await s.screen(brin.cookie, ""); who.two = await s.screen(rowan.cookie, "");
  } else {
    const dmScreen = await s.screen(null, "role=dm&name=" + encodeURIComponent("Test DM"));
    const key = dmScreen.hello.you.contentKey;
    assert.match(key, /^[0-9a-f]{64}$/, "trusted-table mode: the DM's screen is told the DM's content key in its hello");
    assert.equal(dmScreen.res.headers["set-cookie"], undefined, "and nothing is put in the browser's cookies");
    who = { dmScreen, dm: { key }, player: {}, act: a => s.act(null, a, dmScreen.id) };
    await who.act({ type: "sheet", owner: "Brin", sheet: s.sheet("hero-brin", "Hero One") });
    await who.act({ type: "sheet", owner: "Rowan", sheet: s.sheet("hero-rowan", "Hero Two") });
    who.one = await s.screen(null, "role=player&name=Brin&hero=hero-brin"); who.two = await s.screen(null, "role=player&name=Rowan&hero=hero-rowan");
    assert.equal(who.one.res.headers["set-cookie"], undefined, "a player's screen is given no cookie");
    assert.equal(who.one.hello.you.contentKey, undefined, "nor the key");
  }
  // a file request: as.key is added to the address as the DM's page adds it (client/content-key.js)
  const get = (file, as = {}) => s.req(as.key ? file + (file.includes("?") ? "&" : "?") + "ck=" + as.key : file, as);
  const status = async (file, as) => (await get(file, as))[0];
  return { s, who, status, get };
}

for (const mode of ["protected", "trusted"]) test(`player information isolation (${mode}): what a player's screen and requests can reach`, async t => {
  const { who, status, get } = await night(t, mode);
  const ok = async (r, what) => { const [st, body] = await r; assert.ok(st === 204 || st === 200, what + ": " + st + " " + JSON.stringify(body)); };
  // the payload: no door table, no monster list (notes, lair links, Essences, profiles), no numbered lair not yet revealed,
  // no Essence name, no note but the Player Guide
  const hello = who.one.hello, cat = hello.catalog;
  assert.ok(!("doors" in cat) && Array.isArray(cat.monsters) && cat.monsters.length === 0, "no door table, no monster list");
  assert.ok(cat.notes.every(n => n.url.startsWith("/content/Player%20Guide/")) && cat.notes.length >= 1, "only the Player Guide");
  assert.ok(cat.tokens.every(x => x.kind === "player"), "only the players' own token pictures");
  assert.deepEqual(who.one.raw.match(LAIR_MAP), null, "no numbered lair's address before it is revealed");
  for (const word of ["Essence of", "Monster-List", "counterplay", "Umbraeth"]) assert.ok(!who.one.raw.includes(word), word);
  assert.ok(who.dmScreen.hello.catalog.doors.length === 20 && who.dmScreen.hello.catalog.monsters.length >= 20, "the DM's catalog is whole");
  // the files: a player gets the start room, the guide and the cover; everything else is a 404, as a file that is not there
  for (const k of Object.keys(FILES)) {
    assert.equal(await status(FILES[k], who.player), PLAYER_GETS.includes(k) ? 200 : 404, "player: " + k);
    assert.equal(await status(FILES[k], who.dm), 200, "DM: " + k);
  }
  assert.equal(await status(FILES.dread + "?role=dm", who.player), 404, "role=dm in the address is no pass");
  assert.equal(await status(FILES.lairNote, { ...who.player, headers: { "x-role": "dm", "x-name": "Test DM" } }), 404, "nor are the old DM headers");
  const [, , dread] = await get(FILES.dread, who.dm);
  assert.equal(dread.headers.get("cache-control"), "private, no-store", "a file not everybody's is not kept by a cache");
  // other games' data: the dashboard's game list and the saved game are the DM's
  if (mode === "protected") for (const p of ["/api/games", "/api/v1/game/state", "/api/v1/game/backups"]) assert.equal(await status(p, who.player), 403, p);
  // the DM awards the Essence of Dread: its card is everybody's, the Essence of Fear still nobody's but the DM's
  await ok(who.act({ type: "essenceAdd", essence: "Essence of Dread", status: "bottled", holder: "hero-brin" }), "essenceAdd");
  assert.equal(await status(FILES.dread, who.player), 200, "an awarded card");
  assert.equal(await status(FILES.fear, who.player), 404, "a card not awarded");
  // the DM shows a Banshee on the board: its pictures are the players' from then on, also once it is hidden again
  await ok(who.act({ type: "add", map: hello.state.map, url: BANSHEE, name: "Banshee", kind: "monster", x: 0.5, y: 0.5, hidden: false }), "add");
  await until("the Banshee is shown", async () => await status(BANSHEE, who.player) === 200);
  assert.equal(await status("/content/Monsters/images/Banshee.webp", who.player), 200, "and its art");
  assert.equal(await status("/content/Monsters/images/Witch%20token.png", who.player), 404, "a creature not shown");
  // the die rolls: the rolled lairs are revealed, every other numbered lair stays hidden
  const revealed = who.one.messages.length;
  await ok(who.act({ type: "expedition" }), "expedition");
  const dest = await until("the DM sees the roll", () => (who.dmScreen.state().expedition || {}).dest);
  await until("the player's catalog is sent again", () => who.one.messages.slice(revealed).some(m => m.type === "catalog"));
  const rolled = new Set(dest.map(x => x.map));
  for (const m of who.dmScreen.hello.catalog.maps.filter(m => /^\d{2} /.test(m.name) && !m.name.startsWith("00 ")))
    assert.equal(await status(m.url, who.player), rolled.has(m.url) ? 200 : 404, m.name);
  const now = who.one.last("catalog").catalog.maps.map(m => m.url).filter(u => LAIR_MAP.test(u) && !(LAIR_MAP.lastIndex = 0));
  assert.deepEqual(new Set(now), rolled, "the player's catalog names exactly the rolled lairs");
  // held candy: each player is told only its own hero's
  await ok(who.act({ type: "candy", heroId: "hero-rowan", d4: 1, d20: 1 }), "candy");
  const two = await until("the candy reaches its holder", () => { const h = ((who.two.state().campaign || {}).heroes || {})["hero-rowan"]; return h && h.held && h.held.length ? h : null; });
  assert.equal(two.held.length, 1);
  const one = (who.one.state().campaign || {}).heroes || {};
  assert.deepEqual(Object.keys(one), ["hero-brin"], "the other player's hero is not in this player's ledger");
  assert.ok(!JSON.stringify(who.one.state()).includes('"held":[{'), "no held candy of anybody else's");
  // the counterplay and lair progress are the DM's
  assert.ok(!("counterplay" in who.one.state()) && !("progress" in who.one.state()), "no counterplay, no progress");
  // a campaign reset forgets what was revealed
  await ok(who.act({ type: "campaignReset" }), "campaignReset");
  await until("the reset reaches the player", async () => await status(FILES.dread, who.player) === 404);
  const shown = (who.dmScreen.state().tokens || []).some(x => x.url === BANSHEE && !x.hidden);
  assert.equal(await status(BANSHEE, who.player), shown ? 200 : 404, "a creature is revealed again only while a token of it is shown");
});

test("trusted-table mode: the DM's content key belongs to the DM's tab, not the browser; an old key stops at a game switch", async t => {
  const { s, who, status } = await night(t, "trusted");
  const key = who.dm.key;
  // a player's tab in the same browser as the DM's sends whatever cookies that browser holds: the DM's tab was given none
  const jar = String(who.dmScreen.res.headers["set-cookie"] || "");
  assert.equal(jar, "");
  assert.equal(await status(FILES.lairNote, { cookie: "dvtt_dm=" + key }), 404, "not even a cookie holding the key");
  assert.equal(await status(FILES.lairNote, who.player), 404, "a player stays a player");
  assert.equal(await status(FILES.lairNote, { key }), 200, "the DM's key works");
  for (const bad of ["0".repeat(64), key.slice(0, 63), key.toUpperCase(), ""])
    assert.equal(await status(FILES.lairNote + "?ck=" + bad), 404, "a wrong key: " + bad.length);
  // a reconnect of the DM's screen is told the same key; the server's own restored hello too
  assert.equal((await s.screen(null, "role=dm&name=" + encodeURIComponent("Test DM"))).hello.you.contentKey, key);
  // the DM starts another game: every screen is closed, the old key no longer opens anything
  const [, lib] = await s.req("/api/library/campaigns");
  const [st, started] = await s.req("/api/games", { method: "POST", body: { campaign: lib[0].ref, name: "Second table" } });
  assert.equal(st, 201, JSON.stringify(started));
  await until("the old screens are told", () => who.dmScreen.last("gameChanged"));
  assert.equal(await status(FILES.lairNote, { key }), 404, "a stale key fails after a game switch");
  const dm2 = await s.screen(null, "role=dm&name=" + encodeURIComponent("Test DM") + "&gamekey=" + encodeURIComponent(started.dmKey));
  const fresh = dm2.hello.you.contentKey;
  assert.ok(dm2.hello.you.dm && /^[0-9a-f]{64}$/.test(fresh) && fresh !== key, "the new game's DM is told the new game's key");
  assert.equal(await status(FILES.lairNote, { key: fresh }), 200);
});
