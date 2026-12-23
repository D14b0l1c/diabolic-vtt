// How campaign notes and room scenes are shown to the DM: the Markdown renderer and section helpers (client/notes.js),
// the lair stages and clue tracker (client/story.js), the room scene summary (client/encounter-controls.js),
// room checks, the monster card and the reference menu.
// Run from the repository root: node --test app/tests/note-display.test.js
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const client = f => fs.readFileSync(path.join(__dirname, "../client", f), "utf8");
const camp = path.join(__dirname, "../../campaigns/halloween-haunted-mansion");
const campText = f => fs.readFileSync(path.join(camp, f), "utf8");
const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
const Scaling = require("../client/scaling.js");
const scenes = JSON.parse(campText("content/room-scenes.json")).rooms;
// lairs by title: their file numbers follow the Devil's Die (halloween-lairs.js)
const { lairName, lairNote } = require("./halloween-lairs.js");
const CRYPT = lairName("Skeleton Bone Crypt"), REAPER = lairName("Grim Reaper Crossroad");

const NOTE_API = "({ esc, stripFront, normNote, section, sections, noteIntro, inline, md, sceneStages, noteLink, menuNotes, contentUrl, safeHref, headingKey, refNoteHtml, jumpToHeading })";
// notes.js as the DM's browser has it: a catalog of notes it can open
const dmCatalog = {
  notes: [{ group: "Story & rules", name: "Storyline", url: "/content/Story%20&%20Rules/Storyline.md" },
    { group: "Guides", name: "Dungeon Master's Guide", url: "/content/Dungeon%20Master's%20Guide.md" }],
  monsters: [{ name: "Skeleton", note: "/content/Monsters/Skeleton.md", lair: lairNote(CRYPT) }],
  maps: [{ name: CRYPT, url: "/map7", note: lairNote(CRYPT) }]
};
const notes = vm.runInNewContext(client("notes.js") + "\n" + NOTE_API, { catalog: dmCatalog, isDM: () => true });
// the same script where there is nothing to open (no catalog)
const bare = vm.runInNewContext(client("notes.js") + "\n" + NOTE_API, {});
const count = (html, re) => (html.match(re) || []).length;

// ---------- A3: numbered lists ----------
test("a numbered list is an ordered list that keeps its numbers", () => {
  assert.equal(notes.md("1. Declare groups\n2. Commit doors\n3. Build monsters"), "<ol><li>Declare groups</li><li>Commit doors</li><li>Build monsters</li></ol>");
  assert.equal(notes.md("4. Resolve all groups\n5. Resolve collection"), '<ol start="4"><li>Resolve all groups</li><li>Resolve collection</li></ol>');
  // steps separated by blank lines keep their own numbers
  assert.equal(notes.md("1. One\n\n2. Two"), '<ol><li>One</li></ol><ol start="2"><li>Two</li></ol>');
  assert.equal(notes.md("- a\n* b"), "<ul><li>a</li><li>b</li></ul>");
  const guide = notes.md(campText("DM Secrets/Dungeon Master's Guide.md"));
  assert.match(guide, /<ol><li>Declare all groups/);
});

// ---------- A4: task items, rules, links, code, images, nested lists, wikilinks, intro ----------
test("task items are disabled checkboxes, not literal brackets", () => {
  const html = notes.md("- [ ] Resolve links\n- [x] Verify files\n- plain");
  assert.equal(html, '<ul><li class="task"><label><input type="checkbox" disabled> Resolve links</label></li><li class="task"><label><input type="checkbox" disabled checked> Verify files</label></li><li>plain</li></ul>', "each task box is named by its own text");
  assert.ok(!notes.md(campText("Planning/Campaign Release Review.md")).includes("[ ]"));
});

test("a --- line is a rule, and a note that opens with one keeps its text", () => {
  assert.equal(notes.md("above\n\n---\n\nbelow"), "<p>above</p><hr><p>below</p>");
  assert.equal(notes.md("***\n___"), "<hr><hr>");
  assert.equal(notes.md("---\nnot front matter\n---\nrest"), "<hr><p>not front matter</p><hr><p>rest</p>");
});

test("links open safely: http, https and relative targets only", () => {
  assert.equal(notes.inline("See [the rules](https://example.org/a?b=1&c=2) now"),
    'See <a href="https://example.org/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">the rules</a> now');
  assert.equal(notes.inline("[guide](docs/guide.html)"), '<a href="docs/guide.html" target="_blank" rel="noopener noreferrer">guide</a>');
  for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "vbscript:x", "//evil.example/x", "/\\evil.example", "file:///etc/passwd"]) {
    const html = notes.inline(`[click **me**](${bad})`);
    assert.equal(html, "click <b>me</b>", bad);
  }
  // nothing a note writes can leave its attribute or become a tag
  const hostile = notes.md('[x](https://a.example/"onmouseover="alert(1))\n\n<img src=x onerror=alert(1)> [[<b>|<i>]] `<script>`');
  assert.ok(!/<(img|script|b>|i>)/.test(hostile.replace(/<\/?(p|a|code)\b[^>]*>/g, "")), hostile);
  assert.ok(!/"onmouseover=/.test(hostile), hostile);
});

test("a link to a note file opens that note in the app when the app can open it", () => {
  const html = notes.inline("[Dungeon Master's Guide](Dungeon%20Master's%20Guide.md)", { base: "/content/00%20Campaign%20Home.md" });
  assert.equal(html, `<a class="wl" href="/content/Dungeon%20Master's%20Guide.md" data-note="/content/Dungeon%20Master's%20Guide.md">Dungeon Master's Guide</a>`);
});

test("backticks are inline code and keep their text literal", () => {
  assert.equal(notes.inline("Run `node --test app/tests/*.test.js` first"), "Run <code>node --test app/tests/*.test.js</code> first");
  assert.equal(notes.inline("`**not bold** [[not a link]] <b>`"), "<code>**not bold** [[not a link]] &lt;b></code>");
});

test("an image is shown only when its path stays inside the served campaign folder", () => {
  const home = "/content/00%20Campaign%20Home.md";
  assert.equal(notes.inline("![Halloween Haunted Mansion](Handouts/Mansion%20Cover.webp)", { base: home }),
    '<img class="note-img" src="/content/Handouts/Mansion%20Cover.webp" alt="Halloween Haunted Mansion" loading="lazy">');
  assert.equal(notes.inline("![map](images/a.png)", { base: "/content/Lairs/07%20Skeleton%20Bone%20Crypt.md" }), '<img class="note-img" src="/content/Lairs/images/a.png" alt="map" loading="lazy">');
  for (const src of ["../../state.json", "../secret.png", "%2e%2e/%2e%2e/x.png", "https://evil.example/x.png", "//evil.example/x.png", "javascript:alert(1)", "/uploads/x.png", "notes.md", "a%2F..%2F..%2Fx.png"])
    assert.equal(notes.inline(`before ![alt](${src}) after`, { base: home }), "before  after", src);
  // without the note's own address a relative path cannot be placed
  assert.equal(notes.inline("![a](Handouts/x.png)"), "");
  assert.equal(notes.inline("![a](/content/Handouts/x.png)"), '<img class="note-img" src="/content/Handouts/x.png" alt="a" loading="lazy">');
  // the real home note: its cover picture is rendered, and Obsidian embeds are still dropped without leaving an empty paragraph
  assert.match(notes.md(campText("00 Campaign Home.md"), { base: home }), /<img class="note-img" src="\/content\/Handouts\/Mansion%20Cover\.webp"/);
  assert.equal(notes.md("![[07 Skeleton Bone Crypt map.webp]]"), "");
});

