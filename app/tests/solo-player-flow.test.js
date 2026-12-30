// Run from repository root: node --test app/tests/solo-player-flow.test.js
// A young player alone, with no DM: the next step is never hidden. Things and ways out carry their names on the map, one
// press walks the hero there round the walls, something to work keeps its card open with its progress, a friend's card keeps
// Attack out of the way, and what a screen pops up comes one at a time.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const Interact = require("../client/interact");
const Fight = require("../client/fight");
const { HALL, serve, sheet } = require("./darkness-kit");
const { actionHeaders, fetchTimed } = require("./server-test-kit");
const client = name => fs.readFileSync(path.join(__dirname, "..", "client", name), "utf8");

async function game(t, env, more = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-solo-")), data = path.join(root, "data"), content = path.join(root, "content");
  fs.mkdirSync(data);
  fs.mkdirSync(path.join(content, "Lairs", "images"), { recursive: true });
  fs.mkdirSync(path.join(content, "content"));
  const png = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png); png.writeUInt32BE(13, 8); png.write("IHDR", 12, "ascii"); png.writeUInt32BE(1000, 16); png.writeUInt32BE(1000, 20);
  for (const name of ["00 Start", "01 Other"]) fs.writeFileSync(path.join(content, "Lairs", "images", name + " map.png"), png);
  fs.writeFileSync(path.join(content, "content", "room-materials.json"), JSON.stringify({ version: 1, rooms: {}, itemCards: { "Village Map": { text: "Roads of the village." } } }));
  // squares of 50 px: the hero starts on column 5, row 11; the map lies far off on column 15, row 3; the way out is the east edge
  fs.writeFileSync(path.join(content, "content", "map-things.json"), JSON.stringify({ version: 1,
    maps: { "00 Start": [{ item: "Village Map", col: 15, row: 3 }, ...(more.things || [])] }, ...(more.guardians ? { guardians: more.guardians } : {}),
    npcs: { "Old Panel": { about: "Two old jobs wait here.", choices: [
      { key: "clear", label: "Clear the path", tell: "The path is clear.", marks: "job-clear", before: "job-clear" },
      { key: "thaw", label: "Thaw the basin", tell: "The water moves again.", marks: "job-thaw", before: "job-thaw" }] } } }));
  // one roll the room recommends by name ("ask"), with its own words for the players ("say"), and one clue with neither
  fs.writeFileSync(path.join(content, "content", "room-checks.json"), JSON.stringify({ version: 1, rooms: { "00 Start": [
    { label: "Road sign", kind: "check", ability: "wis", skills: ["Medicine"], dc: 1, trigger: "A hero reads the sign", success: "Links the sign to that influence", failure: "Nothing", ask: "Look at the road sign", say: "Burn marks! A fire elf is near." },
    // (a second clue of the same skill, about something else: a roll offered by name does not settle it)
    { label: "Herb shelf", kind: "check", ability: "wis", skills: ["Medicine"], dc: 1, trigger: "A hero looks at the herbs", success: "Herbs", failure: "Nothing", say: "Dried herbs hang here." },
    { label: "Old stones", kind: "check", ability: "int", skills: ["History"], dc: 30, trigger: "A hero studies the stones", success: "The stones are old", failure: "Nothing" }] } }));
  fs.writeFileSync(path.join(content, "content", "map-exits.json"), JSON.stringify({ version: 1, exits: [
    { map: "00 Start", name: "East gate", area: [0.95, 0.4, 1, 0.6], to: "01 Other" }] }));
  const f = await serve(t, { root, data, content, env });
  f.watcher = await f.screen("dm", "Test DM");
  f.token = name => f.watcher.state().tokens.find(k => k.name === name);
  await f.dm({ type: "grid", url: HALL, cols: 20 });
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.sync(f.watcher);
  await f.dm({ type: "move", id: f.token("Hero A").id, x: 0.225, y: 0.525 });
  await f.dm({ type: "add", kind: "npc", name: "Old Panel", map: HALL, x: 0.225, y: 0.875 });
  f.one = await f.screen("player", "Player One", "hero-00a");
  await f.sync(f.one, f.watcher);
  f.ask = async a => {
    const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: f.one.id, ...a }) });
    return r.status === 200 ? r.json() : {};
  };
  f.hero = () => f.one.state().tokens.find(k => k.sheetId === "hero-00a");
  return f;
}

test("a thing is named from afar, and one press walks the hero to it", async t => {
  const f = await game(t);
  const far = f.one.state().playerThings.markers[0];
  assert.deepEqual([far.name, far.tokenId], ["Village Map", undefined], "named, not yet in reach");
  const walked = await f.ask({ type: "move", id: f.hero().id, x: far.x, y: far.y, walk: true, near: true });
  assert.equal(walked.arrived, true);
  await f.sync(f.one);
  const near = (await f.ask({ type: "playerDoorMarkers" })).playerThings.markers[0];
  assert.ok(near.tokenId, "the hero stands next to it now");
  const at = f.hero();
  assert.ok(Math.abs(at.x - far.x) <= 0.051 && Math.abs(at.y - far.y) <= 0.051 && (at.x !== far.x || at.y !== far.y), "beside it, not on it");
  assert.equal((await f.ask({ type: "thingLook", map: HALL, handle: near.handle, tokenId: near.tokenId })).thing.name, "Village Map");
});

test("the ways out are named travel points; leaving past something to take is said once, then the hero goes", async t => {
  const f = await game(t, { AUTO_DM_IDLE_MS: "300" });
  await new Promise(r => setTimeout(r, 600)); // (the reminder is for a table with no DM: the DM here has gone quiet)
  const exits = f.one.state().playerExits;
  assert.equal(exits.map, HALL);
  assert.deepEqual(exits.exits.map(e => [e.name, e.to, e.shut]), [["East gate", "01 Other", undefined]]);
  const gate = exits.exits[0];
  assert.match(Interact.exitText(gate), /^East gate\. This is the way to 01 Other\.$/);
  assert.equal(f.watcher.state().playerExits, undefined, "the DM's screen has Show exits instead");
  const first = await f.ask({ type: "move", id: f.hero().id, x: gate.x, y: gate.y, walk: true });
  assert.match(first.message, /^Wait! The Village Map is still here\./);
  assert.equal(first.left.name, "Village Map");
  await f.sync(f.one);
  assert.equal(f.hero().map, HALL, "still here");
  const second = await f.ask({ type: "move", id: f.hero().id, x: gate.x, y: gate.y, walk: true });
  assert.equal(second.went, "hero-00a", "the second time the hero leaves without it");
  await f.sync(f.one);
  assert.notEqual(f.hero().map, HALL);
});

test("something to work keeps its card: each job says what happened and how far the work is, with nothing opened over it", async t => {
  const f = await game(t);
  const panel = f.token("Old Panel");
  await f.ask({ type: "move", id: f.hero().id, x: panel.x, y: panel.y, walk: true, near: true });
  await f.sync(f.one);
  const card = (await f.ask({ type: "npcCard", npcId: panel.id })).npc;
  assert.deepEqual([card.near, card.object, card.attack, card.progress], [true, true, undefined, { done: 0, of: 2 }]);
  assert.deepEqual(card.options.map(o => o.label), ["Clear the path", "Thaw the basin"]);
  const did = await f.ask({ type: "npcDo", npcId: panel.id, key: "story:clear" });
  assert.deepEqual(did, { stay: true, said: "The path is clear." });
  await f.sync(f.one);
  const after = (await f.ask({ type: "npcCard", npcId: panel.id })).npc;
  assert.deepEqual(after.progress, { done: 1, of: 2 });
  assert.deepEqual(after.options.map(o => o.label), ["Thaw the basin"], "the next job is the one left");
  assert.deepEqual((f.one.state().granted || []).filter(g => g.kind === "said"), [], "no second message is queued behind the card");
  assert.ok(f.one.messages.some(m => m.type === "chat" && /Hero A at the Old Panel: Clear the path\. The path is clear\./.test(m.entry.text)), "everybody reads it in the chat");
  await f.ask({ type: "npcDo", npcId: panel.id, key: "story:thaw" });
  assert.deepEqual((await f.ask({ type: "npcCard", npcId: panel.id })).npc.progress, { done: 2, of: 2 });
  assert.equal(Interact.progressText({ done: 1, of: 3 }), "1 of 3 done");
  assert.equal(Interact.progressText({ done: 3, of: 3 }), "All 3 done! Well done.");
  assert.equal(Interact.progressText({ done: 0, of: 1 }), "");
});

