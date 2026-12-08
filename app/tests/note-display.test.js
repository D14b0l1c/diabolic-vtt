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

const NOTE_API = "({ esc, stripFront, normNote, section, sections, noteIntro, inline, md, sceneStages, noteLink, menuNotes, contentUrl, safeHref })";
// notes.js as the DM's browser has it: a catalog of notes it can open
const dmCatalog = {
  notes: [{ group: "Story & rules", name: "Storyline", url: "/content/Story%20&%20Rules/Storyline.md" },
    { group: "Guides", name: "Dungeon Master's Guide", url: "/content/Dungeon%20Master's%20Guide.md" }],
  monsters: [{ name: "Skeleton", note: "/content/Monsters/Skeleton.md", lair: "/content/Lairs/07%20Skeleton%20Bone%20Crypt.md" }],
  maps: [{ name: "07 Skeleton Bone Crypt", url: "/map7", note: "/content/Lairs/07%20Skeleton%20Bone%20Crypt.md" }]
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
  const guide = notes.md(campText("Dungeon Master's Guide.md"));
  assert.match(guide, /<ol><li>Declare all groups/);
});

// ---------- A4: task items, rules, links, code, images, nested lists, wikilinks, intro ----------
test("task items are disabled checkboxes, not literal brackets", () => {
  const html = notes.md("- [ ] Resolve links\n- [x] Verify files\n- plain");
  assert.equal(html, '<ul><li class="task"><input type="checkbox" disabled> Resolve links</li><li class="task"><input type="checkbox" disabled checked> Verify files</li><li>plain</li></ul>');
  assert.ok(!notes.md(campText("Campaign Release Review.md")).includes("[ ]"));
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
  const lair = campText("Lairs/07 Skeleton Bone Crypt.md");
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
  const setup = notes.section(campText("Lairs/07 Skeleton Bone Crypt.md"), "Encounter setup");
  assert.match(setup, /Each group rolls D6/);
  assert.match(setup, /Skull choir/);
  assert.ok(!/Repeat visits|Bone Lock/.test(setup), setup);
  // a lair whose setup has its own sub-headings keeps them
  const vampire = notes.section(campText("Lairs/01 Vampire Lair.md"), "Encounter setup");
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
  const real = campText("Lairs/07 Skeleton Bone Crypt.md").replace(/\r\n/g, "\n");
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
    catalog: { ...dmCatalog, maps: [{ name, url: "/map", note }], monsters: [{ name: "Skeleton", note: "/content/Monsters/Skeleton.md", lair: "/content/Lairs/07%20Skeleton%20Bone%20Crypt.md" }] },
    fetch: async url => ({ ok: true, text: async () => campText(decodeURI(url.replace(/^\/content\//, ""))) })
  });
  vm.runInContext(client("notes.js") + "\n" + client("story.js"), context);
  await vm.runInContext('storyMap = "/map"; drawRoomNotes()', context);
  return el("#roomNotes").innerHTML;
}
const stageTitles = html => [...html.matchAll(/<details class="stage" data-key="([^"]*)"/g)].map(m => m[1]);

test("a Scene without sub-headings is split into one stage per named bullet, read-aloud first (lair 07)", async () => {
  const html = await roomNotes("Lairs/07 Skeleton Bone Crypt.md");
  const scene = stageTitles(html).filter(k => k.startsWith("Scene"));
  assert.deepEqual(scene, ["Read aloud", "Puzzle / counterplay", "Fight", "Essence", "Clue", "Exit"].map(t => "Scene — DM runbook / " + t));
  // the read-aloud stage holds the quote, highlighted although the note does not label it
  const read = html.slice(html.indexOf("Scene — DM runbook / Read aloud"), html.indexOf("Scene — DM runbook / Puzzle"));
  assert.match(read, /<blockquote class="readaloud"><p>Rows of empty skulls turn as you enter\./);
  assert.equal(count(html, /class="readaloud"/g), 1);
  // each stage holds its own bullet text and nothing is lost
  const fight = html.slice(html.indexOf("Scene — DM runbook / Fight"), html.indexOf("Scene — DM runbook / Essence"));
  assert.match(fight, /<div class="note-body"><p>D4 <a class="wl"[^>]*>Skeleton<\/a> per committed group/);
  assert.match(html, /<div class="note-body"><p>D20 result 12; original map 18 x 21\./);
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
    if (/^(00|01) /.test(f)) assert.ok(scene.length >= 7 && !scene.some(k => k.endsWith(" / Read aloud")), f + " keeps its own sub-heading stages");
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
  const html = notes.md("> The door slams.\n\ntext\n\n> A DM aside.", { readAloud: true });
  assert.equal(count(html, /class="readaloud"/g), 1);
  assert.match(html, /^<blockquote class="readaloud"><p>The door slams\.<\/p><\/blockquote>/);
  // a labelled quote later in the same text is still highlighted
  assert.equal(count(notes.md("> first\n\n> *Read aloud:* second", { readAloud: true }), /class="readaloud"/g), 2);
});
