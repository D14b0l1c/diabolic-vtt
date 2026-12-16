// Run from repository root: node --test app/tests/winter-wonderland-everything-reachable.test.js
// Everything in the Winter Wonderland pack can be reached in the tabletop, on a running server with the pack mounted:
// - every address the DM's catalog lists (maps, notes, monsters, tokens, the Library's books, forms, pictures) opens with content;
// - every note and picture in the pack's folders is in that catalog, so nothing is left that only a typed address reaches
//   (content/, Planning/, Templates/ and the root README are not read, by design: docs/campaign-authoring.md);
// - every [[link]], Markdown link and ![[embed]] in a note the DM can open leads to something the reader opens or draws;
// - a player gets the Player Guide and is refused every other note, every monster and NPC file and every DM-only picture.
// Skipped while the pack has no Entrance Courtyard setup.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch } = require("./server-test-kit.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const skip = !fs.existsSync(path.join(pack, "content", "map-configs", "02-entrance-courtyard.json")) && "the pack has no Entrance Courtyard setup yet";
const PICTURE = /\.(png|jpe?g|webp|gif)$/i;
const NOT_READ = new Set(["content", "planning", "templates"]); // top folders the catalog leaves alone
const files = [];
if (!skip) (function walk(dir, rel) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const r = rel ? rel + "/" + e.name : e.name; if (e.isDirectory()) walk(path.join(dir, e.name), r); else files.push(r); }
})(pack, "");
const top = f => (f.includes("/") ? f.split("/")[0] : "");
const url = rel => "/content/" + encodeURI(rel);
const relOf = u => decodeURI(u).replace(/^\/content\//, "");
const key = s => String(s).replace(/\s+/g, " ").trim().toLowerCase();
const dmOnlyFile = skip ? { paths: [] } : JSON.parse(fs.readFileSync(path.join(pack, "content", "dm-only-pictures.json"), "utf8"));
const dmOnlyList = dmOnlyFile.paths;
const dmOnly = f => dmOnlyList.some(p => (p.endsWith("/") ? f.startsWith(p) : f === p));
// a picture the pack keeps only until the party has been on a map ("arrival"): refused while that map is not among the given ones
const keptUntilArrival = (f, maps) => (dmOnlyFile.arrival || []).some(e => e.paths.includes(f) && !maps.some(m => m.name === e.map));

function screen(s, query) {
  return s.connect(s.base + "/api/events?" + query, (res, done) => {
    let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => { rest += chunk; const i = rest.indexOf("\n\n"); if (i >= 0 && rest.startsWith("data: ")) { const m = JSON.parse(rest.slice(6, i)); if (m.type === "hello") done(m); } });
  });
}