test("the choice that moves the story on is never behind More, and a friend's Attack is", () => {
  const options = ["story:ask-2", "story:ask-1", "story:ask-0", "story:rest", "skill:Insight", "talk"].map(key => ({ key })).concat({ key: "story:no-more", label: "I'm ready to go", ready: true });
  const few = Interact.fewFirst(options);
  assert.deepEqual(few.first.map(o => o.key), ["story:ask-2", "story:ask-1", "story:no-more", "talk", "skill:Insight"]);
  assert.ok(!few.more.some(o => o.ready));
  const source = client("interact.js");
  assert.match(source, /aside = n\.attack && n\.friendly && n\.near/);
  assert.match(source, /\(aside \? "" : attackHtml\)/, "not beside the main choices");
  assert.match(source, /npc-rest" hidden>\$\{few\.more\.map\(choiceHtml\)\.join\(""\)\}\$\{aside \? attackHtml : ""\}/, "last, behind More");
});

test("a monster out of reach has one button that walks the hero up to it", () => {
  const far = { name: "Elf", kind: "monster", picture: "", choices: [{ key: "atk:0", group: "attack", label: "Attack with Longsword", off: "Too far away. Move closer first." }] };
  assert.match(Fight.cardHtml(far, "", false), /data-fight="walk">Walk next to it<\/button>/);
  assert.doesNotMatch(Fight.cardHtml({ ...far, choices: [{ key: "atk:0", group: "attack", label: "Attack with Longsword" }] }, "", false), /data-fight="walk"/, "in reach: only the attack");
  assert.doesNotMatch(Fight.cardHtml({ ...far, kind: "friend" }, "", false), /data-fight="walk"/);
  assert.match(client("fight.js"), /ask\(\{ type: "move", id: own\.id, x: target\.x, y: target\.y, walk: true, near: true \}\)/);
});

test("starting a campaign says it is working and takes one press", () => {
  const app = client("app.js");
  const words = new Function(/const startWords = [^\n]+/.exec(app)[0] + "\nreturn startWords;")();
  assert.match(words("Winter Wonderland", 0), /^Getting Winter Wonderland ready\. One click is enough\. This can take a little while\.$/);
  assert.notEqual(words("x", 1), words("x", 2), "the line keeps moving");
  assert.match(words("x", 12), /Still working/);
  assert.match(app, /for \(const b of buttons\) \{ b\.disabled = true;/, "every campaign button is switched off while one starts");
  assert.match(app, /if \(b && !b\.disabled\) start\(b\.dataset\.ref, b\.textContent\)/);
  assert.match(app, /if \(busy\) return; busy = true;/);
});

test("a player with no hero is shown the hero chooser; pop-ups come one at a time; a turn that is over takes its words with it", () => {
  const app = client("app.js"), player = client("player.js"), given = client("given.js"), html = client("index.html"), css = client("style.css");
  assert.match(app, /if \(!isDM\(\) && !playing\(\)\) \{ showTab\("party"\); if \(phone\(\)\) drawer\(true\); else menuOpen\(true\); \}/, "My hero, whatever tab was open last");
  assert.match(html, /<div id="heroAsk" class="player-only" role="dialog" aria-label="Who is your hero\?" hidden><\/div>/);
  assert.match(player, /const show = !isDM\(\) && !playing\(\) && !heroAskShut && cards !== null;/);
  // the story card is a pop-up of its own, outside the side panel (which a phone folds away)
  assert.ok(html.indexOf('<section id="tellCard"') > html.indexOf("</aside>\n</div>\n<div id=\"menu\""), "the card is not inside the side panel");
  assert.match(css, /#tellCard, #heroAsk, #exitCard \{ position: fixed; left: 50%; top: 50%;/);
  assert.match(css, /body\.telling #fightAsk\.soft, body\.choosing-hero #fightAsk\.soft, body\.choosing-hero #tellCard \{ display: none; \}/);
  assert.match(given, /const reading = !!\(\$\("#reader"\) && \$\("#reader"\)\.open\) \|\| !!\(typeof document\.querySelector === "function" && document\.querySelector\("dialog\[open\]"\)\);/);
  assert.match(given, /if \(told && Date\.now\(\) - \(closedAt\.get\(told\.id\) \|\| 0\) < 5000\) return;/, "a card just closed is not opened again over the screen");
  // "What would you like to do?" is the soft one: it waits behind a story card
  assert.equal(Fight.askParts({ fightAsk: { explore: { id: "e", text: "What would you like to do?", options: [] } } }, false, "/m")[0].soft, true);
  assert.match(client("fight.js"), /\(parts\.length && parts\.every\(p => p\.soft\) \? " soft" : ""\)/);
  assert.match(player, /function clearTurnToast\(\) \{ if \(!toast\.turn\) return;/);
  assert.match(player, /if \(!fresh && !cues\.some\(c => !c\.request && !c\.sent && !c\.ask\)\) clearTurnToast\(\);/);
  // where the hero is and the next step, above the map
  assert.match(html, /<div id="whereNow" class="player-only" hidden><span id="whereName"><\/span><button id="nextStep" type="button" aria-label="What to do next" hidden><\/button><\/div>/);
  assert.match(given, /"You are in: " \+ name/);
});

test("travelling with no DM: a hero who says nothing comes along, one who stays is offered Join your party", async t => {
  const f = await game(t, { AUTO_STEP_MS: "100", AUTO_ANSWER_MS: "1500", AUTO_DM_IDLE_MS: "500" });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B") });
  await f.dm({ type: "sheet", owner: "Player Three", sheet: sheet("hero-00c", "Hero C") });
  await f.sync(f.watcher);
  for (const [name, y] of [["Hero B", 0.575], ["Hero C", 0.625]]) await f.dm({ type: "move", id: f.token(name).id, x: 0.225, y });
  const two = await f.screen("player", "Player Two", "hero-00b"), three = await f.screen("player", "Player Three", "hero-00c");
  const as = async (c, name, a) => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", name), body: JSON.stringify({ who: name, role: "player", connection: c.id, ...a }) }); return r.status === 200 ? r.json() : {}; };
  f.watcher.res.destroy(); // the DM's screen goes: the table runs itself
  await new Promise(r => setTimeout(r, 1500));
  const gate = f.one.state().playerExits.exits[0];
  let out = await f.ask({ type: "move", id: f.hero().id, x: gate.x, y: gate.y, walk: true });
  if (out.left) out = await f.ask({ type: "move", id: f.hero().id, x: gate.x, y: gate.y, walk: true });
  for (let i = 0; i < 40 && !(f.one.state().fightAsk || {}).exit; i++) await new Promise(r => setTimeout(r, 100));
  const how = f.one.state().fightAsk.exit;
  if (how.options.some(o => o.key === "ask")) await f.ask({ type: "exitAnswer", id: how.id, key: "ask" });
  for (let i = 0; i < 40 && !(three.state().fightAsk || {}).exit; i++) await new Promise(r => setTimeout(r, 100));
  const where = name => (three.state().sheets.find(k => k.name === name).room || HALL);
  // Hero C stays; Hero B says nothing at all; the leader goes
  assert.equal((await as(three, "Player Three", { type: "exitAnswer", id: three.state().fightAsk.exit.id, key: "stay" })).message, "You stay here.");
  for (let i = 0; i < 80 && where("Hero A") === HALL; i++) await new Promise(r => setTimeout(r, 100));
  assert.notEqual(where("Hero A"), HALL);
  assert.equal(where("Hero B"), where("Hero A"), "the one who said nothing came along");
  assert.equal(where("Hero C"), HALL, "the one who chose to stay stayed");
  for (let i = 0; i < 40 && !/^rejoin:/.test(((three.state().fightAsk || {}).exit || {}).id || ""); i++) await new Promise(r => setTimeout(r, 100));
  const again = three.state().fightAsk.exit;
  assert.deepEqual([again.text, again.options.map(o => o.label)], ["Your party is in 01 Other.", ["Join your party", "Stay here"]]);
  assert.equal((await as(three, "Player Three", { type: "exitAnswer", id: again.id, key: "rejoin" })).message, "You are with your party again.");
  await new Promise(r => setTimeout(r, 500));
  assert.equal(where("Hero C"), where("Hero A"));
});

test("Winter Wonderland with no DM: the next step is never empty; on the roads the places are offered by name and one press takes the group in", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-solo-ww-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: path.join(__dirname, "..", "..", "campaigns", "winter-wonderland"), env: { AUTO_STEP_MS: "100", AUTO_DM_IDLE_MS: "400", AUTO_TURN_MS: "600000" } });
  const dm = await f.screen("dm", "Test DM"), url = name => dm.hello.catalog.maps.find(m => m.name === name).url;
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B") });
  for (const id of ["hero-00a", "hero-00b"]) await f.dm({ type: "room", id, url: url("29 Central Convergence") });
  await f.sync(dm);
  for (const k of dm.state().tokens.filter(k => k.map === url("29 Central Convergence") && !k.sheetId)) await f.dm({ type: "remove", id: k.id }); // (the crossing is quiet)
  await f.dm({ type: "initEnd", map: url("29 Central Convergence") });
  await f.sync(dm);
  const one = await f.screen("player", "Player One", "hero-00a"), two = await f.screen("player", "Player Two", "hero-00b");
  const as = async (c, a) => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", c.name), body: JSON.stringify({ who: c.name, role: "player", connection: c.id, ...a }) }); return r.status === 200 ? r.json() : {}; };
  const until = async (what, test) => { for (let i = 0; i < 100; i++) { if (test()) return; await new Promise(r => setTimeout(r, 100)); } assert.fail("did not happen: " + what); };
  dm.res.destroy(); await new Promise(r => setTimeout(r, 1500)); // the DM has gone: the table runs itself
  const me = one.state().tokens.find(k => k.sheetId === "hero-00a");
  await as(one, { type: "move", id: me.id, x: me.x, y: me.y }); // (anything that happens sends the screens their state again)
  await until("the places are offered", () => /^places:/.test(((one.state().fightAsk || {}).exit || {}).id || "")).catch(e => { throw Error(e.message + JSON.stringify([one.state().fightAsk, one.state().storyNow, one.state().selfRun, one.state().sheets.map(s => s.room)])); });
  const offer = one.state().fightAsk.exit;
  assert.equal(offer.text, "Pick a place to visit.");
  assert.deepEqual(offer.options.map(o => o.label), ["Sanctum of the First Star", "Archives of Eternal Winter", "Hall of Silent Bells", "House of the Hearth", "Grand Workshop", "Starlit Reindeer Barn", "Stay here"]);
  assert.equal(one.state().storyNow, "Pick a place to visit. You have 0 of the 5 things you need.");
  assert.equal(one.state().selfRun, true);
  // not now: the offer goes, and the line above the map brings it back
  assert.match((await as(one, { type: "exitAnswer", id: offer.id, key: "later" })).message, /^You stay here\./);
  await until("the offer is put away", () => !((one.state().fightAsk || {}).exit));
  await as(one, { type: "exitAnswer", id: offer.id, key: "open" });
  await until("the offer is back", () => /^places:/.test(((one.state().fightAsk || {}).exit || {}).id || ""));
  // a friend is down on this map: the place button does not leave them behind without a word (a DM puts the friend down
  // and heals them again; in between the table runs itself)
  await f.dm({ type: "sheetHp", id: "hero-00b", mode: "damage", amount: 20 });
  let told = {};
  for (let i = 0; i < 60 && !/is down/.test(told.message || "") && !told.went; i++) { await new Promise(r => setTimeout(r, 50)); told = await as(one, { type: "exitAnswer", id: offer.id, key: "bells" }); }
  assert.deepEqual(told, { message: "Hero B is down. Help them up first." });
  assert.equal(one.state().sheets.find(s => s.id === "hero-00a").room, url("29 Central Convergence"), "nobody has gone");
  await f.dm({ type: "sheetHp", id: "hero-00b", mode: "heal", amount: 20 });
  await new Promise(r => setTimeout(r, 1200));
  await as(one, { type: "exitAnswer", id: offer.id, key: "open" });
  await until("the offer is there again", () => /^places:/.test(((one.state().fightAsk || {}).exit || {}).id || ""));
  // one press: the journey's road roll is made as for a group that walks. The first road always has something on it, so
  // both heroes land on a road into the Hall with it; when the road is clear, one button takes them on.
  assert.equal((await as(one, { type: "exitAnswer", id: offer.id, key: "bells" })).went, "hero-00a");
  const hall = url("11 Hall of Silent Bells"), room = (c, id) => c.state().sheets.find(s => s.id === id).room;
  await until("both are on a road", () => ["hero-00a", "hero-00b"].every(id => /Route/.test(decodeURI(room(two, id) || ""))) && room(two, "hero-00a") === room(two, "hero-00b"));
  const road = room(two, "hero-00a");
  await until("the road's step, or its fight", () => one.state().storyNow === "Monsters are on the road! Tap one to fight." || Object.keys(one.state().init || {}).includes(road));
  assert.ok(!/^onward:/.test(((one.state().fightAsk || {}).exit || {}).id || ""), "not before the road is clear");
  // (the monsters are taken away by a DM who looks in and leaves again: the fight itself is another test's)
  const back = await f.screen("dm", "Test DM");
  for (const k of back.state().tokens.filter(k => k.map === road && !k.sheetId)) await f.dm({ type: "remove", id: k.id });
  // one the players cannot see or tap stays on the road: it does not keep the road shut
  await f.dm({ type: "add", kind: "monster", name: "Hidden Watcher", map: road, x: 0.5, y: 0.5, hidden: true });
  await f.dm({ type: "initEnd", map: road });
  await f.sync(back);
  // (the DM keeps it for the story: one only hidden would come out by itself once the DM has gone)
  await f.dm({ type: "update", id: back.state().tokens.find(k => k.map === road && k.name === "Hidden Watcher").id, story: true });
  await f.sync(back);
  assert.ok(back.state().tokens.some(k => k.map === road && k.name === "Hidden Watcher" && k.hidden), "a hidden monster is on the road");
  back.res.destroy(); await new Promise(r => setTimeout(r, 1500));
  const me1 = one.state().tokens.find(k => k.sheetId === "hero-00a");
  await as(one, { type: "move", id: me1.id, x: me1.x, y: me1.y });
  // (when the fight had begun before the monsters were taken away, "Rest now?" is asked first, in the same place)
  await until("keep going is offered", () => {
    const x = (one.state().fightAsk || {}).exit;
    if (x && x.options.some(o => o.key === "rest")) as(one, { type: "exitAnswer", id: x.id, key: "later" }).catch(() => {});
    return /^onward:/.test((x || {}).id || "");
  }).catch(e => { throw Error(e.message + JSON.stringify([one.state().fightAsk, one.state().storyNow, one.state().selfRun, Object.keys(one.state().init || {}), one.state().tokens.map(k => [k.name, k.hp, k.kind])])); });
  const on = one.state().fightAsk.exit;
  assert.deepEqual([on.text, on.options.map(o => o.label)], ["The road is clear!", ["Keep going to Hall of Silent Bells", "Stay here"]]);
  // the campaign warns before the Hall's hard fight, once: this is the moment, with the road behind them
  assert.equal((await as(one, { type: "exitAnswer", id: on.id, key: "go" })).message, "A hard fight comes next. Are you ready?");
  await until("the warning", () => /^A hard fight waits in the Hall of Silent Bells\./.test(((one.state().fightAsk || {}).exit || {}).text || ""));
  const warned = one.state().fightAsk.exit;
  assert.deepEqual(warned.options.map(o => o.label), ["Go on", "Not yet"], "a road is no place to rest");
  assert.equal((await as(one, { type: "exitAnswer", id: warned.id, key: "go" })).went, "hero-00a");
  await until("both are in the Hall", () => ["hero-00a", "hero-00b"].every(id => room(two, id) === hall));
  // the Hall's own next step (when what waits in the Hall starts a fight at once, the fight's own prompts come first)
  await until("the Hall's next step", () => two.state().storyNow === "Ring the Ceremonial Bells in the right order." || Object.keys(two.state().init || {}).includes(hall)).catch(e => { throw Error(e.message + JSON.stringify([two.state().storyNow, two.state().fightAsk])); });
  assert.equal((one.state().fightAsk || {}).exit, undefined, "no places inside a building");
  // the whole-village picture is a place to pick from, too: nobody has to find a door square on it
  await new Promise(r => setTimeout(r, 300));
  const village = url("01 Winter Wonderland Village");
  const again = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "dm", "Test DM"), body: JSON.stringify({ who: "Test DM", role: "dm", type: "room", id: "hero-00a", url: village }) });
  assert.ok(again.status === 204 || again.status === 200);
  await new Promise(r => setTimeout(r, 1200));
  const me2 = one.state().tokens.find(k => k.sheetId === "hero-00a");
  await as(one, { type: "move", id: me2.id, x: me2.x, y: me2.y });
  await until("the places are offered in the village", () => /^places:/.test(((one.state().fightAsk || {}).exit || {}).id || ""));
  assert.ok(one.state().fightAsk.exit.options.some(o => o.label === "Hall of Silent Bells"));
  // a second journey to the same place: a road into it was walked before this game, so no road is rolled again and the
  // hero is in the Hall at once (one road fight for a place, not one for every visit)
  const roadsSeen = new Set();
  const watch = setInterval(() => { const r = decodeURI(room(one, "hero-00a") || ""); if (/Route/.test(r)) roadsSeen.add(r); }, 20);
  assert.equal((await as(one, { type: "exitAnswer", id: one.state().fightAsk.exit.id, key: "bells" })).went, "hero-00a");
  await until("the hero is in the Hall again", () => room(one, "hero-00a") === hall);
  clearInterval(watch);
  assert.deepEqual([...roadsSeen], [], "by no road");
  // the ending's words send the group far away ("go back to Eldrivar... in the Sanctum of the First Star"): one button, and a
  // press takes the hero and the friend on the same map there
  assert.equal(one.state().storyGo, undefined, "nothing to go back for yet");
  const relics = ["Star of Hope", "Bell of Joy", "Lantern of Warmth", "Gift of Generosity", "Heart of Love"];
  const dm2 = await f.screen("dm", "Test DM");
  for (const name of relics) {
    await f.dm({ type: "partyLoot", op: "add", name, qty: 1 });
    await f.sync(dm2);
    await f.dm({ type: "partyTake", id: dm2.state().party.items.find(x => x.name === name).id, sheetId: "hero-00a" });
  }
  // (the Hall is made quiet: while a fight is on, the button waits)
  for (const k of dm2.state().tokens.filter(k => k.map === hall && !k.sheetId && k.kind !== "npc")) await f.dm({ type: "remove", id: k.id });
  await f.dm({ type: "initEnd", map: hall });
  dm2.res.destroy(); await new Promise(r => setTimeout(r, 1500));
  await as(one, { type: "move", id: one.state().tokens.find(k => k.sheetId === "hero-00a").id, x: 0.5, y: 0.5 });
  await until("the way back is one button", () => one.state().storyGo === "Go back to Eldrivar").catch(e => { throw Error(e.message + ": " + JSON.stringify([one.state().storyNow, one.state().storyGo, Object.keys(one.state().init || {}), room(one, "hero-00a")])); });
  // (the line follows the party: in a room with a step of its own, that step is said, not the ending's far-off words)
  assert.equal(one.state().storyNow, "Ring the Ceremonial Bells in the right order.");
  assert.equal((await as(one, { type: "storyGo" })).went, "hero-00a");
  await until("the hero is in the Sanctum", () => room(one, "hero-00a") === url("00 Sanctum of the First Star"));
  await until("the button is gone there", () => one.state().storyGo === undefined);
  // in the ending's own room the line is the ending's: not the room's old step, and not something that still lies there to take
  const things = (await as(one, { type: "playerDoorMarkers" })).playerThings.markers.map(m => m.name);
  assert.ok(things.includes("Village Map"), "something to take still lies in the room: " + JSON.stringify(things));
  const ending = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "campaigns", "winter-wonderland", "content", "map-things.json"), "utf8")).ending.steps.map(s => s.next);
  await as(one, { type: "move", id: one.state().tokens.find(k => k.sheetId === "hero-00a").id, x: 0.5, y: 0.6 });
  await until("the line is the ending's own", () => ending.includes(one.state().storyNow)).catch(e => { throw Error(e.message + ": " + JSON.stringify(one.state().storyNow)); });
});