test("an Obsidian embed is drawn from the catalog's pictures, or links to a note the DM can open", () => {
  const cat = { ...dmCatalog, pictures: [{ name: "Old Gate.png", url: "/content/Artwork/Old%20Gate.png" }] };
  const dm = vm.runInNewContext(client("notes.js") + "\n" + NOTE_API, { catalog: cat, isDM: () => true });
  const img = '<img class="note-img" src="/content/Artwork/Old%20Gate.png" alt="old gate" loading="lazy">';
  assert.equal(dm.md("![[Old Gate.png]]"), "<p>" + img + "</p>");
  // by file name whatever the folder or the letter case, and with Obsidian's width (escaped inside a table)
  assert.equal(dm.inline("![[Artwork/old gate.PNG]]"), img);
  assert.equal(dm.inline("![[Old Gate.png|200]]"), img.replace(" loading", ' width="200" loading'));
  assert.match(dm.md("| Map |\n|---|\n| ![[Old Gate.png\\|200]] |"), /<td><img class="note-img" src="\/content\/Artwork\/Old%20Gate\.png" alt="old gate" width="200" loading="lazy"><\/td>/);
  // a width that is not a plain number is left out, and nothing typed into an embed reaches the page as markup
  assert.equal(dm.inline('![[Old Gate.png|200" onerror="x]]'), img);
  assert.equal(dm.inline('![[Old Gate.png" onerror="x]]'), "");
  // a picture the catalog does not name, and an embed of nothing, are dropped as before
  assert.equal(dm.md("![[Unknown.png]]"), "");
  assert.equal(dm.md("![[]]"), "");
  // an embedded note becomes a link to it when the DM can open it
  assert.equal(dm.inline("![[Storyline]]"), '<a class="wl" href="/content/Story%20&amp;%20Rules/Storyline.md" data-note="/content/Story%20&amp;%20Rules/Storyline.md">Storyline</a>');
  assert.equal(dm.inline("![[No Such Note]]"), "");
  // a player's reader has no pictures to draw from and no notes to open
  const player = vm.runInNewContext(client("notes.js") + "\n" + NOTE_API, { catalog: cat, isDM: () => false });
  assert.equal(player.md("![[Old Gate.png]] ![[Storyline]]"), "");
  assert.equal(bare.md("![[Old Gate.png]]"), "");
});

test("a list indented under an item is nested inside it, two levels deep", () => {
  const html = notes.md("- Fight\n  - two Skeletons\n    1. first\n    2. second\n  - one Choir\n- Exit");
  assert.equal(html, "<ul><li>Fight<ul><li>two Skeletons<ol><li>first</li><li>second</li></ol></li><li>one Choir</li></ul></li><li>Exit</li></ul>");
  assert.equal(notes.md("1. Step\n\t- detail"), "<ol><li>Step<ul><li>detail</li></ul></li></ol>");
});

test("a wikilink is clickable when it names a note the app can open, plain text otherwise", () => {
  const story = '<a class="wl" href="/content/Story%20&amp;%20Rules/Storyline.md" data-note="/content/Story%20&amp;%20Rules/Storyline.md">';
  assert.equal(notes.inline("Use [[Storyline]]."), `Use ${story}Storyline</a>.`);
  assert.equal(notes.inline("[[Storyline|the **story**]]"), `${story}the <b>story</b></a>`);
  assert.equal(notes.inline("[[Story & Rules/Storyline#Alistair clues|clues]]"), `${story}clues</a>`);
  assert.equal(notes.inline("D4 [[Skeleton]] per group"), 'D4 <a class="wl" href="/content/Monsters/Skeleton.md" data-note="/content/Monsters/Skeleton.md">Skeleton</a> per group');
  assert.equal(notes.inline("See [[Lair Run]] and [[Lair Run|a fresh note]]"), "See Lair Run and a fresh note");
  assert.equal(notes.noteLink("dungeon master's guide"), "/content/Dungeon%20Master's%20Guide.md");
  // a table cell can hold an aliased wikilink written the Obsidian way
  assert.match(notes.md("| a | b |\n|---|---|\n| [[Storyline\\|story]] | x |"), /<td><a class="wl"[^>]*>story<\/a><\/td><td>x<\/td>/);
  // no catalog (a player's screen, or before it loads): always plain text
  assert.equal(bare.inline("Use [[Storyline]] and [[Storyline|the story]]."), "Use Storyline and the story.");
  const player = vm.runInNewContext(client("notes.js") + "\n" + NOTE_API, { catalog: dmCatalog, isDM: () => false });
  assert.equal(player.inline("Use [[Storyline]]."), "Use Storyline.");
});