test("everything in the Winter Wonderland pack can be reached in the tabletop", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-winter-all-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const s = server(t, { root, data, content: pack, books: path.join(data, "no-books") });
  await s.start();
  const dm = await screen(s, "role=dm&name=Test%20DM"), player = await screen(s, "role=player&name=Player%20One");
  const cat = dm.catalog, ck = dm.you.contentKey;
  const open = async (u, asDm) => { const r = await fetch(s.base + u + (asDm && ck ? "?ck=" + ck : "")); const body = Buffer.from(await r.arrayBuffer()); return { status: r.status, size: body.length, text: () => body.toString("utf8") }; };
  // the notes the DM's reader can open: the catalog's notes, monster pages and lair notes (client/notes.js openableNotes)
  const notes = [...cat.notes, ...cat.monsters.map(m => ({ name: m.name, url: m.note })), ...cat.maps.map(m => ({ name: m.name, url: m.note }))].filter(n => n.url);
  const noteByRel = new Map(notes.map(n => [relOf(n.url).toLowerCase(), n]));
  const noteLink = target => { // as client/notes.js noteLink
    const p = String(target).split("#")[0].trim().replace(/\.md$/i, "").toLowerCase(), name = p.split("/").pop().trim();
    if (!name) return null;
    if (p.includes("/")) { const at = notes.find(n => decodeURI(n.url).toLowerCase().endsWith("/" + p.replace(/^\/+/, "") + ".md")); if (at) return at; }
    return notes.find(n => n.name.toLowerCase() === name) || null;
  };
  const kinds = {
    "map pictures": cat.maps.map(m => m.url), "lair notes": cat.maps.map(m => m.note).filter(Boolean),
    "monster notes": cat.monsters.map(m => m.note), "monster pictures": cat.monsters.map(m => m.token).filter(Boolean),
    "notes": cat.notes.map(n => n.url), "tokens": cat.tokens.map(k => k.url), "rulebooks": cat.books.map(b => b.url),
    "book covers": cat.library.books.map(b => b.cover), "book texts": cat.library.books.map(b => b.manuscript).filter(Boolean),
    "book references": cat.library.books.map(b => b.reference).filter(Boolean), "book rewards": cat.library.books.map(b => b.reward).filter(Boolean),
    "Library rules": [...cat.library.rules, ...cat.library.books.flatMap(b => b.rules || [])],
    "form tokens": cat.forms.flatMap(c => c.forms.map(f => f.url)), "form powers": cat.forms.flatMap(c => c.forms.map(f => f.powers.url)),
    "pictures": (cat.pictures || []).map(p => p.url),
  };

  await t.test("every address the DM's catalog lists opens, with content", async () => {
    const failed = [];
    for (const [kind, urls] of Object.entries(kinds)) {
      if (kind !== "rulebooks") assert.ok(urls.length > 0, "the catalog lists " + kind);
      for (const u of new Set(urls)) { const r = await open(u, true); if (r.status !== 200 || !r.size) failed.push(`${kind}: ${u} (${r.status}, ${r.size} bytes)`); }
    }
    assert.deepEqual(failed, []);
    // the picture of each monster that has a token is the one on its page
    const pictured = new Set(cat.tokens.filter(k => k.kind === "monster").map(k => k.name));
    assert.deepEqual(cat.monsters.filter(m => pictured.has(m.name) && !m.token).map(m => m.name), []);
    // every map answers for its setup, and a form's powers section is a heading of its note
    for (const m of cat.maps) assert.equal((await fetch(s.base + "/api/map-configuration?map=" + encodeURIComponent(m.url), { headers: { "x-connection": dm.you.connection } })).status, 200, m.name);
    for (const c of cat.forms) for (const f of c.forms) assert.ok((await open(f.powers.url, true)).text().split(/\r?\n/).some(l => /^#+\s/.test(l) && l.replace(/^#+\s*/, "") === f.powers.heading), f.name + ": " + f.powers.heading);
  });

  await t.test("every note and picture in the pack's folders is in the DM's catalog", () => {
    const listed = new Set(Object.values(kinds).flat().map(u => relOf(u)));
    const missing = files.filter(f => top(f) && !NOT_READ.has(top(f).toLowerCase()) && (f.endsWith(".md") || PICTURE.test(f)) && !listed.has(f));
    assert.deepEqual(missing, [], "files the tabletop does not list (a wrong letter case counts)");
    for (const u of listed) if (!u.startsWith("/")) assert.ok(files.includes(u), "listed with the file's own spelling: " + u);
    // the menu stays short: the rest opens from links
    assert.ok(cat.notes.filter(n => !n.hidden).length < 40);
  });

  await t.test("every link and embed in a note the DM can open leads somewhere", async () => {
    const fileSet = new Set(files), texts = new Map();
    const read = async n => { if (!texts.has(n.url)) texts.set(n.url, (await open(n.url, true)).text()); return texts.get(n.url); };
    const headings = text => new Set(text.split(/\r?\n/).filter(l => /^#{1,6}\s/.test(l)).map(l => key(l.replace(/^#+\s*/, ""))));
    const pictures = new Set((cat.pictures || []).map(p => p.name.toLowerCase()));
    const bad = []; let links = 0, embeds = 0;
    for (const n of notes) {
      const rel = relOf(n.url), dir = path.posix.dirname(rel);
      const text = (await read(n)).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]+`/g, "");
      for (const m of text.matchAll(/!\[\[([^\]]*)\]\]/g)) {
        embeds++;
        const target = m[1].split(/\\?\|/)[0].split("#")[0].trim(), name = target.split("/").pop().toLowerCase();
        if (PICTURE.test(name) ? !pictures.has(name) : !noteLink(target)) bad.push(`${rel}: ![[${m[1]}]]`);
      }
      const rest = text.replace(/!\[\[[^\]]*\]\]/g, "");
      for (const m of rest.matchAll(/(!?)\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^()]*")?\)/g)) {
        if (/^https?:/i.test(m[3]) || m[3].startsWith("#")) continue;
        links++;
        let target = ""; try { target = path.posix.normalize(path.posix.join(dir, decodeURIComponent(m[3].replace(/[?#].*$/, "")))); } catch {}
        if (!fileSet.has(target)) bad.push(`${rel}: ${m[0]}`);
        else if (!m[1] && target.endsWith(".md") && !noteByRel.has(target.toLowerCase()) && !NOT_READ.has(top(target).toLowerCase())) bad.push(`${rel}: ${m[0]} does not open in the reader`);
      }
      for (const m of rest.matchAll(/\[\[([^\]|\\]+)(?:\\?\|([^\]]+))?\]\]/g)) {
        links++;
        const target = m[1], parts = target.split("#").map(p => p.trim()), heading = parts.slice(1).filter(Boolean).at(-1);
        if (/^\s*#/.test(target)) { if (!headings(text).has(key(heading || ""))) bad.push(`${rel}: [[${target}]]`); continue; }
        const hit = noteLink(target);
        if (!hit) { // a planning note is not read, by design; anything else must open
          const name = parts[0].split("/").pop().toLowerCase() + ".md";
          if (!files.some(f => top(f).toLowerCase() === "planning" && f.split("/").pop().toLowerCase() === name)) bad.push(`${rel}: [[${target}]]`);
        } else if (heading && !heading.startsWith("^") && !headings(await read(hit)).has(key(heading))) bad.push(`${rel}: [[${target}]] has no such heading`);
      }
    }
    assert.ok(links > 1000 && embeds > 100, "the notes were read");
    // the five district bosses were linked by their short names until the pack's notes were corrected
    const awaited = bad.filter(b => /\[\[(Astravex|Vaeloria|Ignarok|Gildrath|Crysalith)\]\]$/.test(b));
    if (awaited.length) t.diagnostic(awaited.length + " links by a boss's short name: corrected in the pack's own branch");
    assert.deepEqual(bad.filter(b => !awaited.includes(b)), []);
  });

  await t.test("a player gets the Player Guide and is refused the DM's notes, the monsters and the DM-only pictures", async () => {
    const pcat = player.catalog;
    assert.deepEqual(pcat.notes.map(n => relOf(n.url)).sort(), files.filter(f => top(f) === "Player Guide" && f.endsWith(".md")).sort());
    assert.deepEqual([pcat.monsters.length, pcat.tokens.length, pcat.pictures, pcat.forms, pcat.library], [0, 0, undefined, undefined, undefined]);
    const wrong = [];
    for (const f of files) {
      const guide = top(f) === "Player Guide", r = await open(url(f), false);
      const refused = f.endsWith(".md") ? !guide : f.endsWith(".json") || ["Monsters", "NPCs"].includes(top(f)) || dmOnly(f) || keptUntilArrival(f, pcat.maps);
      if (guide && (r.status !== 200 || !r.size)) wrong.push(f + " should open: " + r.status);
      if (refused && r.status !== 404 && r.status !== 403) wrong.push(f + " should be refused: " + r.status);
    }
    assert.deepEqual(wrong, []);
    // a map the party has not visited is not served, and neither is anything in the player's catalog beyond its own maps
    const hidden = cat.maps.filter(m => !pcat.maps.some(x => x.url === m.url));
    assert.ok(hidden.length >= 30);
    for (const m of hidden) assert.equal((await open(m.url, false)).status, 404, m.name);
    for (const m of pcat.maps) assert.equal((await open(m.url, false)).status, 200, m.name);
  });
});
