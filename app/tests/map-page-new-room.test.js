// The Map Builder's page: a map that had no room when the list was shown is added to a game with the room drawn since.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");

test("a new map with its first room drawn just now can be added to a game without leaving the drawing", async () => {
  const things = [{ id: "m1", name: "Moon mill", rooms: [] }], opened = [], elements = new Map();
  const element = q => { if (!elements.has(q)) elements.set(q, { dataset: {}, hidden: false, textContent: "", innerHTML: "", addEventListener() {}, focus() {} }); return elements.get(q); };
  const HOST = { base: "/api/builder/map", headers: () => ({}) };
  const page = { MapBuilderHost: HOST, MapImport: { controller: () => ({}) }, document: { querySelector: element }, sessionStorage: { getItem: () => null }, console, Uint32Array, FormData: class {}, setTimeout, clearTimeout,
    crypto: { getRandomValues: a => a }, fetch: async () => ({ ok: true, status: 200, json: async () => JSON.parse(JSON.stringify({ things })) }), AddTo: { open: async o => { opened.push(o.name); return null; } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "client", "maps.js"), "utf8"), page);
  await new Promise(r => setImmediate(r));
  assert.match(element("#chList").innerHTML, /Moon mill[^]*No room yet/);
  await assert.rejects(HOST.add("m1"), /no room yet/, "a map without a room is still refused");
  things[0].rooms.push({ id: "r1", name: "Mill floor" });
  await HOST.add("m1");
  assert.deepEqual(opened, ["Moon mill"]);
  things.length = 0; await assert.rejects(HOST.add("m1"), /not there any more/);
});