test("the lines above a note's first section are kept", () => {
  const lair = campText(`Lairs/${CRYPT}.md`);
  const intro = notes.noteIntro(lair);
  assert.match(intro, /^\*\*Monster:\*\* \[\[Skeleton\]\] · \*\*Essence:\*\* Essence of Undeath/);
  assert.ok(!/^# /m.test(intro) && !/Scene/.test(intro));
  const html = notes.md(intro, { base: dmCatalog.maps[0].note });
  assert.equal(html, '<p><b>Monster:</b> <a class="wl" href="/content/Monsters/Skeleton.md" data-note="/content/Monsters/Skeleton.md">Skeleton</a> · <b>Essence:</b> Essence of Undeath</p>');
  assert.equal(notes.noteIntro("# T\n\n**DM only.** Keep secret.\n\n## One\nbody"), "**DM only.** Keep secret.");
  assert.equal(notes.noteIntro("## One\nbody"), "");
});

// ---------- A5: section() ----------
test("a section ends at the next heading of the same or a higher level", () => {
  const text = "# Note\n## Scene\nscene text\n### Stage\nstage text\n## Encounter setup\nsetup text\n### Twists\ntwist text\n## Repeat visits\nrepeat text\n# Other\nother";
  assert.equal(notes.section(text, "Encounter setup"), "setup text\n### Twists\ntwist text");
  assert.equal(notes.section(text, "Stage"), "stage text");
  assert.equal(notes.section(text, "Repeat visits"), "repeat text");
  assert.equal(notes.section(text, "Missing"), "");
});

test("the callers of section() get their own section from the real notes", () => {
  // monster card: "Lair encounter setup" stops before "Repeat visits"
  const setup = notes.section(campText(`Lairs/${CRYPT}.md`), "Encounter setup");
  assert.match(setup, /Each group rolls D6/);
  assert.match(setup, /Skull choir/);
  assert.ok(!/Repeat visits|Bone Lock/.test(setup), setup);
  // a lair whose setup has its own sub-headings keeps them
  const vampire = notes.section(campText(`Lairs/${lairName("Vampire Lair")}.md`), "Encounter setup");
  assert.ok(vampire.trim().length > 0);
  assert.ok(!/^## /m.test(vampire));
  // clue tracker: exactly the five milestone rows, without relying on a row limit
  const clues = notes.section(campText("Story & Rules/Storyline.md"), "Alistair clues");
  const rows = clues.split("\n").filter(l => /^\|\s*\d/.test(l));
  assert.equal(rows.length, 5);
  assert.ok(!/Clue delivery/.test(clues));
  const story = client("story.js");
  assert.match(story, /section\(await getNote\(story && story\.url\), "Alistair clues"\)/);
});

// ---------- A13: Windows line endings ----------
test("front matter and sections survive Windows line endings", () => {
  const lf = "---\ntype: \"lair\"\ntags:\n  - \"dnd\"\n---\n# Title\n\n**Monster:** X\n\n## Scene\n1. one\n2. two\n\n## Next\nmore\n";
  const crlf = lf.replace(/\n/g, "\r\n");
  assert.equal(notes.stripFront(crlf), "# Title\n\n**Monster:** X\n\n## Scene\n1. one\n2. two\n\n## Next\nmore\n");
  assert.equal(notes.md(crlf), notes.md(lf));
  assert.ok(!notes.md(crlf).includes("type:"));
  assert.deepEqual(notes.sections(crlf, 2), notes.sections(lf, 2));
  assert.equal(notes.section(crlf, "Scene"), "1. one\n2. two\n");
  assert.equal(notes.noteIntro(crlf), "**Monster:** X");
  assert.equal(notes.stripFront("﻿---\r\na: 1\r\n---\r\nbody"), "body");
  assert.equal(notes.stripFront("---\na: 1\n---"), "");
  // a real note, both ways
  const real = campText(`Lairs/${CRYPT}.md`).replace(/\r\n/g, "\n");
  assert.equal(notes.md(real.replace(/\n/g, "\r\n")), notes.md(real));
  assert.ok(!notes.md(real).includes("campaign:"));
});

// ---------- A2 and A1: lair stages and read-aloud text ----------
// story.js with a page around it, showing one room's note
async function roomNotes(file, state = {}) {
  const name = file.replace(/^Lairs\//, "").replace(/\.md$/, ""), note = "/content/" + encodeURI(file);
  const boxes = {}, el = id => boxes[id] = boxes[id] || { id, innerHTML: "", textContent: "", options: [], addEventListener() {}, querySelector: () => null };
  const context = vm.createContext({
    $: sel => el(sel), document: { addEventListener() {}, querySelectorAll: () => [] },
    localStorage: { getItem: () => null, setItem() {} },
    state: { campaign: {}, ...state }, isDM: () => true,
    catalog: { ...dmCatalog, maps: [{ name, url: "/map", note }], monsters: [{ name: "Skeleton", note: "/content/Monsters/Skeleton.md", lair: lairNote(CRYPT) }] },
    fetch: async url => ({ ok: true, text: async () => campText(decodeURI(url.replace(/^\/content\//, ""))) })
  });
  vm.runInContext(client("notes.js") + "\n" + client("story.js"), context);
  await vm.runInContext('storyMap = "/map"; drawRoomNotes()', context);
  return el("#roomNotes").innerHTML;
}
const stageTitles = html => [...html.matchAll(/<details class="stage" data-key="([^"]*)"/g)].map(m => m[1]);

test("a Scene without sub-headings is split into one stage per named bullet, read-aloud first (the Skeleton lair)", async () => {
  const html = await roomNotes(`Lairs/${CRYPT}.md`);
  const scene = stageTitles(html).filter(k => k.startsWith("Scene"));
  assert.deepEqual(scene, ["Read aloud", "Puzzle / counterplay", "Fight", "Essence", "Clue", "Exit"].map(t => "Scene — DM runbook / " + t));
  // the read-aloud stage holds the whole quote: the read-aloud text, then the gentler line set apart
  const read = html.slice(html.indexOf("Scene — DM runbook / Read aloud"), html.indexOf("Scene — DM runbook / Puzzle"));
  assert.match(read, /<blockquote class="readaloud"><p>(<i>Read aloud:<\/i> )?Rows of empty skulls turn as you enter\./);
  assert.match(read, /<\/p><p class="gentler"><i>Turn it down:<\/i> [^<]+<\/p><\/blockquote>/);
  assert.equal(count(read, /<p/g), 2);
  assert.equal(count(html, /class="readaloud"/g), 1);
  // each stage holds its own bullet text and nothing is lost
  const fight = html.slice(html.indexOf("Scene — DM runbook / Fight"), html.indexOf("Scene — DM runbook / Essence"));
  assert.match(fight, /<div class="note-body"><p>D4 <a class="wl"[^>]*>Skeleton<\/a> per committed group/);
  assert.match(html, /<div class="note-body"><p>D20 result 12\. The map is 18 squares across and 18 rows down;/);
  assert.match(html, /<p>bone-key arch opens to hall\.<\/p>/);
  // the line above the first section is shown, and the other sections stay as they were
  assert.match(html, /^<div class="note-body note-intro"><p><b>Monster:<\/b>/);
  assert.ok(stageTitles(html).includes("Encounter setup"));
  assert.ok(stageTitles(html).includes("Repeat visits"));
});

test("every lair without sub-headings gets several Scene stages; lairs with them keep theirs", async () => {
  for (const f of fs.readdirSync(path.join(camp, "Lairs")).filter(f => /^\d\d .*\.md$/.test(f))) {
    const html = await roomNotes("Lairs/" + f), scene = stageTitles(html).filter(k => /^Scene/.test(k));
    assert.ok(scene.length >= 4, `${f}: ${scene.length} Scene stages`);
    assert.equal(new Set(stageTitles(html)).size, stageTitles(html).length, f + ": stage keys are unique");
    if (/^\d\d (Start|Vampire Lair)\.md$/.test(f)) assert.ok(scene.length >= 7 && !scene.some(k => k.endsWith(" / Read aloud")), f + " keeps its own sub-heading stages");
    else assert.ok(scene.some(k => k.endsWith(" / Read aloud")), f + " has a read-aloud stage");
    assert.ok(count(html, /class="readaloud"/g) >= 1, f + " highlights its read-aloud text");
  }
});

test("sceneStages only splits a body shaped as named bullets", () => {
  const s = notes.sceneStages("Lead in.\n\n> Quote one.\n> Quote two.\n\n- **Trap (hard):** spikes\n  - sub point\n- **Exit**: door\n- **Exit:** window\n\nAfter.\n\n> a later quote");
  assert.equal(s.intro, "Lead in.");
  assert.deepEqual([...s.stages.map(x => x.title)], ["Read aloud", "Trap (hard)", "Exit", "Exit (2)"]);
  assert.equal(s.stages[0].body, "> Quote one.\n> Quote two.");
  assert.equal(s.stages[0].readAloud, true);
  assert.equal(s.stages[1].body, "spikes\n  - sub point");
  assert.equal(s.outro, "After.\n\n> a later quote");
  assert.equal(notes.sceneStages("Just prose.\n\n- a plain bullet\n- another"), null);
  assert.equal(notes.sceneStages("- **Only:** one named bullet"), null);
});

test("read-aloud text is highlighted by its label or as the first quote of a Scene", () => {
  assert.match(notes.md("> *Read aloud:* The door slams."), /^<blockquote class="readaloud">/);
  assert.match(notes.md("> The door slams."), /^<blockquote class="">/);
  // the labelled form the lair notes use: read-aloud text, an empty quote line, then the gentler wording, marked as such
  assert.equal(notes.md("> *Read aloud:* The door slams.\n>\n> *Turn it down:* The door closes."),
    '<blockquote class="readaloud"><p><i>Read aloud:</i> The door slams.</p><p class="gentler"><i>Turn it down:</i> The door closes.</p></blockquote>');
  assert.match(notes.md('> *Read aloud (Alistair):* "One more matter."\n>\n> **Turn it down:** "A small matter."'),
    /^<blockquote class="readaloud"><p><i>Read aloud \(Alistair\):<\/i>.*<p class="gentler"><b>Turn it down:<\/b>/);
  assert.ok(!notes.md("> Do not turn it down here.").includes("gentler"));
  const html = notes.md("> The door slams.\n\ntext\n\n> A DM aside.", { readAloud: true });
  assert.equal(count(html, /class="readaloud"/g), 1);
  assert.match(html, /^<blockquote class="readaloud"><p>The door slams\.<\/p><\/blockquote>/);
  // a labelled quote later in the same text is still highlighted
  assert.equal(count(notes.md("> first\n\n> *Read aloud:* second", { readAloud: true }), /class="readaloud"/g), 2);
});

// ---------- A6: the DM summary of a room ----------
function node(tag) {
  return {
    tag, dataset: {}, children: [], own: "",
    set textContent(v) { this.own = String(v); this.children = []; },
    get textContent() { return this.own + this.children.map(c => typeof c === "string" ? c : c.textContent).join(""); },
    set innerHTML(v) { throw Error("Unexpected HTML injection: " + v); },
    append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; this.own = ""; }
  };
}
const sceneSource = client("encounter-controls.js");
function sceneApi(extra = {}) {
  const box = node("section");
  const api = vm.runInNewContext(sceneSource.slice(sceneSource.indexOf("function renderRoomScene(")) + "\n({ renderRoomScene, sceneParts, sceneResolve, sceneSentences, sceneScaledDC })", {
    $: () => box, document: { createElement: node }, state: { visits: {} }, send() {}, Scaling,
    catalog: { monsters: [{ name: "Grim Reaper", lair: "/content/Lairs/18.md" }] }, ...extra
  });
  return { box, ...api };
}

test("a DM summary is split into lines at its labelled parts without changing a word (every real room)", () => {
  const { sceneParts } = sceneApi();
  for (const [room, s] of Object.entries(scenes)) {
    const parts = sceneParts(s.dm);
    assert.equal(parts.map(p => p.label + p.text).join(" "), s.dm, room);
    assert.ok(parts.length >= 3, `${room}: ${parts.length} lines`);
    assert.ok(parts.every(p => (p.label + p.text).length <= 700), `${room}: longest line ${Math.max(...parts.map(p => (p.label + p.text).length))}`);
    if (/^00 /.test(room)) continue; // the hub: no way in, no fight and no Essence to award
    assert.match(parts[0].text, /^(Enter|Heroes enter)/, room);
    assert.equal(parts[0].kind, "entry", room);
    assert.ok(parts.some(p => p.kind === "essence"), room + " has an Essence line");
  }
});

test("00 Start: the hub's scene, which has no rolls and no monster, renders as a list", () => {
  const room = "00 Start", scene = { ...scenes[room], title: "Start" };
  assert.ok(scene.dm && scene.player && !scene.rolls, "the hub scene has player and DM text and no rolls");
  const { box, renderRoomScene, sceneParts, sceneScaledDC } = sceneApi({ roomScene: () => scene });
  const map = { name: room, note: "/content/Lairs/00%20Start.md" };
  assert.equal(sceneScaledDC(map, 4), null);
  renderRoomScene(map, 4);
  assert.equal(box.children[1].textContent, "Players see: " + scene.player);
  const list = box.children.find(e => e.tag === "ul");
  assert.ok(list, "the summary is a list");
  assert.equal(list.children.length, sceneParts(scene.dm).length);
  assert.equal(list.children.map(li => li.textContent).join(" "), scene.dm);
  const labels = list.children.map(li => li.children[0] && li.children[0].tag === "b" ? li.children[0].textContent : "");
  assert.ok(labels.filter(Boolean).length >= 2, labels.join("|"));
  assert.ok(!box.children.some(e => e.tag === "button"));
});

test("the Grim Reaper room: the summary is a list with its labelled parts, DCs, dice and HP worked out for the current level", () => {
  const room = REAPER, scene = { ...scenes[room], title: "Grim Reaper Crossroad" };
  const { box, renderRoomScene, sceneParts } = sceneApi({ roomScene: () => scene });
  const map = { name: room, note: "/content/Lairs/18.md" };
  renderRoomScene(map, 5);
  const list = box.children.find(e => e.tag === "ul");
  assert.ok(list, "the summary is a list");
  assert.equal(list.className, "scene-dm");
  const lines = list.children.map(li => li.textContent);
  assert.equal(lines.length, sceneParts(scene.dm).length);
  assert.ok(lines.length >= 10 && lines.length <= 16, String(lines.length));
  assert.equal(lines[0], "Enter through the south Road of Return; stage heroes on the accessible south corridor.");
  const labels = list.children.map(li => li.children[0] && li.children[0].tag === "b" ? li.children[0].textContent : "");
  for (const l of ["The Sands of Mortality activates only with the Hourglass twist:", "A friendly face twist:", "Crossroads twist:", "On repeat visits"]) assert.ok(labels.includes(l), l);
  const kinds = list.children.map(li => li.className);
  for (const k of ["scene-entry", "scene-setup", "scene-twist", "scene-repeat", "scene-essence", "scene-clue", "scene-exit"]) assert.ok(kinds.includes(k), k);
  assert.match(lines[lines.length - 1], /^The south Road of Return opens to the hall;/);
  // L 5: H 3, medium DC 13, hard DC 16, the Reaper's save DC 12, hourglass HP 10 + 2 x 5
  const text = lines.join(" ");
  assert.match(text, /a DC 13 Arcana or Religion check, or destroy the hourglass \(AC 12, HP 20, immune to poison and psychic\)/);
  assert.match(text, /make a DC 12 Wisdom save or become frightened/);
  assert.match(text, /DC 13 Religion or observation reveals/);
  assert.match(text, /DC 16 Dexterity save against 3d10 necrotic damage/);
  assert.ok(!/\b(medium|hard|scaled|easy)\b|\bH d\d|2L/.test(text), text);
  // each worked-out number carries its formula
  const calc = list.children.flatMap(li => li.children.flatMap(c => typeof c === "string" ? [] : c.tag === "b" ? c.children : [c])).filter(c => c.className === "calc");
  const tips = Object.fromEntries(calc.map(c => [c.textContent, c.title]));
  assert.equal(tips["DC 13"], "medium DC = 12 + L/3 (rounded down) at L 5 = 13");
  assert.equal(tips["DC 16"], "hard DC = 14 + L/2 (rounded down) at L 5 = 16");
  assert.equal(tips["DC 12"], "scaled DC = the room monster's save DC at L 5 = 12");
  assert.equal(tips["HP 20"], "HP 10 + 2L at L 5 = 20");
  assert.equal(tips["3d10"], "H d10: H = half of L, rounded up = 3 at L 5");
  // the numbers follow the level, and the scene text itself is never edited
  renderRoomScene(map, 12);
  const at12 = box.children.find(e => e.tag === "ul").children.map(li => li.textContent).join(" ");
  assert.match(at12, /a DC 16 Arcana or Religion check, or destroy the hourglass \(AC 12, HP 34,/);
  assert.match(at12, /DC 20 Dexterity save against 6d10 necrotic/);
  assert.equal(scene.dm, scenes[room].dm);
});

test("level formulas resolve with the campaign's scaling helper; text that is not a formula is left alone", () => {
  const { sceneResolve } = sceneApi();
  const flat = (t, L, scaled = null) => sceneResolve(t, L, scaled).map(s => s.text).join("");
  assert.equal(flat("easy Investigation, one attempt; easy Dexterity save, H d6 bludgeoning", 4), "DC 11 Investigation, one attempt; DC 11 Dexterity save, 2d6 bludgeoning");
  assert.equal(flat("Dexterity (Performance or Acrobatics), medium DC; on a failure H d8 necrotic", 9), "Dexterity (Performance or Acrobatics), DC 15; on a failure 5d8 necrotic");
  assert.equal(flat("swing up to 30 ft. with an easy Acrobatics check", 1), "swing up to 30 ft. with a DC 10 Acrobatics check");
  assert.equal(flat("returns once with H HP; control (AC 12, HP 5 + H); cauldron (AC 12, HP 10 + 2L)", 7), "returns once with 4 HP; control (AC 12, HP 9); cauldron (AC 12, HP 24)");
  assert.equal(flat("is grappled (scaled escape DC); Strength check at scaled DC to escape", 6, 13), "is grappled (escape DC 13); Strength check at DC 13 to escape");
  for (const L of [1, 4, 5, 10, 11, 20]) {
    const [easy, medium, hard] = Scaling.traps(L).map(t => t.dc);
    assert.equal(flat("easy DC, medium DC, hard DC", L), `DC ${easy}, DC ${medium}, DC ${hard}`);
  }
  // a "scaled" DC without a room monster to take it from stays as written
  assert.equal(flat("a scaled Wisdom save", 3, null), "a scaled Wisdom save");
  // plain words, level ranges and numbers that are already final are not touched
  for (const same of ["This fight is hard on low levels.", "A medium creature; at L1–2 use the harmless omen.", "its Wisdom save, DC 10", "The sheet music (AC 10, 5 HP)", "medium DC 12 + floor(L/3)", "one reserve per Doll at L20 (AC 10, HP 5 each)"])
    assert.equal(flat(same, 8, 14), same);
  assert.deepEqual(JSON.parse(JSON.stringify(sceneResolve("no numbers here", 3, 11))), [{ text: "no numbers here" }]);
});

test("the scaled DC of a room comes from its own monster's profile", () => {
  const map = { name: REAPER, note: "/content/Lairs/18.md" };
  assert.equal(sceneApi().sceneScaledDC(map, 6), Scaling.build(null, 6).dc);
  const profCache = { "Grim Reaper": { scaling: { dc: { base: 12, levelDivisor: 2 } } } };
  assert.equal(sceneApi({ profCache }).sceneScaledDC(map, 6), 15);
  assert.equal(sceneApi().sceneScaledDC({ name: "00 Start", note: "/content/Lairs/00.md" }, 6), null);
});

test("a room scene with no arrival, rolls or DM text still renders, and its heroes still get a square", () => {
  const scene = { title: "Start", player: "Candles gutter in the entrance hall." };
  const { box, renderRoomScene } = sceneApi({ roomScene: () => scene });
  renderRoomScene({ name: "00 Start", note: "/content/Lairs/00%20Start.md" }, 3);
  assert.deepEqual(box.children.map(e => e.textContent), ["Start: this room at a glance", "Players see: Candles gutter in the entrance hall.",
    "Checks and saves for this room are under Room-specific checks. Monster attacks and powers are under Monster combat."]);
  // server: placing a hero in a room whose scene has no arrival falls back to the free square nearest the middle
  const state = { tokens: [], grid: {} };
  const put = vm.runInNewContext(server.slice(server.indexOf("function putSheetToken("), server.indexOf("let saveTimer")) + "\nputSheetToken", {
    state, crypto: { randomUUID: () => "t1" }, heroUrl: () => "/hero.png",
    catalog: () => ({ maps: [{ name: "00 Start", url: "/hall", cols: 20, width: 100, height: 100 }] }),
    roomScenes: () => ({ "00 Start": scene }), freeSquare: (map, x, y) => ({ x, y })
  });
  put({ id: "s1", name: "Hero", owner: "p" }, "/hall");
  assert.equal(state.tokens.length, 1);
  assert.deepEqual([state.tokens[0].map, state.tokens[0].x, state.tokens[0].y], ["/hall", 0.5, 0.5]);
});

// ---------- A9: checks that apply in every room ----------
test("the checks under * are offered in every room, also one with no checks of its own", () => {
  const src = client("room-check-controls.js");
  const pack = JSON.parse(campText("content/room-checks.json"));
  let room = "/hall";
  const rows = vm.runInNewContext(src.slice(src.indexOf("function roomCheckRows()"), src.indexOf("function roomCheckLevel()")) + "\nroomCheckRows", {
    roomCheckPack: pack, viewMap: () => room,
    catalog: { maps: [{ name: "00 Start", url: "/hall" }, { name: CRYPT, url: "/crypt" }] }
  });
  assert.ok(!Object.hasOwn(pack.rooms, "00 Start"), "the hall has no rows of its own");
  assert.deepEqual([...rows().map(r => r.label)], ["Bottle the Essence"]);
  room = "/crypt";
  const own = pack.rooms[CRYPT].map(r => r.label);
  assert.ok(own.length > 0);
  assert.deepEqual([...rows().map(r => r.label)], [...own, "Bottle the Essence"]);
  room = "/nowhere";
  assert.deepEqual([...rows()], []);
});

// ---------- A10: clue milestones are never revoked ----------
test("the server remembers the highest count of bottled Essences, and a campaign reset clears it", () => {
  const start = server.indexOf('case "campaign":'), end = server.indexOf('case "progress":', start);
  const campaign = vm.runInNewContext("(function(a, dm, state) { switch (a.type) {" + server.slice(start, end) + "} })", {
    num: (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(Math.max(Math.round(v), lo), hi) : d; },
    clean: (s, n = 40) => String(s || "").replace(/[<>]/g, "").slice(0, n), partyL: () => 3, chat() {}
  });
  const state = { campaign: { round: 0, trust: 0, essences: [], clues: [false, false, false, false, false], lockL: null }, expedition: null };
  const bottle = (...names) => campaign({ type: "campaign", essences: names }, true, state);
  bottle("Fear", "Decay", "Dread");
  assert.equal(state.campaign.essenceHigh, 3);
  bottle("Fear", "Decay"); // one sacrificed
  assert.deepEqual([...state.campaign.essences], ["Fear", "Decay"]);
  assert.equal(state.campaign.essenceHigh, 3);
  bottle("Fear", "Decay", "Fear", "Decay"); // duplicates are not new milestones
  assert.equal(state.campaign.essenceHigh, 3);
  bottle("A", "B", "C", "D", "E", "F", "G");
  assert.equal(state.campaign.essenceHigh, 5);
  campaign({ type: "campaign", trust: 2 }, true, state);
  assert.equal(state.campaign.essenceHigh, 5);
  // a player cannot change it
  campaign({ type: "campaign", essences: [] }, false, state);
  assert.equal(state.campaign.essences.length, 7);
  // a save from before the mark existed: the count it already had is not lost when one is sacrificed
  const old = { campaign: { round: 2, trust: 0, essences: ["A", "B", "C", "D"], clues: [], lockL: null }, expedition: null };
  campaign({ type: "campaign", essences: ["A", "B", "C"] }, true, old);
  assert.equal(old.campaign.essenceHigh, 4);
  // starting the campaign over
  const rs = server.indexOf('case "campaignReset":'), reset = vm.runInNewContext("(function(a, dm, state, broadcast, chat) { switch (a.type) {" + server.slice(rs, start) + "} })", {
    fs: { writeFileSync() {} }, path, DATA: "/test", GAME_DIR: "/test", catalog: () => ({ maps: [{ url: "/first" }] }), putSheetToken() {}
  });
  Object.assign(state, { chat: [], sheets: [], tokens: [] });
  reset({ type: "campaignReset", heroes: "keep" }, true, state, () => {}, () => {});
  assert.ok(!state.campaign.essenceHigh);
  assert.deepEqual([...state.campaign.essences], []);
});

test("the clue tracker unlocks by the highest count reached, not the current one", () => {
  const boxes = {}, el = id => boxes[id] = boxes[id] || { innerHTML: "", options: [], contains: () => false, addEventListener() {} };
  const state = { campaign: { essences: ["Essence of Fear"], essenceHigh: 3, clues: [true, false, false, false, false] } };
  const context = vm.createContext({
    $: el, document: { addEventListener() {}, activeElement: null }, localStorage: { getItem: () => null, setItem() {} },
    state, isDM: () => true, catalog: { ...dmCatalog, monsters: [] },
    fetch: async url => ({ ok: true, text: async () => campText(decodeURI(url.replace(/^\/content\//, ""))) }),
    dieBox: () => "", Expedition: require("../client/expedition.js")
  });
  vm.runInContext(client("notes.js") + "\n" + client("story.js"), context);
  const unlocked = vm.runInContext("cluesUnlocked", context);
  assert.equal(unlocked({ essences: ["a"], essenceHigh: 3 }), 3);
  assert.equal(unlocked({ essences: ["a", "b", "c", "d"], essenceHigh: 3 }), 4);
  assert.equal(unlocked({ essences: ["a", "b"] }), 2);
  assert.equal(unlocked({ essences: "abcdefgh".split(""), essenceHigh: 9 }), 5);
  assert.equal(unlocked({}), 0);
  assert.equal(unlocked(undefined), 0);
  return vm.runInContext("renderTracker()", context).then(() => {
    const html = el("#tracker").innerHTML;
    assert.match(html, /Essences bottled \(unique\): <b class="">1\/5<\/b>/);
    assert.match(html, /Clues revealed: 1\/5 \(<span title="[^"]+">unlocked: 3<\/span>\)/);
    assert.equal(count(html, /<label class="clue unlocked">/g), 3);
    assert.equal(count(html, /<label class="clue ">/g), 2);
  });
});

// ---------- A11: the monster card ----------
test("monster names are pluralised properly on the monster card", () => {
  const src = client("monsters.js");
  const plural = vm.runInNewContext(src.slice(src.indexOf("function plural("), src.indexOf("const LEVEL_TIPS")) + "\nplural", {});
  const want = {
    Witch: "Witches", Banshee: "Banshees", "Black Cat": "Black Cats", Demon: "Demons", "Frankenstein's Monster": "Frankenstein's Monsters", Ghost: "Ghosts",
    Ghoul: "Ghouls", Goblin: "Goblins", "Grim Reaper": "Grim Reapers", "Haunted Doll": "Haunted Dolls", "Headless Horseman": "Headless Horsemen", Mummy: "Mummies",
    "Pumpkin-Headed Monster": "Pumpkin-Headed Monsters", Scarecrow: "Scarecrows", "Sinister Clown": "Sinister Clowns", Skeleton: "Skeletons", Troll: "Trolls",
    Vampire: "Vampires", Werewolf: "Werewolves", Zombie: "Zombies",
    Fox: "Foxes", Banshees: "Banshees", "Haunted Dolls": "Haunted Dolls", Witches: "Witches", Mummies: "Mummies", Werewolves: "Werewolves", Horsemen: "Horsemen",
    Boss: "Bosses", Jackal: "Jackals", Shaman: "Shamans", Thrush: "Thrushes", Wolf: "Wolves", "": ""
  };
  for (const [one, many] of Object.entries(want)) assert.equal(plural(one), many, one);
  // every monster the campaign ships reads naturally
  for (const f of fs.readdirSync(path.join(camp, "Monsters")).filter(f => f.endsWith(".md"))) assert.equal(plural(f.slice(0, -3)), want[f.slice(0, -3)], f);
  assert.match(src, /rolls 1d4 \$\{esc\(plural\(who\)\)\};/);
});

test("the monster card explains L, H and Tier in tooltips", () => {
  const src = client("monsters.js");
  const boxes = {}, el = id => boxes[id] = boxes[id] || { hidden: false, innerHTML: "", addEventListener() {} };
  const context = vm.createContext({
    $: el, Scaling, SheetRoles: { heroes: s => s || [], partyLevel: () => 5 }, esc: notes.esc, md: notes.md, section: notes.section,
    state: { sheets: [{ id: "a" }], campaign: { L: 5, lockL: 5 } }, catalog: { monsters: [] }, fetch: async () => ({ json: async () => ({}), text: async () => "" })
  });
  vm.runInContext(src, context);
  vm.runInContext('monster = { name: "Witch", note: "/content/Monsters/Witch.md" }; renderMonster()', context);
  const html = el("#mpanel").innerHTML;
  assert.match(html, /<span title="L = the monster level: the average hero level, locked when the Devil's Die is rolled[^"]*"><b>L 5<\/b>/);
  assert.match(html, /<span title="H = half of L, rounded up\.[^"]*">H 3<\/span>/);
  assert.match(html, /<span title="Tier follows L: T1 = L 1-4, T2 = L 5-10, T3 = L 11-20\.">Tier T2<\/span>/);
  assert.match(html, /Each group that enters rolls 1d4 Witches; matching doors add up\./);
  assert.ok(!html.includes("Witchs"));
});

// ---------- A12: the reference menu ----------
// the server's guideNotes(), run against a campaign folder on disk
const guideSource = server.slice(server.indexOf("const GUIDE_DIRS"), server.indexOf("let catCache"));
function guideNotesIn(dir) {
  const listMd = sub => { try { return fs.readdirSync(path.join(dir, sub)).filter(f => f.endsWith(".md")).sort(); } catch { return []; } };
  return vm.runInNewContext(guideSource + "\nguideNotes", {})(listMd, rel => "/content/" + encodeURI(rel));
}
test("housekeeping notes are marked by the server and left out of the reference menu, but stay openable by link", () => {
  const list = guideNotesIn(camp);
  const hidden = [...list].filter(n => n.hidden).map(n => n.name).sort();
  assert.deepEqual(hidden, ["Campaign Release Review", "Campaign Search Index", "Vault Validation"]);
  assert.ok(!list.some(n => n.name === "README"));
  const menu = [...notes.menuNotes(list)].map(n => n.name);
  for (const keep of ["00 Campaign Home", "Dungeon Master's Guide", "First-Time Dungeon Master Guide", "Player's Guide"]) assert.ok(menu.includes(keep), keep);
  for (const gone of hidden) assert.ok(!menu.includes(gone), gone);
  assert.equal(menu.length, list.length - 3);
  assert.deepEqual([...notes.menuNotes(undefined)], []);
  // the menu is built from the filtered list, and a wikilink to a hidden note still resolves
  assert.match(client("story.js"), /for \(const n of menuNotes\(catalog\.notes\)\)/);
  const withHidden = vm.runInNewContext(client("notes.js") + "\n" + NOTE_API, { catalog: { notes: JSON.parse(JSON.stringify(list)) }, isDM: () => true });
  assert.equal(withHidden.noteLink("Vault Validation"), "/content/Planning/Vault%20Validation.md");
  assert.match(withHidden.inline("[[Vault Validation]]"), /^<a class="wl" href="\/content\/Planning\/Vault%20Validation\.md"/);
});

test("guides in Player Guide and DM Secrets folders are listed, Planning housekeeping is hidden, private folders are never read", () => {
  const os = require("node:os");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-guides-"));
  try {
    const put = (rel, text = "# " + path.basename(rel, ".md") + "\n") => { fs.mkdirSync(path.join(root, path.dirname(rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
    put("00 Campaign Home.md", "# Home\n\nStart with the [Player Guide](Player%20Guide/Player%20Guide.md) or [[DM Secrets/DM Guide|the DM guide]].\n");
    put("README.md");
    put("Player Guide/Player Guide.md", "# Player Guide\n\nThe DM keeps the [secrets](../DM%20Secrets/Hidden%20Truths.md). See [[Vault Validation]].\n");
    put("Player Guide/Knowledge Record.md");
    put("Player Guide/README.md");
    put("DM Secrets/DM Guide.md", "# DM Guide\n\nBack to the [[Player Guide/Player Guide|player guide]] and the [index](../Planning/Campaign%20Search%20Index.md).\n");
    put("DM Secrets/Hidden Truths.md");
    put("DM Secrets/Deeper/Too Deep.md");
    put("Planning/Campaign Release Review.md");
    put("Planning/Campaign Search Index.md");
    put("Planning/Vault Validation.md");
    put("Planning/Private Plans.md");
    put("Planning/Storyline Draft.md");
    put("Planning/Sessions/Session 01.md");
    put("Characters/Heroes/Example Hero.md");
    put("Characters/Example Villager.md");
    put("_raw/notes.md");
    put("Sources/raw export.md");
    const list = [...guideNotesIn(root)].map(n => ({ ...n }));
    const byUrl = Object.fromEntries(list.map(n => [decodeURI(n.url), n]));
    assert.deepEqual(Object.keys(byUrl).sort(), [
      "/content/00 Campaign Home.md",
      "/content/DM Secrets/DM Guide.md", "/content/DM Secrets/Hidden Truths.md",
      "/content/Planning/Campaign Release Review.md", "/content/Planning/Campaign Search Index.md", "/content/Planning/Vault Validation.md",
      "/content/Player Guide/Knowledge Record.md", "/content/Player Guide/Player Guide.md"
    ]);
    assert.ok(list.every(n => n.group === "Guides"));
    assert.deepEqual(list.filter(n => n.hidden).map(n => n.name).sort(), ["Campaign Release Review", "Campaign Search Index", "Vault Validation"]);
    for (const secret of ["Example Hero", "Session 01", "Private Plans", "Storyline Draft", "notes", "raw export", "Too Deep", "README", "Example Villager"])
      assert.ok(!list.some(n => n.name === secret), secret);
    const menu = [...notes.menuNotes(list)].map(n => n.name).sort();
    assert.deepEqual(menu, ["00 Campaign Home", "DM Guide", "Hidden Truths", "Knowledge Record", "Player Guide"]);

    // links between nested guides open in the app: relative Markdown links, folder-path wikilinks and plain-name wikilinks
    const nested = vm.runInNewContext(client("notes.js") + "\n" + NOTE_API, { catalog: { notes: list }, isDM: () => true });
    const opens = (html, url) => assert.match(html, new RegExp(`<a class="wl" href="${url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" data-note=`), html);
    const home = nested.md(fs.readFileSync(path.join(root, "00 Campaign Home.md"), "utf8"), { base: "/content/00%20Campaign%20Home.md" });
    opens(home, "/content/Player%20Guide/Player%20Guide.md");
    opens(home, "/content/DM%20Secrets/DM%20Guide.md");
    const player = nested.md(fs.readFileSync(path.join(root, "Player Guide/Player Guide.md"), "utf8"), { base: "/content/Player%20Guide/Player%20Guide.md" });
    opens(player, "/content/DM%20Secrets/Hidden%20Truths.md");
    opens(player, "/content/Planning/Vault%20Validation.md");
    const dm = nested.md(fs.readFileSync(path.join(root, "DM Secrets/DM Guide.md"), "utf8"), { base: "/content/DM%20Secrets/DM%20Guide.md" });
    opens(dm, "/content/Player%20Guide/Player%20Guide.md");
    opens(dm, "/content/Planning/Campaign%20Search%20Index.md");
    assert.equal(nested.noteLink("DM Secrets/DM Guide"), "/content/DM%20Secrets/DM%20Guide.md");
    assert.equal(nested.noteLink("dm guide"), "/content/DM%20Secrets/DM%20Guide.md");
    // a folder path that names no note falls back to the note of that name; a private note never resolves
    assert.equal(nested.noteLink("Old Folder/Hidden Truths#Part"), "/content/DM%20Secrets/Hidden%20Truths.md");
    assert.equal(nested.noteLink("Characters/Heroes/Example Hero"), null);
    assert.equal(nested.noteLink("Planning/Sessions/Session 01"), null);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("a folder-path wikilink picks the note at that path when two notes share a name", () => {
  const twin = vm.runInNewContext(client("notes.js") + "\n" + NOTE_API, { isDM: () => true, catalog: { notes: [
    { group: "Guides", name: "Overview", url: "/content/Player%20Guide/Overview.md" },
    { group: "Guides", name: "Overview", url: "/content/DM%20Secrets/Overview.md" }] } });
  assert.equal(twin.noteLink("Overview"), "/content/Player%20Guide/Overview.md");
  assert.equal(twin.noteLink("DM Secrets/Overview"), "/content/DM%20Secrets/Overview.md");
  assert.equal(twin.noteLink("dm secrets/overview.md#Truth"), "/content/DM%20Secrets/Overview.md");
});

// ---------- same-note heading links ([[#Heading]]) in the reference reader ----------
const headingSet = (...h) => new Set(h.map(notes.headingKey));
test("a [[#Heading]] link to a heading of the same note is a jump control, in both forms", () => {
  const o = { headings: headingSet("02 Vampire Lair", "Campaign endings — read aloud and close") };
  assert.equal(notes.inline("[[#02 Vampire Lair]]", o), '<button type="button" class="hjump" data-jump="02 vampire lair">02 Vampire Lair</button>');
  assert.equal(notes.inline("See [[#02 Vampire Lair|the **vampire** chapter]].", o),
    'See <button type="button" class="hjump" data-jump="02 vampire lair">the <b>vampire</b> chapter</button>.');
  assert.equal(notes.inline("[[#Campaign endings — read aloud and close|Endings]]", o),
    '<button type="button" class="hjump" data-jump="campaign endings — read aloud and close">Endings</button>');
  // in a table, the label after an escaped pipe
  assert.match(notes.md("| Go |\n|---|\n| [[#02 Vampire Lair\\|Vampires]] |", o), /<td><button type="button" class="hjump" data-jump="02 vampire lair">Vampires<\/button><\/td>/);
  // links to other notes work as before, with or without a heading part
  assert.equal(notes.inline("[[Storyline#Act 1|the story]]", o), '<a class="wl" href="/content/Story%20&amp;%20Rules/Storyline.md" data-note="/content/Story%20&amp;%20Rules/Storyline.md">the story</a>');
  assert.equal(notes.inline("[[Storyline]]", o), notes.inline("[[Storyline]]"));
});

test("a [[#Heading]] link matches by heading text, case-insensitive, and an unknown heading stays plain text", () => {
  const o = { headings: headingSet("02 Vampire Lair") };
  for (const s of ["[[#02 vampire lair]]", "[[#02 VAMPIRE LAIR|x]]", "[[#  02   Vampire Lair ]]", "[[#Lairs#02 Vampire Lair]]"])
    assert.match(notes.inline(s, o), /^<button type="button" class="hjump" data-jump="02 vampire lair">/, s);
  assert.equal(notes.inline("[[#Nowhere|Somewhere]]", o), "Somewhere");
  assert.equal(notes.inline("[[#Nowhere]]", o), "Nowhere");
  assert.equal(notes.inline("[[#Lairs#Nowhere]]", o), "Lairs > Nowhere");
  assert.equal(notes.inline("[[#^block-id|a block]]", { headings: headingSet("^block-id") }), "a block");
  assert.equal(notes.inline("[[#]]", o), "");
  // without the note's headings (room scenes, the dice reference) nothing becomes a control
  assert.equal(notes.inline("[[#02 Vampire Lair|Vampires]]"), "Vampires");
  assert.equal(notes.md("- [[#02 Vampire Lair|Vampires]]"), "<ul><li>Vampires</li></ul>");
});

test("a heading link cannot inject markup or leave its attribute", () => {
  const odd = `Tom & "Jerry" <b>'s</b> den`;
  const o = { headings: headingSet(odd) };
  const html = notes.inline(`[[#${odd}|<img src=x onerror=alert(1)> & "go"]]`, o);
  assert.equal(html, `<button type="button" class="hjump" data-jump="tom &amp; &quot;jerry&quot; &lt;b>'s&lt;/b> den">&lt;img src=x onerror=alert(1)> &amp; &quot;go&quot;</button>`);
  // the target heading carries the same escaped key
  const page = notes.refNoteHtml(`## ${odd}\ntext\n\n## Links\n[[#${odd}]]`, "/content/x.md");
  assert.match(page, /<summary data-heading="tom &amp; &quot;jerry&quot; &lt;b>'s&lt;\/b> den">Tom &amp; &quot;Jerry&quot; &lt;b>'s&lt;\/b> den<\/summary>/);
  assert.ok(!/<(img|script|b)\b/.test(page), page);
  assert.ok(!/\son\w+=/.test(page.replace(/data-jump="[^"]*"|data-heading="[^"]*"/g, "")), page);
});

test("the reader marks every section heading and sub-heading it shows, and links only to those", () => {
  const note = "---\ntype: guide\n---\n# Title\n\nGo to [[#Second]] or [[#Deep part|deep]] or [[#Title]].\n\n## First\nbody\n\n## Second\n### Deep part\nmore";
  const html = notes.refNoteHtml(note, "/content/x.md");
  assert.equal(html, '<div class="note-body note-intro"><p>Go to <button type="button" class="hjump" data-jump="second">Second</button> or ' +
    '<button type="button" class="hjump" data-jump="deep part">deep</button> or Title.</p></div>' +
    '<details class="stage"><summary data-heading="first">First</summary><div class="note-body"><p>body</p></div></details>' +
    '<details class="stage"><summary data-heading="second">Second</summary><div class="note-body"><h5 data-heading="deep part">Deep part</h5><p>more</p></div></details>');
  // a note without "##" sections is shown whole, its headings marked
  assert.equal(notes.refNoteHtml("# Top\n[[#top|up]]", "/content/y.md"), '<div class="note-body"><h5 data-heading="top">Top</h5><p><button type="button" class="hjump" data-jump="top">up</button></p></div>');
  // other renderers keep their plain headings
  assert.equal(notes.md("### Deep part"), "<h5>Deep part</h5>");
});

// a tiny element tree: enough of the DOM for jumpToHeading
function fakeTree() {
  const all = [], mk = (tag, parent, data = {}) => {
    const el = { tag, parentElement: parent, dataset: data, open: false, scrolled: 0,
      closest(sel) { for (let e = this; e; e = e.parentElement) if (e.tag === sel) return e; return null; },
      scrollIntoView(opts) { this.scrolled++; this.scrollOpts = opts; } };
    all.push(el); return el;
  };
  const root = mk("div", null);
  root.querySelectorAll = sel => { assert.equal(sel, "[data-heading]"); return all.filter(e => e.dataset.heading !== undefined); };
  return { root, mk };
}
test("clicking a heading link opens its section, and the section around a sub-heading, and scrolls to the heading", () => {
  const { root, mk } = fakeTree();
  const d1 = mk("details", root), s1 = mk("summary", d1, { heading: "first" }), body1 = mk("div", d1), ctl = mk("button", body1, { jump: "deep part" });
  const d2 = mk("details", root), s2 = mk("summary", d2, { heading: "second" }), body2 = mk("div", d2), h5 = mk("h5", body2, { heading: "deep part" });
  d1.open = true;
  assert.equal(notes.jumpToHeading(ctl, root), true);
  assert.equal(d2.open, true); assert.equal(h5.scrolled, 1); assert.equal(h5.scrollOpts.block, "start");
  assert.equal(notes.jumpToHeading({ dataset: { jump: "second" } }, root), true);
  assert.equal(s2.scrolled, 1);
  assert.equal(notes.jumpToHeading({ dataset: { jump: "missing" } }, root), false);
  assert.equal(s1.scrolled, 0);
});

test("the reference reader wires heading links with a listener on the reader, not inline handlers", async () => {
  const handlers = {}, boxes = {}, el = id => boxes[id] = boxes[id] || { id, innerHTML: "", value: "", options: [], addEventListener(type, fn) { (handlers[id] = handlers[id] || {})[type] = fn; } };
  const url = "/content/DM%20Secrets/Halloween%20Campaign%20DM%20Walkthrough.md";
  const context = vm.createContext({
    $: el, document: { addEventListener() {}, querySelectorAll: () => [] }, localStorage: { getItem: () => null, setItem() {} },
    state: { campaign: {} }, isDM: () => true, catalog: dmCatalog,
    fetch: async u => ({ ok: true, text: async () => campText(decodeURI(u.replace(/^\/content\//, ""))) })
  });
  vm.runInContext(client("notes.js") + "\n" + client("story.js"), context);
  await vm.runInContext(`openRefNote(${JSON.stringify(url)})`, context);
  const html = el("#refNotes").innerHTML;
  assert.match(html, /<button type="button" class="hjump" data-jump="02 vampire lair">02 Vampire Lair<\/button>/);
  for (const tag of html.match(/<[a-z][^>]*>/gi)) assert.ok(!/\son[a-z]+\s*=/i.test(tag.replace(/"[^"]*"/g, '""')), `no inline handler attribute: ${tag}`);
  // the click on a control reaches jumpToHeading with the reader as the root
  const click = handlers["#refNotes"].click;
  let prevented = false, asked = null;
  const btn = { dataset: { jump: "02 vampire lair" } };
  boxes["#refNotes"].querySelectorAll = sel => { asked = sel; return [{ dataset: { heading: "02 vampire lair" }, closest: () => null, scrollIntoView() { this.hit = true; } }]; };
  click({ target: { closest: sel => sel === "button.hjump[data-jump]" ? btn : null }, preventDefault() { prevented = true; } });
  assert.ok(prevented); assert.equal(asked, "[data-heading]");
  // a click anywhere else is left alone
  prevented = false;
  click({ target: { closest: () => null }, preventDefault() { prevented = true; } });
  assert.ok(!prevented);
});

test("the Halloween walkthrough: all 23 directory entries jump to exactly one section each", () => {
  const text = campText("DM Secrets/Halloween Campaign DM Walkthrough.md");
  const html = notes.refNoteHtml(text, "/content/DM%20Secrets/Halloween%20Campaign%20DM%20Walkthrough.md");
  const dirStart = html.indexOf('<summary data-heading="d. door directory">'), dirEnd = html.indexOf("</details>", dirStart);
  assert.ok(dirStart > 0, "the directory section is shown");
  const directory = html.slice(dirStart, dirEnd);
  const jumps = [...directory.matchAll(/<button type="button" class="hjump" data-jump="([^"]*)">([^<]*)<\/button>/g)];
  assert.equal(jumps.length, 23);
  assert.equal(count(directory, /\[\[/g), 0, "no link is left as raw text");
  const sources = [...text.matchAll(/^- \[\[#([^|\]]+)\|([^\]]+)\]\]$/gm)];
  assert.equal(sources.length, 23);
  jumps.forEach(([, key, label], i) => {
    assert.equal(key, notes.esc(sources[i][1].toLowerCase()), label);
    assert.equal(label, notes.esc(sources[i][2]));
    const targets = count(html, new RegExp(`data-heading="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`, "g"));
    assert.equal(targets, 1, `one heading for ${label}`);
    assert.match(html, new RegExp(`<details class="stage"><summary data-heading="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}">`), `${label} is a section`);
  });
  assert.equal(jumps[0][2], "00 — Main Entrance, invitation and reunion");
  assert.equal(jumps[22][2], "Campaign endings — read aloud and close");
});
