// Run from repository root: node --test app/tests/character-builder-file.test.js
// The Character Builder as one file (docs/character-builder-file.md): everything is inside, nothing is fetched, and it works out a
// hero with the very code the server sends.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { build, engineBundle } = require("../../tools/distribution/build-character-file.js");
const { apiFixture } = require("./api-test-kit.js");

const scripts = html => [...html.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)].map(m => m[1]);

test("the file is complete, reaches nothing outside itself and is the same each time", () => {
  const { name, html } = build();
  assert.match(name, /^diabolic-vtt-character-builder-\d+\.\d+\.\d+.*\.html$/);
  assert.equal(build().html, html);
  const list = scripts(html), rest = html.replace(/<script>[\s\S]*?<\/script>/g, "");
  assert.equal(list.length, 1 + (fs.readFileSync(path.join(__dirname, "../client/characters.html"), "utf8").match(/<script src="(?!shell\/)/g) || []).length, "the rules lists, then the scripts of the page without the frame of the screens");
  assert.doesNotMatch(html, /ui-new|UiShell|shell\.css/, "the file is the builder alone, without the frame of the screens");
  for (const s of list) new vm.Script(s);
  assert.doesNotMatch(rest, /<script|<link rel="stylesheet"|@import|url\((?!["']?data:)|Back to the table/);
  assert.match(rest, /default-src 'none'/);
  assert.doesNotMatch(rest, /connect-src/, "nothing may be fetched");
  assert.match(rest, /System Reference Document 5\.1/); assert.match(rest, /creativecommons\.org\/licenses\/by\/4\.0/); assert.match(rest, /MIT License/);
});

test("the rules lists are answered from the file, and only those", async () => {
  const asked = [], page = vm.createContext({ Response, Object, HTMLImageElement: class {}, addEventListener: () => {}, fetch: async u => { asked.push(u); throw new Error("offline"); } });
  page.window = page;
  vm.runInContext(scripts(build().html)[0], page);
  for (const f of ["weapons", "spells", "attribution"]) assert.deepEqual(await (await page.fetch("/srd/" + f + ".json")).json(), require("../catalogs/srd-5.1/" + f + ".json"));
  await assert.rejects(page.fetch("/api/games/running")); assert.deepEqual(asked, ["/api/games/running"]);
});

test("the rules engine in the file is the one the server sends", { timeout: 60000 }, async t => {
  const f = await apiFixture(t);
  assert.equal(engineBundle(), (await (await f.get("/engine/bundle.js")).text()).replace(/\r\n/g, "\n"));
});