test("Winter Wonderland with no DM: every relic room and the Crown say what to do; in the Barn the three jobs lead on to the guardian", async t => {
  const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
  const story = JSON.parse(fs.readFileSync(path.join(pack, "content", "map-things.json"), "utf8")).story;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-solo-rooms-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: { AUTO_STEP_MS: "100", AUTO_DM_IDLE_MS: "300", AUTO_TURN_MS: "600000" } });
  let dm = await f.screen("dm", "Test DM"); const url = name => dm.hello.catalog.maps.find(m => m.name === name).url;
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.dm({ type: "autoFight", on: false }); // (what to do is asked here, not who wins)
  await f.sync(dm);
  const one = await f.screen("player", "Player One", "hero-00a");
  const as = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); return r.status === 200 ? r.json() : {}; };
  const until = async (what, test) => { for (let i = 0; i < 80; i++) { if (test()) return; await new Promise(r => setTimeout(r, 100)); } assert.fail("did not happen: " + what + " | " + JSON.stringify([one.state().storyNow, (one.state().fightAsk || {}).explore?.text])); };
  const me = () => one.state().tokens.find(k => k.sheetId === "hero-00a");
  const nudge = () => as({ type: "move", id: me().id, x: me().x, y: me().y });
  const rooms = ["11 Hall of Silent Bells", "12 House of the Hearth", "13 Grand Workshop", "14 Starlit Reindeer Barn", "16 Crown of Eternal Frost - Entrance", "17 Crown of Eternal Frost - Interior"];
  for (const name of rooms) {
    await f.dm({ type: "room", id: "hero-00a", url: url(name) });
    await f.sync(dm);
    if (name === "14 Starlit Reindeer Barn") { // (what a game started from the library has there: the panel and the guardian)
      const at = dm.state().tokens.find(k => k.sheetId === "hero-00a");
      await f.dm({ type: "add", map: url(name), url: "", name: "Caretaker Panel", kind: "npc", x: at.x, y: Math.max(0.05, at.y - 0.12) });
      await f.dm({ type: "add", map: url(name), url: "", name: "Crysalith, the Heartless", kind: "villain", x: Math.min(0.95, at.x + 0.2), y: at.y, hpMax: 140 });
    }
    await f.sync(dm); dm.res.destroy(); await new Promise(r => setTimeout(r, 900));
    // (where several doors wait on one map, the door that is the way out speaks first)
    const says = story.filter(st => st.lock && st.lock.map === name).map(st => st.lock.needs[0].say);
    await nudge();
    await until(name + ": " + says.join(" / "), () => says.includes(one.state().storyNow));
    const say = one.state().storyNow;
    const first = (one.state().fightAsk || {}).explore;
    if (first) assert.ok(first.text.includes("What to do here: " + say), name + ": the arrival pop-up says it too");
    if (name !== "14 Starlit Reindeer Barn") { dm = await f.screen("dm", "Test DM"); continue; }
    // the Barn: three jobs at the Caretaker Panel on one card, then the guardian is the next step
    const panel = one.state().tokens.find(k => k.name === "Caretaker Panel");
    assert.ok(panel, "the panel is on the map");
    assert.equal((await as({ type: "move", id: me().id, x: panel.x, y: panel.y, walk: true, near: true })).arrived, true, "the hero walks to the panel");
    await nudge();
    let card = (await as({ type: "npcCard", npcId: panel.id })).npc;
    assert.deepEqual([card.near, card.object, card.progress], [true, true, { done: 0, of: 3 }]);
    for (const [i, key] of ["shelter", "basin", "calm"].entries()) {
      const did = await as({ type: "npcDo", npcId: panel.id, key: "story:" + key });
      assert.equal(did.stay, true, key + ": the card stays");
      card = (await as({ type: "npcCard", npcId: panel.id })).npc;
      assert.deepEqual(card.progress, { done: i + 1, of: 3 });
    }
    assert.deepEqual((one.state().granted || []).filter(g => g.kind === "said"), [], "no message is queued over the map");
    await nudge();
    await until("the guardian is next", () => /^Now face Crysalith, the Heartless\. Tap it to fight!$/.test(one.state().storyNow || ""));
    dm = await f.screen("dm", "Test DM");
  }
});

