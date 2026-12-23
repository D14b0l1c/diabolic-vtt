// Run from repository root: node --test app/tests/winter-creature-tokens.test.js
// Every Winter Wonderland creature resolves to a token picture that exists, by the catalog's rules: a creature with a note in
// Monsters/ (type: monster) takes Monsters/images/<Name> token.<ext>; a creature with a profile and no such note takes the
// profile's "token"; a creature with forms (campaign.json "creatureForms") is placed by its forms' tokens. Every creature an
// area event fights has a profile. The runtime pictures have the pack's sizes: tokens 512 x 512 WebP with transparency, and the
// creature cards' runtime copies (Monsters/images/<Name>.webp and NPCs/images/<Name>.webp, as the Halloween pack keeps them)
// 1024 x 1024 WebP under 500 KB. No PDF in the pack.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const there = (...p) => fs.existsSync(path.join(pack, ...p));
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(pack, ...p), "utf8"));
const skip = !there("content", "monster-profiles") && "the pack has no creature profiles yet";
const IMG = /\.(png|jpe?g|webp|gif)$/i;
const MAX_CARD = 500 * 1024;

// A WebP's canvas size and whether it carries an alpha channel (VP8X, VP8L or VP8 lossy without alpha), from its header.
function webpInfo(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString("ascii", 0, 4), "RIFF", file);
  assert.equal(b.toString("ascii", 8, 12), "WEBP", file);
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3), alpha: !!(b[20] & 0x10), bytes: b.length };
  if (kind === "VP8L") { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff), alpha: !!((v >> 28) & 1), bytes: b.length }; }
  if (kind === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff, alpha: false, bytes: b.length };
  throw new Error(file + ": not a WebP picture");
}
const listImages = dir => there(dir) ? fs.readdirSync(path.join(pack, dir)).filter(f => IMG.test(f)) : [];
const monsterNote = name => there("Monsters", name + ".md") && /^type:\s*"?monster"?\s*$/m.test(fs.readFileSync(path.join(pack, "Monsters", name + ".md"), "utf8"));
const profiles = () => fs.readdirSync(path.join(pack, "content", "monster-profiles")).filter(f => f.endsWith(".json")).map(f => readJson("content", "monster-profiles", f));
const forms = () => (readJson("campaign.json").creatureForms || []);

// The token pictures a creature is placed with, as pack paths.
function tokensOf(p) {
  const f = forms().find(c => c.creature === p.name);
  if (f) return f.forms.map(x => x.token);
  if (monsterNote(p.name)) {
    const pic = listImages("Monsters/images").find(i => i.replace(/\.\w+$/, "").toLowerCase() === (p.name + " token").toLowerCase());
    return pic ? ["Monsters/images/" + pic] : [];
  }
  return p.token ? [p.token] : [];
}

test("every creature profile resolves to token pictures that exist: 512 x 512 WebP with transparency", { skip }, () => {
  const list = profiles();
  assert.ok(list.length >= 23, "23 creature profiles");
  for (const p of list) {
    const tokens = tokensOf(p);
    assert.ok(tokens.length, p.name + " has a token");
    for (const rel of tokens) {
      assert.ok(there(...rel.split("/")), `${p.name}: ${rel} exists`);
      const i = webpInfo(path.join(pack, ...rel.split("/")));
      assert.deepEqual([i.w, i.h, i.alpha], [512, 512, true], rel);
      assert.ok(i.bytes < 200 * 1024, `${rel} is ${i.bytes} bytes`);
    }
  }
});

test("every creature an area event fights has a profile, and so a token", { skip }, () => {
  const names = new Set(profiles().map(p => p.name));
  const fought = new Set();
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if (k === "creatures" && Array.isArray(v)) for (const c of v) if (c && c.name) fought.add(c.name);
      if (k === "groups" && v && typeof v === "object") for (const g of Object.values(v)) for (const c of g || []) if (c && c.creature) fought.add(c.creature);
      walk(v);
    }
  };
  walk(readJson("content", "area-events.json"));
  assert.ok(fought.size >= 20, "the events name their creatures");
  for (const n of fought) assert.ok(names.has(n), n + " has a creature profile");
});

test("every token a new game places exists and is a 512 x 512 WebP", { skip }, () => {
  const start = readJson("content", "game-start.json");
  assert.ok(start.tokens.length > 0);
  for (const t of start.tokens.filter(k => !k.url.startsWith("/letter/"))) { // puzzle objects use lettered markers
    const rel = decodeURI(t.url.replace(/^\/content\//, ""));
    assert.ok(there(...rel.split("/")), `${t.name}: ${rel} exists`);
    const i = webpInfo(path.join(pack, ...rel.split("/")));
    assert.deepEqual([i.w, i.h], [512, 512], rel);
  }
});

test("each creature card has a runtime copy beside its token: 1024 x 1024 WebP under 500 KB", { skip }, () => {
  const cards = listImages("Artwork/Monsters").filter(f => /\.png$/i.test(f)).map(f => ["Monsters/images", f.replace(/\.png$/i, ".webp")]);
  for (const n of ["Cursed Santa", "Morvanna"]) if (there("Artwork", n + ".png")) cards.push(["NPCs/images", n + ".webp"]);
  assert.ok(cards.length >= 28, "the 26 monster cards and the two boss cards");
  for (const [dir, f] of cards) {
    assert.ok(there(dir, f), `${dir}/${f} exists`);
    const i = webpInfo(path.join(pack, dir, f));
    assert.deepEqual([i.w, i.h], [1024, 1024], f);
    assert.ok(i.bytes <= MAX_CARD, `${f} is ${i.bytes} bytes`);
  }
});

test("the creature notes embed pictures that exist in the pack", { skip }, () => {
  const names = new Set();
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : IMG.test(e.name) && names.add(e.name.toLowerCase()); };
  walk(pack);
  for (const p of profiles()) {
    const note = monsterNote(p.name) ? path.join(pack, "Monsters", p.name + ".md") : p.note ? path.join(pack, ...p.note.split("/")) : null;
    if (!note || !fs.existsSync(note)) continue;
    for (const m of fs.readFileSync(note, "utf8").matchAll(/!\[\[([^\]|#]+\.(?:png|jpe?g|webp|gif))\s*(?:\|[^\]]*)?\]\]/gi))
      assert.ok(names.has(m[1].trim().split("/").pop().toLowerCase()), `${path.basename(note)} embeds ${m[1]}`);
  }
});

test("the pack holds no PDF", { skip }, () => {
  const pdfs = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : /\.pdf$/i.test(e.name) && pdfs.push(e.name); };
  walk(pack);
  assert.deepEqual(pdfs, []);
});
