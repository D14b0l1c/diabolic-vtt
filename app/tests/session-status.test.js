// Run from repository root: node --test app/tests/session-status.test.js
// The session status at the end of the room line (client/session-status.js): how many players are connected, for everyone,
// and for the DM whether vision is on for the map being viewed. It follows joins and leaves and never names anybody. The
// page's file is loaded into a context with stand-in page pieces; that players are never sent the vision list is in
// vision-runtime-server.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8").replace(/\r/g, "");

function page(role, users, state = {}) {
  const line = { textContent: "" }, calls = [];
  const ctx = vm.createContext({ $: q => (q === "#sessionStatus" ? line : null), users, state, isDM: () => role === "dm", viewMap: () => "/hall",
    renderChannels: () => calls.push("channels"), renderAll: () => calls.push("all") });
  vm.runInContext(read("session-status.js"), ctx);
  // a presence message as app.js handles it: the list is replaced, then the channels are drawn again
  const presence = list => { ctx.users = list; vm.runInContext("renderChannels()", ctx); };
  return { line, ctx, calls, presence, update: () => vm.runInContext("renderAll()", ctx) };
}
const DM = { name: "Dungeon Master", dm: true }, ANA = { name: "Ana Secretname", dm: false, playing: "h1" }, BEN = { name: "Ben Hiddenname", dm: false };

test("everyone sees how many players are connected; the count follows joins and leaves and names nobody", () => {
  const p = page("player", [DM, ANA]);
  p.update();
  assert.equal(p.line.textContent, "· 1 player connected");
  p.presence([DM, ANA, BEN]);
  assert.equal(p.line.textContent, "· 2 players connected");
  p.presence([ANA]);
  assert.equal(p.line.textContent, "· 1 player connected", "the DM is not counted");
  p.presence([]);
  assert.equal(p.line.textContent, "· 0 players connected");
  assert.deepEqual(p.calls, ["all", "channels", "channels", "channels"], "what app.js draws is still drawn");
  for (const list of [[DM, ANA, BEN]]) { p.presence(list); for (const u of list) assert.ok(!p.line.textContent.includes(u.name.split(" ")[0]), u.name); }
  assert.ok(!/vision/.test(p.line.textContent), "a player is not told about vision");
});

test("the DM also sees whether vision is on for the map being viewed", () => {
  const p = page("dm", [DM, ANA], { visionOn: { "/hall": "on" } });
  p.update();
  assert.equal(p.line.textContent, "· 1 player connected · vision on");
  p.ctx.state = { visionOn: { "/other": "on" } }; p.update();
  assert.equal(p.line.textContent, "· 1 player connected · vision off");
  p.ctx.state = {}; p.update();
  assert.equal(p.line.textContent, "· 1 player connected · vision off");
  p.ctx.state = { visionOn: { "/hall": "failed" } }; p.update();
  assert.match(p.line.textContent, /· vision on, not working/);
});

test("the status sits in the room line and its file is loaded after app.js", () => {
  const html = read("index.html");
  assert.match(html, /<div class="room">Room: <b id="roomName"><\/b> <span id="clock"><\/span> <span id="sessionStatus"><\/span>[^\n]*<\/div>/);
  assert.ok(html.indexOf(`<script src="session-status.js">`) > html.indexOf(`<script src="app.js">`));
});