test("a roll the room recommends is offered by name with a Roll line, and the answer says whether it worked, in the players' words", async t => {
  const Guided = require("../engine/guided-exploration.js");
  const rows = [{ label: "Road sign", kind: "check", skills: ["Perception"], dc: 10, ask: "Look at the road sign" }, { label: "Stones", kind: "check", skills: ["History"], dc: 10 }, { label: "Lever", kind: "check", search: false, skills: ["Athletics"], dc: 10, ask: "Pull the lever" }];
  const ctx = { room: "R", done: {}, heroId: "h", nums: Guided.numbers(3) };
  assert.deepEqual(Guided.named(rows, ctx).map(c => c.label), ["Road sign"], "only a clue with a name for the players, that a search may settle");
  assert.deepEqual(Guided.named(rows, { ...ctx, done: { "R|Road sign": { tried: ["h"] } } }), [], "tried once by this hero");
  assert.deepEqual(Guided.named(rows, { ...ctx, done: { "R|Road sign": { tried: ["x"], by: "x" } } }), [], "found by the group");
  // at a table with no DM
  const f = await game(t, { AUTO_STEP_MS: "100", AUTO_DM_IDLE_MS: "300" });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B") }); // a friend in the same room
  const two = await f.screen("player", "Player Two", "hero-00b");
  f.watcher.res.destroy(); await new Promise(r => setTimeout(r, 1500));
  const me = f.hero();
  await f.ask({ type: "fightDo", connection: f.one.id, targetId: me.id, key: "trick:explore" });
  await f.ask({ type: "move", id: me.id, x: me.x, y: me.y });
  for (let i = 0; i < 50 && !(f.one.state().fightAsk || {}).explore; i++) await new Promise(r => setTimeout(r, 100));
  const offer = f.one.state().fightAsk.explore;
  assert.deepEqual(offer.options[0], { key: "named:0", label: "Look at the road sign", sub: "Roll Medicine +0", pick: true });
  assert.ok(offer.options.length <= 6 && offer.options.at(-1).key === "close");
  assert.ok(!JSON.stringify(offer).includes("Road sign"), "the clue's own label is not sent to the screen");
  // the find is one card in the middle of the screen (not also a pop-up line, nor a block inside the list)
  // a key that names no clue of the room is refused in plain words
  assert.deepEqual(await f.ask({ type: "exploreDo", connection: f.one.id, id: offer.id, key: "named:-1" }), { message: "You cannot do that now." });
  assert.deepEqual(await f.ask({ type: "exploreDo", connection: f.one.id, id: offer.id, key: "named:99" }), { message: "You cannot do that now." });
  assert.deepEqual(await f.ask({ type: "exploreDo", connection: f.one.id, id: offer.id, key: "named:0" }), { found: 1 });
  await f.sync(f.one);
  const card = (f.one.state().granted || []).filter(g => g.kind === "said");
  assert.equal(card.length, 1);
  assert.match(card[0].name, /^You rolled \d+ for Medicine\. Success!$/);
  assert.equal(card[0].words, "Burn marks! A fire elf is near.");
  assert.equal(card[0].unread, true);
  assert.ok(two.state().tokens.some(k => k.sheetId === "hero-00b" && k.map === HALL), "(the friend is in the room)");
  assert.deepEqual((two.state().granted || []).filter(g => g.kind === "said").map(g => [g.name, g.words]), [["Hero A found a clue", "Burn marks! A fire elf is near."]], "the card that says You rolled is the roller's own; the friend's says who found it");
  assert.match(f.one.state().fightAsk.explore.text, /^You rolled \d+ for Medicine\. Success! What would you like to do next\?$/);
  assert.ok(!JSON.stringify(f.one.state().granted).includes("Links the sign"), "the DM's note is not the players' text");
  await f.ask({ type: "move", id: me.id, x: me.x, y: me.y });
  // (the card is taken down and put up again by the move: wait for the new one before reading it)
  const cardNow = () => ((f.one.state().fightAsk || {}).explore || null);
  for (let i = 0; i < 100 && (!cardNow() || (cardNow().options[0] || {}).key === "named:0"); i++) await new Promise(r => setTimeout(r, 100));
  assert.ok(cardNow() && !cardNow().options.some(o => o.key.startsWith("named:")), "not offered a second time");
  assert.ok(f.one.messages.some(m => m.type === "chat" && /Medicine/.test(m.entry.label || m.entry.text || "")), "the roll is in the log for everybody");
});

