// Run from repository root: node --test app/tests/winter-wonderland-player-guide.test.js
// A player reads the Winter Wonderland pack's player notes in the Guide (client/player-guide.js), on a running server with the
// pack mounted:
// - the player's catalog lists the Player Guide and its record sheets, the main guide first, and each opens for a player;
// - drawn by the Guide's reader, every link in them is a jump to a heading that note has, a link to a note of the player's
//   catalog (at a heading that note has, when it names one), or plain words; nothing drawn asks for a file a player is refused;
// - the guide's contents list jumps to each of its sections, and the record sheets open from its links.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { server, fetchTimed: fetch } = require("./server-test-kit.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const skip = !fs.existsSync(path.join(pack, "Player Guide")) && "the pack has no Player Guide";
const client = name => fs.readFileSync(path.join(__dirname, "..", "client", name), "utf8").replace(/\r/g, "");
const attr = v => v.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&amp;/g, "&");

function screen(s, query) {
  return s.connect(s.base + "/api/events?" + query, (res, done) => {
    let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => { rest += chunk; const i = rest.indexOf("\n\n"); if (i >= 0 && rest.startsWith("data: ")) { const m = JSON.parse(rest.slice(6, i)); if (m.type === "hello") done(m); } });
  });
}

test("a player opens the Winter Wonderland player notes in the Guide, and every link in them leads somewhere the player may go", { skip }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-winter-guide-")), data = path.join(root, "data");
  fs.mkdirSync(data);
  const s = server(t, { root, data, content: pack, books: path.join(data, "no-books") });
  await s.start();
  const dm = await screen(s, "role=dm&name=Test%20DM"), player = await screen(s, "role=player&name=Player%20One");
  const cat = player.catalog, handouts = player.state.handouts || [];
  // the page's own files, as a player's browser runs them
  const { PlayerGuide } = vm.runInNewContext(client("notes.js") + "\n" + client("player-guide.js") + "\n({ PlayerGuide })", { catalog: cat, isDM: () => false });
  const list = Array.from(PlayerGuide.list(cat, handouts)), urls = new Set(cat.notes.map(n => n.url));
  const open = async u => { const r = await fetch(s.base + u); return { status: r.status, text: await r.text() }; }; // no key, no session: a player

  assert.deepEqual(list.map(n => n.name), ["Player Guide", "Found Books Record", "Knowledge Progression Record"], "the main guide first, then the record sheets");
  assert.deepEqual(list.map(n => n.url).sort(), [...urls].sort(), "the Guide lists every note of the player's catalog");
  assert.ok(cat.notes.every(n => decodeURI(n.url).startsWith("/content/Player Guide/")), "a new game: only the Player Guide's notes");
  assert.ok(cat.notes.length < dm.catalog.notes.length && !cat.pictures && !cat.monsters.length, "the player's catalog stays the player's");

  const texts = new Map(), drawn = new Map();
  for (const n of list) {
    const r = await open(n.url);
    assert.equal(r.status, 200, n.name + " opens for a player");
    assert.ok(r.text.trim().length > 200, n.name + " has its text");
    texts.set(n.url, r.text);
    drawn.set(n.url, PlayerGuide.noteHtml(r.text, n.url, cat, handouts));
  }
  const headingsOf = u => new Set([...drawn.get(u).matchAll(/data-heading="([^"]*)"/g)].map(m => attr(m[1])));

  await t.test("every link is a heading the note has, a note of the player's catalog, or plain words", async () => {
    let jumps = 0, links = 0, written = 0;
    for (const n of list) {
      const html = drawn.get(n.url), own = headingsOf(n.url);
      written += (texts.get(n.url).match(/\[\[[^\]]+\]\]/g) || []).length;
      for (const m of html.matchAll(/<button type="button" class="hjump" data-jump="([^"]*)"/g)) { jumps++; assert.ok(own.has(attr(m[1])), `${n.name}: no heading "${m[1]}"`); }
      for (const m of html.matchAll(/<a ([^>]*)>/g)) {
        const note = (m[1].match(/data-note="([^"]*)"/) || [])[1], at = (m[1].match(/data-jump="([^"]*)"/) || [])[1];
        if (note === undefined) { assert.match(m[1], /^href="https?:\/\//, `${n.name}: a link that is not a note goes to the web (${m[1]})`); continue; }
        links++;
        assert.ok(urls.has(attr(note)), `${n.name}: a link to ${note}, which is not in the player's catalog`);
        if (at !== undefined) assert.ok(headingsOf(attr(note)).has(attr(at)), `${n.name}: ${note} has no heading "${at}"`);
      }
      // nothing drawn asks the server for a file: every address in the page is a note of the catalog
      for (const m of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) assert.ok(urls.has(attr(m[1])), `${n.name}: the page holds ${m[1]}`);
      assert.ok(!html.includes("<img"), n.name + ": no picture is drawn that the reader could not vouch for");
      assert.ok(!html.includes("[["), n.name + ": no link is left as written");
    }
    assert.ok(jumps >= 12 && links >= 8, `${jumps} heading links and ${links} note links of ${written} written`);
    assert.equal(jumps + links, written, "every link written in the player notes works; none had to become plain words");
  });

  await t.test("the guide's contents list jumps to each section, and the record sheets open from it", async () => {
    const guide = list[0], html = drawn.get(guide.url);
    const sections = [...texts.get(guide.url).matchAll(/^## (\d\d — .+)$/gm)].map(m => m[1].trim());
    assert.equal(sections.length, 12, "the guide's twelve sections");
    for (const title of sections) {
      const key = title.replace(/\s+/g, " ").toLowerCase();
      assert.ok(html.includes(`data-jump="${key.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`), "the contents list jumps to " + title);
      assert.ok(headingsOf(guide.url).has(key), "the section is there: " + title);
    }
    for (const sheet of list.slice(1)) {
      assert.ok(html.includes(`data-note="${sheet.url.replace(/&/g, "&amp;")}"`), "the guide links to " + sheet.name);
      assert.ok(drawn.get(sheet.url).includes("<table>"), sheet.name + " is drawn with its table");
    }
    assert.ok(drawn.get(list[1].url).includes(`data-note="${guide.url}"`), "a record sheet links back to the guide");
  });

  await t.test("a note outside the player's catalog stays the DM's: refused when asked for, and plain words when linked", async () => {
    const kept = dm.catalog.notes.filter(n => !urls.has(n.url));
    assert.ok(kept.length > 20);
    for (const n of kept.slice(0, 40)) assert.equal((await open(n.url)).status, 404, n.url + " is refused to a player");
    const names = kept.slice(0, 40).map(n => n.name), html = PlayerGuide.noteHtml(names.map(x => `- [[${x}]]`).join("\n"), list[0].url, cat, handouts);
    assert.ok(!html.includes("<a ") && !html.includes("/content/"), "links to the DM's notes carry no address");
    assert.equal((html.match(/<li>/g) || []).length, names.length);
  });
});
