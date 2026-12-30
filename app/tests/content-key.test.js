// Run from repository root: node --test app/tests/content-key.test.js
// client/content-key.js: the DM's content key is held by one tab and added to every campaign file address that tab builds.
// Every place in the page that puts a campaign picture on screen goes through it, so none is missed.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ContentKey = require("../client/content-key.js");

const KEY = "ab".repeat(32);

test("a held key goes on every /content/ address, once; nothing else changes; no key, no change", () => {
  ContentKey.set(undefined);
  assert.equal(ContentKey.src("/content/Lairs/a.md"), "/content/Lairs/a.md", "a player's screen holds no key");
  ContentKey.set(KEY);
  assert.equal(ContentKey.src("/content/Lairs/04%20Crypt%20map.jpg"), "/content/Lairs/04%20Crypt%20map.jpg?ck=" + KEY);
  assert.equal(ContentKey.src("/content/a.md?x=1#part"), "/content/a.md?x=1&ck=" + KEY + "#part");
  assert.equal(ContentKey.src(ContentKey.src("/content/a.png")), "/content/a.png?ck=" + KEY, "never twice");
  for (const other of ["/uploads/a.png", "/map-uploads/b.png", "/letter/A-1.svg", "https://example.com/content/x.png", "", null])
    assert.equal(ContentKey.src(other), String(other ?? ""), String(other));
  for (const bad of ["xyz", KEY.toUpperCase(), KEY + "0", 42]) { ContentKey.set(bad); assert.equal(ContentKey.has(), false, String(bad)); }
  ContentKey.set(KEY); ContentKey.set(undefined);
  assert.equal(ContentKey.has(), false, "a hello without a key (a player's) forgets it");
});

test("the page's fetch carries the key on campaign files only", async () => {
  const asked = [], win = { location: { origin: "http://table" }, fetch: async u => { asked.push(String(u)); return u; } };
  ContentKey.wrapFetch(win); ContentKey.wrapFetch(win);
  ContentKey.set(KEY);
  await win.fetch("/content/Handouts/Monster-List.md");
  await win.fetch(new URL("http://table/content/a.json?v=2"));
  await win.fetch("/api/catalog");
  await win.fetch(new URL("http://elsewhere/content/a.json"));
  ContentKey.set("");
  assert.deepEqual(asked, ["/content/Handouts/Monster-List.md?ck=" + KEY, "/content/a.json?v=2&ck=" + KEY, "/api/catalog", "http://elsewhere/content/a.json"]);
});

test("every picture the page puts on screen from an address goes through the helper", () => {
  const dir = path.join(__dirname, "..", "client"), missed = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".js") && f !== "api-docs.js"))
    fs.readFileSync(path.join(dir, f), "utf8").split("\n").forEach((line, i) => {
      if (!/<img\b|\.src\s*=(?!=)/.test(line) || /ContentKey\.src/.test(line)) return;
      if (/mapPicture\(vm\)/.test(line) && f === "app.js") return; // the map's picture: the helper is in mapPicture (looked at below)
      if (/createObjectURL|img\.src = src;/.test(line) && f === "tokenmaker.js") return; // a picture chosen on this device
      if (/HeroShelf\.pictureSrc|createObjectURL|img\.src = url;/.test(line) && f === "characters.js") return; // the same, or one kept in this browser
      missed.push(f + ":" + (i + 1));
    });
  assert.deepEqual(missed, []);
  assert.match(fs.readFileSync(path.join(dir, "app.js"), "utf8"), /function mapPicture\(vm\) \{\s*const at = typeof ContentKey === "object" \? ContentKey\.src\(vm\) : vm/);
  assert.ok(/<script src="content-key.js"><\/script>\s*<script src="notes.js">/.test(fs.readFileSync(path.join(dir, "index.html"), "utf8")), "loaded before the page's scripts");
  assert.ok(fs.readFileSync(path.join(dir, "app.js"), "utf8").includes("ContentKey.set(m.you && m.you.contentKey)"), "the hello sets or clears it");
});

test("the page's scripts that build campaign addresses still parse", () => {
  const vm = require("node:vm"), dir = path.join(__dirname, "..", "client");
  for (const f of ["content-key.js", "app.js", "notes.js", "card-reveal.js", "campaign-ledger-panel.js", "initiative.js", "monsters.js", "player.js", "player-campaign.js", "map-editor.js"])
    assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(dir, f), "utf8"), { filename: f }), f);
});