test("a place button works with one road roll or several, and a refused press is never silent", () => {
  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  // the road roll of a journey: one roll ({ rolled }) or one per table of the map ({ parts: [{ rolled }] })
  const some = new Function("ahead", "return " + /if \(!ahead \|\| !(\(ahead\.parts \|\| \[\{ rolled: ahead\.rolled \}\]\)\.some\(p => p\.rolled && p\.rolled\.squares\.length\))\) break;/.exec(server)[1]);
  assert.equal(some({ rolled: { squares: [1] } }), true);
  assert.equal(some({ rolled: { squares: [] } }), false);
  assert.equal(some({ parts: [{ rolled: { squares: [] } }, { rolled: { squares: [1, 2] } }] }), true);
  assert.equal(some({ parts: [] }), false);
  // a fault of the program is answered in plain words, and a player's screen pops up any refusal
  // only a fault of the engine is replaced by a plain line; a refusal written for people keeps its words, a RangeError too
  const words = new Function("return " + /const refusalWords = (e => .*);\n/.exec(server)[1])();
  assert.equal(words(new TypeError("Cannot read properties of undefined (reading 'squares')")), "That did not work. Try again.");
  assert.equal(words(new ReferenceError("walkThere is not defined")), "That did not work. Try again.");
  assert.equal(words(new RangeError("Total class level cannot exceed 20")), "Total class level cannot exceed 20");
  assert.equal(words(new RangeError("Maximum call stack size exceeded")), "That did not work. Try again.", "an engine fault, not words for players");
  assert.equal(words(new RangeError("Invalid array length")), "That did not work. Try again.");
  assert.equal(words(new TypeError("Choose a class first")), "Choose a class first");
  assert.equal(words(new Error("That hero is not yours.")), "That hero is not yours.");
  // a tap on the map walks the hero only where the table runs itself; in a fight only once the hero is chosen; never through a way out
  const app = client("app.js");
  const walkByTap = new Function("return " + /const walkByTap = (what => .*);\n/.exec(app)[1])(), tappedExit = new Function("return " + /const tappedExit = (\(exits, map, at, sq, half\) => .*);\n/.exec(app)[1])();
  assert.equal(walkByTap({ selfRun: false, mine: true, chosen: "", fight: false }), false, "not at a DM's table");
  assert.equal(walkByTap({ selfRun: true, mine: true, chosen: "", fight: false }), true);
  assert.equal(walkByTap({ selfRun: true, mine: true, chosen: "other", fight: false }), false);
  assert.equal(walkByTap({ selfRun: true, mine: true, chosen: "", fight: true }), false, "in a fight a stray tap moves nobody");
  assert.equal(walkByTap({ selfRun: true, mine: true, chosen: "mine", fight: true }), true, "the hero was chosen first");
  assert.equal(walkByTap({ selfRun: true, mine: false, chosen: "", fight: false }), false);
  const exits = { map: "m", exits: [{ name: "East gate", area: [0.95, 0.4, 1, 0.6] }] };
  assert.equal(tappedExit(exits, "m", { x: 0.97, y: 0.5 }).name, "East gate");
  assert.equal(tappedExit(exits, "m", { x: 0.5, y: 0.5 }), null);
  assert.equal(tappedExit(exits, "other", { x: 0.97, y: 0.5 }), null);
  // the square tapped is judged as the server judges a move into it: the square beside a way out is not the way out, and a
  // way out narrower than a square is its square
  const h = { x: 0.025, y: 0.025 }, MapExits = require("../engine/map-exits.js");
  for (const [area, sq] of [[[0.950001, 0.4, 1, 0.6], { x: 0.925, y: 0.5 }], [[0.95, 0.4, 1, 0.6], { x: 0.975, y: 0.625 }], [[0.96, 0.41, 0.97, 0.42], { x: 0.975, y: 0.425 }], [[0.96, 0.41, 0.97, 0.42], { x: 0.925, y: 0.425 }], [[0.9, 0.44, 1, 0.46], { x: 0.925, y: 0.475 }]]) {
    const one = { map: "m", exits: [{ name: "Way", area }] }, tap = { x: sq.x + 0.001, y: sq.y + 0.001 }, inside = MapExits.inside({ area }, tap);
    assert.equal(!!tappedExit(one, "m", tap, sq, h), inside || MapExits.over({ area }, sq, h), JSON.stringify([area, sq]));
  }
  assert.equal(tappedExit({ map: "m", exits: [{ name: "Way", area: [0.950001, 0.4, 1, 0.6] }] }, "m", { x: 0.94, y: 0.5 }, { x: 0.925, y: 0.5 }, h), null, "the square beside it");
  assert.equal(tappedExit({ map: "m", exits: [{ name: "Way", area: [0.96, 0.41, 0.97, 0.42] }] }, "m", { x: 0.99, y: 0.44 }, { x: 0.975, y: 0.425 }, h).name, "Way", "anywhere on the square of a small way out");
  assert.match(app, /if \(way && typeof Interact === "object" && Interact\.exitCard\) \{ gest = null; return Interact\.exitCard\(way\); \}/);
  assert.match(app, /\(toast\.at \|\| 0\) < asked\) toast\("That did not work\. Try again\.", "bad"\)/, "the plain line only when nothing more exact was said");
  assert.match(client("interact.js"), /\^The road is clear\/\.test\(text\) && on && String\(on\.id\)\.startsWith\("onward:"\)/);
});

