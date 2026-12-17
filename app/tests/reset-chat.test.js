const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
const client = fs.readFileSync(path.join(__dirname, "../client/app.js"), "utf8");

test("campaign reset clears server chat and broadcasts a reset before the new-night message in both reset modes", () => {
  const start = server.indexOf('case "campaignReset":');
  const end = server.indexOf('case "campaign":', start);
  const page = vm.createContext({
    fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test",
    catalog: () => ({ maps: [{ url: "/first" }] }),
    putSheetToken() {}, MANIFEST: null
  });
  const run = vm.runInContext("(function(a, dm, state, broadcast, chat) { switch(a.type) {" + server.slice(start, end) + "} })", page);
  for (const heroes of ["keep", "delete"]) {
    const state = { chat: [{ text: "old message" }], sheets: [], tokens: [] }, events = [];
    const broadcast = (msg, dmOnly) => {
      assert.equal(dmOnly, undefined);
      assert.equal(state.chat.length, 0);
      events.push(msg.type);
    };
    const chat = msg => { state.chat.push(msg); events.push("chat"); };
    run({ type: "campaignReset", heroes }, false, state, broadcast, chat);
    assert.equal(state.chat.length, 1);
    assert.deepEqual(events, []);
    run({ type: "campaignReset", heroes }, true, state, broadcast, chat);
    assert.deepEqual(events, ["chatReset", "chat"]);
    assert.equal(state.chat.length, 1);
    assert.match(state.chat[0].text, /A new night begins/);
    vm.runInContext("MANIFEST = { features: { campaignClock: false } }", page); // a campaign without the clock is not told of one
    run({ type: "campaignReset", heroes }, true, state, () => {}, m => { state.chat.push(m); });
    assert.equal(state.chat[0].text, "The campaign starts over, from the beginning."); vm.runInContext("MANIFEST = null", page);
  }
});

test("open DM and player clients clear chat only on reset and retain subsequent messages", () => {
  const start = client.indexOf("function connect()");
  const end = client.indexOf("function renderAll()", start);
  for (const role of ["dm", "player"]) {
    const log = { innerHTML: "old message" };
    const unread = { hidden: false, textContent: "3" };
    const unread2 = { hidden: false, textContent: "3" };
    const elements = { "#log": log, "#unread": unread, "#unread2": unread2 };
    const window = {};
    const noop = () => {};
    const remembered = client.slice(client.indexOf("function rememberedHero()"), client.indexOf("\n", client.indexOf("function rememberedHero()")));
    const connect = vm.runInNewContext(remembered + "\n" + client.slice(start, end) + "\nconnect", {
      window, EventSource: function() {}, me: { role, name: "Tester" }, localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null },
      state: { map: "/first" }, $: selector => elements[selector],
      renderMap: noop, renderSheets: noop, renderMonster: noop, renderAll: noop,
      renderChannels: noop,
      addLog: entry => { log.innerHTML += entry.text; }
    });
    connect();
    const event = msg => window.es.onmessage({ data: JSON.stringify(msg) });
    event({ type: "state", state: { map: "/first" } });
    assert.equal(log.innerHTML, "old message");
    assert.equal(unread.textContent, "3");
    event({ type: "chatReset" });
    assert.equal(log.innerHTML, "");
    for (const badge of [unread, unread2]) {
      assert.equal(badge.hidden, true);
      assert.equal(badge.textContent, "");
    }
    event({ type: "chat", entry: { text: "A new night begins" } });
    event({ type: "state", state: { map: "/first" } });
    assert.equal(log.innerHTML, "A new night begins");
  }
});
