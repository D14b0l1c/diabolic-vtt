// Run from repository root: node --test app/tests/player-guide.test.js
// The Guide (client/player-guide.js): a player's list of the campaign's player notes and the reader that opens them. The list
// and what a link or a picture becomes in the reader are pure and tested here with the note renderer (client/notes.js); the
// page is run with stand-in page pieces. What the server lists and serves is in winter-wonderland-player-guide.test.js.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = path.join(__dirname, "..", "client");
const read = name => fs.readFileSync(path.join(client, name), "utf8").replace(/\r/g, "");
const GUIDE = "/content/Player%20Guide/Player%20Guide.md", SHEET = "/content/Player%20Guide/Party%20Record.md", ATLAS = "/content/Player%20Guide/Atlas.md";
const RUMOURS = "/content/Storyline/Rumours.md", OPENING = "/content/Storyline/Opening%20scene.md";
// a player's catalog: the Player Guide folder, a note the campaign opens to players, and a handout the DM has shown
const CATALOG = { notes: [{ group: "Guides", name: "Party Record", url: SHEET }, { group: "Guides", name: "Atlas", url: ATLAS }, { group: "Guides", name: "Player Guide", url: GUIDE },
  { group: "Story", name: "Rumours", url: RUMOURS, extra: true, players: true }, { group: "Story", name: "Opening scene", url: OPENING, extra: true, players: true }] };
const HANDOUTS = [{ kind: "note", name: "Opening scene", url: OPENING, pictures: ["/content/Artwork/Elder.png"] }, { kind: "picture", name: "Relic", url: "/content/Artwork/Relic%20Card.webp" }];
// the two files as a player's browser has them (no DM, a player's catalog)
const load = (catalog = CATALOG, isDM = false) => vm.runInNewContext(read("notes.js") + "\n" + read("player-guide.js") + "\n({ PlayerGuide, inline, md, refNoteHtml })", { catalog, isDM: () => isDM });
const { PlayerGuide: G, inline, md } = load();
const html = (text, cat = CATALOG, handouts = HANDOUTS) => G.noteHtml(text, GUIDE, cat, handouts);

test("the list: the main guide first, the rest of the Player Guide folder by name, then the other player notes; a shown handout is not listed twice", () => {
  assert.deepEqual(Array.from(G.list(CATALOG, HANDOUTS), n => n.name), ["Player Guide", "Atlas", "Party Record", "Rumours"]);
  assert.deepEqual(Array.from(G.list(CATALOG, []), n => n.name), ["Player Guide", "Atlas", "Party Record", "Rumours", "Opening scene"], "before it is under Handouts, a player note is listed");
  assert.deepEqual(Array.from(G.list({ notes: [{ name: "Zeal", url: "/content/Player%20Guide/Zeal.md" }, { name: "Player's Guide", url: "/content/Player%20Guide/Player's%20Guide.md" }] }), n => n.name), ["Player's Guide", "Zeal"]);
  for (const none of [undefined, null, {}, { notes: [] }, { notes: [null, { name: "x" }, { name: "Web", url: "https://elsewhere/a.md" }, { name: "Climb", url: "/content/Player%20Guide/../DM%20Secrets/Plan.md" }, { name: "Picture", url: "/content/Player%20Guide/a.png" }] }])
    assert.deepEqual(Array.from(G.list(none, [])), [], "nothing to list: no Guide");
  const buttons = G.listHtml([{ name: "A <b> & \"c\"", url: GUIDE }, { name: "Atlas", url: ATLAS }], ATLAS);
  assert.match(buttons, /<button type="button" class="mini" data-guide="\/content\/Player%20Guide\/Player%20Guide\.md" aria-pressed="false">A &lt;b&gt; &amp; &quot;c&quot;<\/button>/);
  assert.match(buttons, /data-guide="\/content\/Player%20Guide\/Atlas\.md" aria-pressed="true">Atlas</);
});