test("a roll's dice, total and outcome pop up together; experience pops up; a talk choice is never a bare skill word", () => {
  const player = client("player.js"), server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  // what is said right after (or right before) the dice joins the roll pop-up instead of replacing it
  assert.match(player, /t\.classList\.contains\("rollpop"\) && Date\.now\(\) - \(toast\.rolled \|\| 0\) < 2500/);
  assert.match(player, /const before = toast\.said && Date\.now\(\) - toast\.said\.at < 1500/);
  assert.match(player, /m\.xpNote && m\.sys\) toast\("\+" \+ m\.xpNote \+ " XP for every hero!", "good"\)/);
  assert.match(server, /experience points\.`, xpNote: each \}/);
  assert.match(server, /\\nRolled " \+ r\.total \+ ": " \+ \(worked \? "Success!" : "Not this time\."\)/);
  const MapThings = require("../engine/map-things");
  const labels = MapThings.options({ skills: { Persuasion: 3, Deception: 2, Insight: 1 } }, {}).map(o => o.label);
  assert.deepEqual(labels, ["Talk", "Ask nicely for help", "Try to trick them", "Work out how they feel"]);
});

test("Winter Wonderland: one press on each relic, and on the Village Map, walks the hero beside it from the room's door and it is taken", async t => {
  const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-solo-relics-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const f = await serve(t, { root, data, content: pack, env: { AUTO_STEP_MS: "100", AUTO_DM_IDLE_MS: "300", AUTO_TURN_MS: "600000" } });
  const dm = await f.screen("dm", "Test DM"), url = name => dm.hello.catalog.maps.find(m => m.name === name).url;
  await f.dm({ type: "sheet", owner: "Player One", sheet: sheet("hero-00a", "Hero A") });
  await f.dm({ type: "autoFight", on: false });
  await f.sync(dm);
  const one = await f.screen("player", "Player One", "hero-00a");
  const as = async a => { const r = await fetchTimed(f.base + "/api/action", { method: "POST", headers: await actionHeaders(f.base, "player", "Player One"), body: JSON.stringify({ who: "Player One", role: "player", connection: one.id, ...a }) }); return r.status === 200 ? r.json() : {}; };
  const me = () => one.state().tokens.find(k => k.sheetId === "hero-00a");
  const things = { "00 Sanctum of the First Star": "Village Map", "10 Celestial Vault": "Star of Hope", "11 Hall of Silent Bells": "Bell of Joy", "12 House of the Hearth": "Lantern of Warmth",
    "13 Grand Workshop": "Gift of Generosity", "14 Starlit Reindeer Barn": "Heart of Love", "18 Throne of the First Winter": "Ashes of the First Winter" };
  for (const [name, thing] of Object.entries(things)) {
    // (the room as it is once its guardian is beaten: nothing stands in it, and what it kept lies in plain sight)
    await f.dm({ type: "room", id: "hero-00a", url: url(name) });
    await f.sync(dm);
    for (const k of dm.state().tokens.filter(k => k.map === url(name) && !k.sheetId)) await f.dm({ type: "remove", id: k.id });
    for (const th of (dm.state().things || []).filter(x => x.map === url(name) && x.hidden)) await f.dm({ type: "thingUpdate", id: th.id, op: "show" });
    await f.sync(dm); await new Promise(r => setTimeout(r, 300));
    const mark = ((await as({ type: "playerDoorMarkers" })).playerThings || {}).markers.find(m => m.name === thing);
    assert.ok(mark && !mark.tokenId, thing + ": seen from the door, out of reach");
    const went = await as({ type: "move", id: me().id, x: mark.x, y: mark.y, walk: true, near: true });
    assert.equal(went.arrived, true, thing + ": the hero walks there: " + JSON.stringify(went));
    await new Promise(r => setTimeout(r, 200));
    const near = (await as({ type: "playerDoorMarkers" })).playerThings.markers.find(m => m.handle === mark.handle);
    assert.ok(near.tokenId, thing + ": in reach now");
    assert.equal((await as({ type: "thingTake", map: url(name), handle: near.handle, tokenId: near.tokenId })).message, thing + " is yours. It is in your Items.");
  }
});

test("with no DM nobody walks out on friends in a fight: the way out says Finish the fight first, and a question about leaving closes", async t => {
  const f = await game(t, { AUTO_DM_IDLE_MS: "300", AUTO_TURN_MS: "600000" });
  await f.dm({ type: "sheet", owner: "Player Two", sheet: sheet("hero-00b", "Hero B") }); // a friend shares the fight
  await f.ask({ type: "thingTake", map: HALL, handle: "x", tokenId: "x" }); // (nothing: only so the DM's last act is long ago)
  const gate = f.one.state().playerExits.exits[0];
  await f.dm({ type: "add", kind: "monster", name: "Road Wolf", map: HALL, x: 0.5, y: 0.5, hpMax: 20 });
  await f.dm({ type: "initAsk", map: HALL });
  await f.sync(f.watcher);
  assert.ok(f.watcher.state().init[HALL], "a fight is starting");
  await new Promise(r => setTimeout(r, 600)); // the DM has gone quiet: the table runs itself
  for (let i = 0; i < 2; i++) { // the first walk passes what lies on the map; the second would leave
    const out = await f.ask({ type: "move", id: f.hero().id, x: gate.x, y: gate.y, walk: true });
    if (/^Wait!/.test(out.message || "")) continue;
    // (while initiative is still being rolled, and out of turn, the move itself is refused; on the hero's turn the way out is)
    assert.match(out.message, /^(Finish the fight first\.|Roll initiative first!|Wait for your turn\.?.*)$/);
    assert.equal(out.went, undefined);
    await f.ask({ type: "initMine", sheetId: "hero-00a" });
  }
  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.match(server, /if \(fightHolds\(sh, t\.map\)\) \{ Object\.assign\(t, was\); return \{ message: "Finish the fight first\." \}; \}/);
  assert.match(server, /if \(fightHolds\(sh, ask\.from\)\) \{ drop\(\); return \{ message: "Finish the fight first\." \}; \}/);
  await f.sync(f.one);
  assert.equal(f.hero().map, HALL, "still in the room of the fight");
  assert.equal((f.one.state().fightAsk || {}).exit, undefined, "no question about leaving is up");
});

test("with no DM a talk is six choices at a time with the story's own choice among them; an old answer is not replayed to a screen that joins", () => {
  const options = ["story:a", "story:b", "story:c", "story:d", "story:e", "story:f", "story:g", "talk", "skill:Insight"].map(key => ({ key })).concat({ key: "story:no-more", ready: true });
  const pages = Interact.sixes(options).map(p => p.map(o => o.key));
  assert.deepEqual(pages, [["story:a", "story:b", "story:c", "story:d", "story:e", "story:no-more"], ["story:f", "story:g", "skill:Insight"]]);
  assert.ok(pages.every(p => p.length <= 6) && !pages.flat().includes("talk"), "never more than six; Talk alone is left out where there are questions");
  assert.deepEqual(Interact.sixes([{ key: "talk" }, { key: "skill:Insight" }]).map(p => p.map(o => o.key)), [["talk", "skill:Insight"]]);
  const Given = require("../client/given");
  const unread = [{ id: "s1", kind: "story", unread: true, at: 1 }, { id: "a1", kind: "said", unread: true, at: 2 }, { id: "a2", kind: "said", unread: true, at: 3 }];
  const joined = Given.onJoin(unread);
  assert.deepEqual([joined.show.map(g => g.id), joined.skip.map(g => g.id)], [["s1"], ["a1", "a2"]]);
  assert.deepEqual(Given.onJoin(unread.slice(1)).show, [], "answers and results alone: nothing is replayed");
  // one pop-up at a time: the list of things to try steps aside for every pop-up, and a card's OK stays in view
  const css = client("style.css");
  assert.match(css, /body:has\(#nextCard:not\(\[hidden\]\)\) #fightAsk\.soft, body:has\(#npcCard:not\(\[hidden\]\)\) #fightAsk\.soft/);
  assert.match(css, /#tellCard \.tell-ok, #tellCard \.tell-row \{ position: sticky;/);
});

// A fight never traps the party (no DM): it ends by itself when nothing is left to fight, and monsters nobody can get at
// come to the heroes or are gone.
const fightKit = async (t, env, more) => {
  const f = await game(t, { AUTO_DM_IDLE_MS: "300", AUTO_STEP_MS: "60", AUTO_ANSWER_MS: "150", AUTO_TURN_MS: "150", AUTO_GONE_MS: "150", ...env }, more);
  f.said = () => [...f.one.hello.state.chat, ...f.one.messages.filter(m => m.type === "chat").map(m => m.entry)].map(e => e.text || "");
  f.until = async (what, test) => { for (let i = 0; i < 150; i++) { const v = test(); if (v) return v; await new Promise(r => setTimeout(r, 100)); } assert.fail("did not happen: " + what + ": " + JSON.stringify(f.said().slice(-8))); };
  // (the DM's screen stays connected in these tests, and with one connected the table passes no turn for a hero whose
  // player is at a screen: the player ends each turn)
  require("./turn-kit").endsTurns(t, f.base, HALL, [{ screen: f.one, id: "hero-00a" }]);
  return f;
};

test("with the DM's screen open but quiet a fight with nothing left to see and fight ends by itself, even while initiative is being rolled", async t => {
  const f = await fightKit(t, { AUTO_ANSWER_MS: "600000" });
  await f.dm({ type: "add", kind: "monster", name: "Road Wolf", map: HALL, x: 0.5, y: 0.5, hpMax: 20 });
  await f.dm({ type: "initAsk", map: HALL });
  await f.sync(f.watcher);
  assert.ok(f.watcher.state().init[HALL], "a fight is starting");
  await f.dm({ type: "update", id: f.token("Road Wolf").id, hidden: true }); // (it slips out of sight: nobody can fight it)
  // while the DM who started it is at work, the fight is the DM's: nothing ends it
  for (let i = 0; i < 12; i++) { await f.dm({ type: "update", id: f.token("Road Wolf").id, hidden: true }); await new Promise(r => setTimeout(r, 100)); }
  assert.ok(f.one.state().init[HALL], "the DM's fight is still on");
  assert.ok(!f.said().includes("Nothing is left to fight here. The fight is over."));
  // the DM sits quiet, the screen still open: the table runs itself, and the fight is over
  assert.ok(f.watcher.state(), "the DM's screen is still connected");
  await f.until("the fight is over", () => !f.one.state().init[HALL]);
  assert.ok(f.said().includes("Nothing is left to fight here. The fight is over."));
});

test("a DM at work in the Creator or a map editor is at work: the fight stays the DM's; a player's page cannot say so", async t => {
  const f = await fightKit(t, { AUTO_ANSWER_MS: "600000" }), works = c => fetch(f.base + "/api/health", { headers: { "x-connection": c.id, "x-at-work": "1" } });
  await f.dm({ type: "add", kind: "monster", name: "Road Wolf", map: HALL, x: 0.5, y: 0.5, hpMax: 20 });
  await f.dm({ type: "initAsk", map: HALL });
  await f.sync(f.watcher);
  await f.dm({ type: "update", id: f.token("Road Wolf").id, hidden: true });
  for (let i = 0; i < 15; i++) { assert.ok((await works(f.watcher)).ok); await new Promise(r => setTimeout(r, 100)); }
  assert.ok(f.one.state().init[HALL], "the DM's fight is still on");
  for (let i = 0; i < 100 && f.one.state().init[HALL]; i++) { await works(f.one); await new Promise(r => setTimeout(r, 50)); }
  assert.ok(!f.one.state().init[HALL], "the DM has stopped: the table runs itself, whatever a player's page says");
});

test("in a fight a DM started the table moves and sends away nothing while that DM is connected and quiet; a fight with nothing left to see ends", async t => {
  // the DM's fight: a monster that cannot act stands far from the hero, round after round. Nothing brings it over, nothing
  // sends it away, and the fight does not end.
  const f = await fightKit(t);
  await f.dm({ type: "add", kind: "monster", name: "Road Wolf", map: HALL, x: 0.725, y: 0.525, hpMax: 20 });
  await f.sync(f.watcher);
  await f.dm({ type: "update", id: f.token("Road Wolf").id, conds: ["paralyzed"] });
  await f.dm({ type: "initAsk", map: HALL });
  await f.until("the rounds go by with the DM quiet", () => (f.watcher.state().init[HALL] || {}).round >= 8);
  const it = f.watcher.state().init[HALL], wolf = f.token("Road Wolf");
  assert.ok(it.order.some(o => o.tokenId === wolf.id), "the monster is still in the DM's fight");
  assert.deepEqual([wolf.x, wolf.y], [0.725, 0.525], "where the DM put it");
  assert.ok(!f.said().some(x => /come closer|gives up|has fled|The fight is over/.test(x)), JSON.stringify(f.said().slice(-6)));
  // the game's own fight, with the same DM connected and quiet: it does end when nothing is left to see and fight
  const g = await fightKit(t, { AUTO_ANSWER_MS: "600000" });
  await g.dm({ type: "add", kind: "monster", name: "Road Wolf", map: HALL, x: 0.475, y: 0.525, hpMax: 20 });
  await g.until("the fight starts by itself", () => { const it = g.watcher.state().init[HALL]; return it && it.auto; });
  await g.dm({ type: "update", id: g.token("Road Wolf").id, hidden: true });
  await g.until("the fight is over", () => !g.one.state().init[HALL]);
  assert.ok(g.said().includes("Nothing is left to fight here. The fight is over."));
});

// A fight the game starts by itself (the monster sees the hero) in which nobody is hurt: the hero is hidden by a DM before the
// first turn, so the monsters find nobody to strike.
const quietFight = async (t, f, wolf) => {
  await f.dm({ type: "add", kind: "monster", name: "Road Wolf", map: HALL, x: wolf[0], y: wolf[1], hpMax: 20 });
  await f.until("the fight starts by itself", () => { const it = f.watcher.state().init[HALL]; return it && it.auto && it.foes.length; });
  await f.dm({ type: "update", id: f.token("Hero A").id, hidden: true });
  // (the hero's player presses Skip my turn each time it is offered: the rounds go by)
  let last = "";
  const skips = setInterval(() => { const x = (f.one.state().fightAsk || {}).lost; if (x && x.id !== last) { last = x.id; f.ask({ type: "fightLost", key: "skip" }).catch(() => {}); } }, 40);
  t.after(() => clearInterval(skips));
};

test("with no DM, after two rounds in which nobody is hurt the monsters of the fight come to the heroes; one that cannot is out of the fight, stays on the map, and the fight ends", async t => {
  // open floor: the wolf stands far off; after two quiet rounds it is beside the hero and the fight goes on
  const f = await fightKit(t, { AUTO_ANSWER_MS: "600000" });
  await quietFight(t, f, [0.475, 0.525]);
  await f.dm({ type: "move", id: f.token("Road Wolf").id, x: 0.925, y: 0.925 });
  await f.ask({ type: "initMine", sheetId: "hero-00a" });
  await f.until("the monsters come closer", () => f.said().includes("The monsters come closer!"));
  await f.sync(f.watcher);
  const wolf = f.token("Road Wolf"), me = f.token("Hero A");
  assert.ok(Math.abs(wolf.x - me.x) <= 0.051 && Math.abs(wolf.y - me.y) <= 0.051, "beside the hero: " + JSON.stringify([wolf.x, wolf.y, me.x, me.y]));
  assert.ok(f.watcher.state().init[HALL], "the fight goes on");
  // walled in by friends in a corner: the wolf cannot come next to the hero, so it is out of this fight, and with nothing else the fight ends
  const g = await fightKit(t, { AUTO_ANSWER_MS: "600000" });
  await quietFight(t, g, [0.475, 0.525]);
  await g.dm({ type: "move", id: g.token("Hero A").id, x: 0.025, y: 0.025 });
  for (const [i, [x, y]] of [[0.075, 0.025], [0.025, 0.075], [0.075, 0.075]].entries()) await g.dm({ type: "add", kind: "npc", name: "Friend " + (i + 1), map: HALL, x, y });
  await g.ask({ type: "initMine", sheetId: "hero-00a" });
  await g.until("the fight is over", () => g.said().some(x => /could not reach you and gives up\.$/.test(x)) && !g.one.state().init[HALL]);
  await g.sync(g.watcher);
  const left = g.token("Road Wolf");
  assert.ok(left, "it is still on the map: nothing is deleted");
  assert.equal(left.hp, 20, "unhurt");
});

test("with no DM a fight that drags on never moves or removes a sleeping guardian or a monster held still, and the guardian's relic is still won", async t => {
  const f = await fightKit(t, { AUTO_ANSWER_MS: "600000" }, { guardians: [{ map: "00 Start", names: ["Stone Keeper"], until: ["job-clear"], say: "It does not stir." }],
    things: [{ item: "Keeper Gem", col: 10, row: 10, hidden: true, reveal: "victory" }] });
  await f.dm({ type: "add", kind: "monster", name: "Stone Keeper", map: HALL, x: 0.725, y: 0.125, hpMax: 30 });
  await f.dm({ type: "add", kind: "monster", name: "Bound Wolf", map: HALL, x: 0.625, y: 0.825, hpMax: 20 });
  await f.sync(f.watcher);
  await f.dm({ type: "update", id: f.token("Bound Wolf").id, conds: ["restrained"] });
  await f.sync(f.watcher, f.one);
  assert.equal(f.watcher.state().init[HALL], undefined, "too far for a fight yet");
  await new Promise(r => setTimeout(r, 600)); // the DM has gone quiet: the guardian sleeps, the table runs itself
  // the hero walks up to the wolf (it is held: it strikes nobody, and nobody strikes it), and the fight goes round after round
  await f.ask({ type: "move", id: f.hero().id, x: 0.275, y: 0.825 }); // (beside the Old Panel)
  await f.until("the fight starts by itself", () => f.one.state().init[HALL]);
  await f.ask({ type: "initMine", sheetId: "hero-00a" });
  const round = () => (f.one.state().init[HALL] || {}).round || 0;
  await f.until("many quiet rounds", () => round() >= 7 || !f.one.state().init[HALL]);
  assert.ok(round() >= 7, "the fight is still on");
  assert.ok(!f.one.state().init[HALL].order.some(o => o.name === "Stone Keeper"), "the sleeping guardian is not in the fight");
  const at = name => { const k = f.token(name); // (as the DM's idle screen has it: a player sees only what its hero sees)
    return k && [k.x, k.y, k.hp === undefined ? undefined : k.hp]; };
  assert.deepEqual((at("Stone Keeper") || []).slice(0, 2), [0.725, 0.125], "the guardian is on the map where it was put");
  assert.deepEqual((at("Bound Wolf") || []).slice(0, 2), [0.625, 0.825], "the monster that is held is on the map, and has not been moved");
  // a DM looks in and does something in the middle of the fight: the guardian sleeps on, in no fight, where it was
  await f.dm({ type: "update", id: f.token("Bound Wolf").id, conds: ["restrained", "poisoned"] });
  await f.sync(f.watcher);
  const then = round();
  await f.until("more rounds after the DM's visit", () => round() >= then + 3 || !f.one.state().init[HALL]);
  assert.ok(!f.watcher.state().init[HALL].foes.includes(f.token("Stone Keeper").id), "a DM at work does not wake the guardian");
  assert.deepEqual(at("Stone Keeper"), [0.725, 0.125, 30]);
  // the room's job is done: the guardian wakes and joins the fight; it falls, and what it kept is there to take
  assert.ok(!f.said().some(x => /Keeper Gem is here/.test(x)), "not before the guardian is beaten");
  const did = await f.ask({ type: "npcDo", npcId: f.token("Old Panel").id, key: "story:clear" });
  assert.equal(did.said, "The path is clear.", JSON.stringify(did));
  await f.until("the guardian fights now", () => { const it = f.one.state().init[HALL]; return it && it.order.some(o => o.name === "Stone Keeper"); });
  for (const name of ["Stone Keeper", "Bound Wolf"]) await f.dm({ type: "update", id: f.token(name).id, hp: 0 });
  await f.until("its relic is there to take", () => f.said().some(x => /Keeper Gem is here to be taken\.$/.test(x)));
  // and a DM may wake a guardian on purpose, with the room's job not done: showing that token is enough
  const g = await fightKit(t, { AUTO_ANSWER_MS: "600000" }, { guardians: [{ map: "00 Start", names: ["Stone Keeper"], until: ["job-clear"], say: "It does not stir." }] });
  await g.dm({ type: "add", kind: "monster", name: "Stone Keeper", map: HALL, x: 0.325, y: 0.525, hpMax: 30 });
  await g.sync(g.watcher);
  await new Promise(r => setTimeout(r, 800));
  await g.ask({ type: "move", id: g.hero().id, x: 0.225, y: 0.575 });
  await new Promise(r => setTimeout(r, 500));
  assert.equal(g.watcher.state().init[HALL], undefined, "beside the hero, asleep: no fight, with a DM connected or not");
  await g.dm({ type: "update", id: g.token("Stone Keeper").id, hidden: false });
  await g.until("the guardian the DM woke fights", () => { const it = g.watcher.state().init[HALL]; return it && it.foes && it.foes.includes(g.token("Stone Keeper").id); });
});

test("a walk ordered to a way out never ends by leaving through a wall", async t => {
  const { envelope, seg } = require("./darkness-kit");
  const f = await game(t, { AUTO_DM_IDLE_MS: "300" });
  // the east gate's squares are walled off on every side
  const walls = [[0.95, 0.35, 0.95, 0.65], [0.95, 0.35, 1, 0.35], [0.95, 0.65, 1, 0.65]].map(s => seg(...s));
  for (const body of [{ type: "save", url: HALL, configuration: envelope(HALL, { walls }) }, { type: "toggle", url: HALL, enabled: true }]) {
    const r = await fetchTimed(f.base + "/api/map-configuration", { method: "POST", headers: { "X-Role": "dm", "X-Name": "Test DM", "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(r.status, 200, body.type);
  }
  await f.dm({ type: "move", id: f.token("Hero A").id, x: 0.825, y: 0.525 });
  await f.sync(f.watcher, f.one);
  await new Promise(r => setTimeout(r, 600));
  const gate = f.one.state().playerExits.exits[0];
  for (let i = 0; i < 3; i++) {
    const out = await f.ask({ type: "move", id: f.hero().id, x: gate.x, y: gate.y, walk: true });
    assert.equal(out.went, undefined, "nobody leaves: " + JSON.stringify(out));
    assert.equal(out.message, "Your hero cannot find a way there. Walk closer first.");
    await f.sync(f.one);
    assert.equal(f.hero().map, HALL, "still in the room");
  }
});

test("a shared screen can close the hero chooser: only the map stays, and the menu brings the heroes back", () => {
  const player = client("player.js"), vm = require("node:vm"), calls = [];
  const el = { hidden: true, dataset: {}, innerHTML: "", addEventListener(type, fn) { this.click = fn; } };
  const ctx = vm.createContext({ $: s => (s === "#heroAsk" ? el : null), document: { body: { classList: { toggle() {} } } }, isDM: () => false, playing: () => ctx.hero || null,
    phone: () => false, drawer: o => calls.push("drawer " + o), menuOpen: o => calls.push("menu " + o), toast: text => calls.push(text) });
  vm.runInContext(player.slice(player.indexOf("let heroAskShut"), player.indexOf("// A hero with no light in a dark room")), ctx);
  ctx.renderHeroAsk("", false);
  assert.equal(el.hidden, false); assert.match(el.innerHTML, /data-a="watch">Just watch on this screen</);
  el.click({ target: { closest: () => ({ dataset: { a: "watch" } }) } });
  assert.deepEqual([el.hidden, calls], [true, ["menu false", "Watching. Open the menu to pick a hero."]]);
  ctx.renderHeroAsk("", true); assert.equal(el.hidden, true, "the next change at the table does not open it again");
  ctx.hero = { id: "h" }; ctx.renderHeroAsk("", true); ctx.hero = null; ctx.renderHeroAsk("", true);
  assert.equal(el.hidden, false, "asked again once a hero was played and left");
});

test("the cards beside the map do not move or close with the side menu: what a phone does with the menu is said of the menu alone", () => {
  const css = client("style.css"), html = client("index.html");
  for (const id of ["npcCard", "fightCard"]) assert.match(html, new RegExp('<aside id="' + id + '"'), id + " is an aside too");
  // each rule that folds, slides or places an aside names which one it is for
  for (const m of css.matchAll(/^[^\n{}]*\baside[^\n{}]*\{[^}]*\}/gm)) if (/display: none|[ ;{]transform:|position: fixed/.test(m[0])) assert.match(m[0], /^[^{]*#(sidePanel|scene)\b/, m[0].slice(0, 90));
  assert.doesNotMatch(css, /aside:not\(#scene\)/);
});