test("a heading link jumps to a heading the note has; a link to a heading it does not have is plain words", () => {
  const out = html("# Guide\n\n## Contents\n\n1. [[#01 — Welcome]]\n2. [[#Combat|Fighting]]\n3. [[#Nowhere]]\n\n## 01 — Welcome\n\nHello.\n\n### Combat\n\nRoll.\n");
  assert.match(out, /<button type="button" class="hjump" data-jump="01 — welcome">01 — Welcome<\/button>/);
  assert.match(out, /<button type="button" class="hjump" data-jump="combat">Fighting<\/button>/);
  assert.match(out, /<li>Nowhere<\/li>/);
  assert.match(out, /<summary data-heading="01 — welcome">/);
  assert.match(out, /<h5 data-heading="combat">/);
});

test("a link to a note of the player's catalog opens it, with the heading it names; a link to anything else is plain words with no address", () => {
  const out = html("See [[Party Record]], [[Atlas#The North|the north]], [[Player Guide/Atlas]], [the sheet](Party%20Record.md) and [[Opening scene]].\n\n" +
    "Not yours: [[DM Guide]], [[DM Secrets/DM Guide|the plan]], [[Frost Wraith#Tactics]], [notes](../DM%20Secrets/DM%20Guide.md), [a lair](/content/Lairs/01%20Village.md), ![[Frost Wraith]].\n");
  assert.match(out, /<a class="wl" href="\/content\/Player%20Guide\/Party%20Record\.md" data-note="\/content\/Player%20Guide\/Party%20Record\.md">Party Record<\/a>/);
  assert.match(out, /<a class="wl" href="\/content\/Player%20Guide\/Atlas\.md" data-note="\/content\/Player%20Guide\/Atlas\.md" data-jump="the north">the north<\/a>/);
  assert.match(out, /data-note="\/content\/Player%20Guide\/Party%20Record\.md">the sheet<\/a>/);
  assert.match(out, /data-note="\/content\/Storyline\/Opening%20scene\.md">Opening scene<\/a>/, "a shown handout opens from a link");
  assert.equal((out.match(/<a /g) || []).length, 5);
  assert.match(out, /Not yours: DM Guide, the plan, Frost Wraith#Tactics, notes, a lair, \.<\/p>/);
  assert.ok(!/DM%20Secrets|Lairs|\.\.\//.test(out), "no address of a note the player may not open is in the page");
  // the same text for somebody with no notes at all, and the handout before it is shown
  const none = html("[[Rumours]] and [the talk](../Storyline/Rumours.md)", { notes: [] }, []);
  assert.ok(!none.includes("<a "), none);
  assert.ok(!html("[[Opening scene]]", { notes: CATALOG.notes.filter(n => n.url !== OPENING) }, []).includes("<a "));
  // a web link is still a link that opens elsewhere; a script address never is
  assert.match(html("[site](https://example.org/x)"), /<a href="https:\/\/example\.org\/x" target="_blank" rel="noopener noreferrer">site<\/a>/);
  assert.ok(!html("[x](javascript:alert(1))").includes("<a "));
});

test("a picture is drawn only where the player may load it: under Player Guide, or one the DM has shown", () => {
  const out = html("![map](images/Route.png)\n\n![card](/content/Artwork/Relic%20Card.webp)\n\n![[Elder.png|200]]\n\n![[Relic Card.webp]]\n\n" +
    "![boss](/content/Monsters/images/Frost%20Wraith.png)\n\n![[Frost Wraith.png]]\n\n![kept](../Artwork/Secret.png)\n\n[the art](../Artwork/Secret.png) and [a file](images/Rules.pdf)\n");
  const drawn = [...out.matchAll(/<img class="note-img" src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(drawn, ["/content/Player%20Guide/images/Route.png", "/content/Artwork/Relic%20Card.webp", "/content/Artwork/Elder.png", "/content/Artwork/Relic%20Card.webp"]);
  assert.match(out, /alt="elder" width="200"/);
  assert.ok(!/Frost|Secret/.test(out), "a picture the player may not load leaves no address behind");
  assert.match(out, /<p>the art and <a href="\/content\/Player%20Guide\/images\/Rules\.pdf" target="_blank" rel="noopener noreferrer">a file<\/a><\/p>/);
  assert.ok(!html("![card](/content/Artwork/Relic%20Card.webp)\n\n![[Elder.png]]", CATALOG, []).includes("<img"), "nothing shown yet: nothing drawn");
  assert.equal(G.may("/content/Player%20Guide/a.png", {}, []), true);
  assert.equal(G.may("/content/player%20guide/../DM%20Secrets/a.png", {}, []), false);
  assert.equal(G.may("/content/Player%20Guide", {}, []), false);
  assert.equal(G.may(RUMOURS, CATALOG, []), true);
  assert.equal(G.may("/content/Storyline/Other.md", CATALOG, HANDOUTS), false);
  assert.equal(G.may("https://elsewhere/content/Player%20Guide/a.png", CATALOG, HANDOUTS), false);
  assert.deepEqual(Array.from(G.pictures(HANDOUTS), p => [p.name, p.url]), [["elder.png", "/content/Artwork/Elder.png"], ["relic card.webp", "/content/Artwork/Relic%20Card.webp"]]);
});

test("the reader's options change nothing for the other readers: a player's handout and the DM's Reference draw as before", () => {
  // a player's screen without the options: no note opens, as before
  assert.equal(inline("[[Party Record]] [[#Combat]] ![[Elder.png]]"), "Party Record Combat ");
  assert.equal(md("See [[Atlas#The North]]."), "<p>See Atlas#The North.</p>");
  // the DM's: every note of the DM's catalog and its pictures, drawn as they always were
  const dm = load({ notes: [{ name: "DM Guide", url: "/content/DM%20Secrets/DM%20Guide.md" }], monsters: [], maps: [], pictures: [{ name: "Elder.png", url: "/content/Artwork/Elder.png" }] }, true);
  assert.equal(dm.inline("[[DM Guide]]"), '<a class="wl" href="/content/DM%20Secrets/DM%20Guide.md" data-note="/content/DM%20Secrets/DM%20Guide.md">DM Guide</a>');
  assert.equal(dm.inline("[[DM Guide#Door 4|door]]"), '<a class="wl" href="/content/DM%20Secrets/DM%20Guide.md" data-note="/content/DM%20Secrets/DM%20Guide.md">door</a>');
  assert.match(dm.inline("![[Elder.png]]"), /<img class="note-img" src="\/content\/Artwork\/Elder\.png"/);
  assert.match(dm.inline("[a lair](/content/Lairs/01%20Village.md)"), /<a href="\/content\/Lairs\/01%20Village\.md" target="_blank"/);
});

// ---------- the page ----------
function node(tag) {
  const el = { tag, hidden: false, open: false, dataset: {}, classList: { contains: c => (el.className || "").split(" ").includes(c) }, className: "", textContent: "", listeners: {}, markup: [], parts: {},
    set innerHTML(v) { el.markup.push(String(v)); el.html = String(v); }, get innerHTML() { return el.html || ""; },
    addEventListener(type, fn) { el.listeners[type] = fn; }, focus() { el.focused = (el.focused || 0) + 1; }, scrollIntoView(o) { el.scrolled = o; },
    querySelector(q) { return el.parts[q] || (q === "details.stage" ? null : (el.parts[q] = node(q))); }, querySelectorAll: () => [] };
  return el;
}
function page(role, catalog, state, texts = {}) {
  const box = node("section"), asked = [], jumps = [];
  const ctx = vm.createContext({ $: q => (q === "#playerGuide" ? box : null), document: { activeElement: null }, state, catalog, isDM: () => role === "dm", renderAll: () => {},
    fetch: url => { asked.push(url); return Promise.resolve({ ok: url in texts, text: () => Promise.resolve(texts[url] || "") }); } });
  vm.runInContext(read("notes.js") + "\n" + read("player-guide.js") + "\njumpToHeading = (c, root) => { jumps.push(c.dataset.jump); return true; };", Object.assign(ctx, { jumps }));
  const click = target => box.listeners.click({ target: { closest: q => (q === target.q ? target : null) }, preventDefault() { target.prevented = true; } });
  return { box, asked, jumps, ctx, click, draw: () => vm.runInContext("renderAll()", ctx), open: (url, jump) => vm.runInContext("PlayerGuide.open", ctx)(url, jump) };
}

test("the page: a Guide for a player with notes to read, none for the DM or a campaign without player notes", () => {
  const p = page("player", CATALOG, { handouts: HANDOUTS });
  p.draw();
  assert.equal(p.box.hidden, false);
  assert.match(p.box.markup[0], /^<details class="pj pg"><summary><\/summary>/);
  assert.equal(p.box.parts.summary.textContent, "Guide (4)");
  assert.equal((p.box.parts[".pg-list"].html.match(/<button /g) || []).length, 4);
  assert.equal(p.box.parts[".pg-reader"].hidden, true);
  p.draw(); p.draw();
  assert.equal(p.box.markup.length, 1, "a state update does not redraw an unchanged Guide");
  assert.equal(p.box.parts[".pg-list"].markup.length, 1);
  assert.deepEqual(p.asked, [], "nothing is fetched until a note is chosen");
  for (const [role, cat] of [["dm", CATALOG], ["player", { notes: [] }], ["player", {}]]) { const q = page(role, cat, {}); q.draw(); assert.equal(q.box.hidden, true); assert.deepEqual(q.box.markup, []); }
});

test("the page: choosing a note reads it into the reader; a link opens another note of the catalog at its heading and nothing else", async () => {
  const p = page("player", CATALOG, { handouts: HANDOUTS }, { [GUIDE]: "# Guide\n\n## Contents\n\n[[#Combat]] [[Atlas#The North]] [[DM Guide]]\n\n## Combat\n\nRoll.\n", [ATLAS]: "# Atlas\n\n## The North\n\nSnow.\n" });
  p.draw();
  p.click({ q: "button[data-guide]", dataset: { guide: GUIDE } });
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(p.asked, [GUIDE]);
  const reader = p.box.parts[".pg-reader"], body = p.box.parts[".pg-body"], title = p.box.parts[".pg-title"];
  assert.equal(reader.hidden, false);
  assert.equal(title.textContent, "Player Guide");
  assert.equal(title.focused, 1, "the reader's title takes the focus");
  assert.match(body.html, /class="hjump" data-jump="combat"/);
  assert.match(body.html, /data-note="\/content\/Player%20Guide\/Atlas\.md" data-jump="the north"/);
  assert.ok(!body.html.includes("DM%20") && body.html.includes("DM Guide"));
  assert.match(p.box.parts[".pg-list"].html, /Player%20Guide\.md" aria-pressed="true"/);
  // a heading link of the open note
  const jump = { q: "button.hjump[data-jump]", dataset: { jump: "combat" } };
  p.click(jump);
  assert.deepEqual(p.jumps, ["combat"]); assert.equal(jump.prevented, true);
  // a link to another note: opened here, never followed by the browser
  const link = { q: "a.wl[data-note]", dataset: { note: ATLAS, jump: "the north" } };
  p.click(link);
  await new Promise(r => setTimeout(r, 5));
  assert.equal(link.prevented, true);
  assert.deepEqual(p.asked, [GUIDE, ATLAS]);
  assert.equal(title.textContent, "Atlas");
  assert.deepEqual(p.jumps, ["combat", "the north"]);
  // an address that is not in the catalog (a stale or forged link) is not asked for
  const forged = { q: "a.wl[data-note]", dataset: { note: "/content/DM%20Secrets/DM%20Guide.md" } };
  p.click(forged);
  await new Promise(r => setTimeout(r, 5));
  assert.equal(forged.prevented, true);
  assert.deepEqual(p.asked, [GUIDE, ATLAS]);
  assert.equal(await p.open("/content/DM%20Secrets/DM%20Guide.md"), false);
  // closing empties the reader
  p.click({ q: "button[data-guide-close]" });
  assert.equal(reader.hidden, true); assert.equal(body.html, "");
  // a note the players no longer have (a handout taken back) is closed at the next update
  await p.open(OPENING);
  assert.equal(title.textContent, "Opening scene");
  p.ctx.catalog.notes = CATALOG.notes.filter(n => n.url !== OPENING); p.ctx.state.handouts = [];
  p.draw();
  assert.equal(reader.hidden, true);
});
