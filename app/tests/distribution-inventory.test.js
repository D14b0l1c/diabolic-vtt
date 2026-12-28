"use strict";
// The distribution inventory (tools/distribution/inventory.js): the shipped campaigns each stand on their own, and what would
// break a separate download is reported.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Inventory = require("../../tools/distribution/inventory.js");

const put = (root, rel, data) => { const f = path.join(root, ...rel.split("/")); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data)); };
const manifest = (id, title) => ({ version: 1, ruleset: "5e-2014", id, title, features: {} });
// a small repository: two campaigns mounted, one of them without campaign.json
function repo(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-inventory-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  put(root, "docker-compose.yml", "    volumes:\n      - ./campaigns/one:/packs/one:ro\n      - ./More Packs/Two:/packs/two:ro\n      - data:/data\n      # - ./campaigns/off:/packs/off:ro\n");
  put(root, "app/package.json", "{}");
  put(root, "app/monster-profiles/ghoul.json", { name: "Ghoul" });
  put(root, "campaigns/one/campaign.json", manifest("one", "One"));
  put(root, "campaigns/one/Lairs/Hall.md", "# Hall\n[[Ghoul]]\n");
  put(root, "campaigns/one/Monsters/Ghoul.md", "---\ntype: monster\n---\n# Ghoul\n");
  put(root, "More Packs/Two/Lairs/Cellar.md", "# Cellar\n");
  return root;
}
const run = (root, options) => Inventory.inventory(root, { accepted: {}, ...options });

test("the shipped campaigns are the mounted ones, and each stands on its own", { timeout: 300000 }, () => {
  const r = Inventory.inventory();
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.packs.map(p => [p.id, p.title]).sort(), [["halloween-haunted-mansion", "Halloween Haunted Mansion"], ["starter-campaign", "Starter Campaign"], ["winter-wonderland", "Winter Wonderland"]]);
  for (const p of r.packs) {
    assert.ok(p.zip.freeBytes > 0, p.id + " fits the import limit");
    assert.deepEqual(p.zip.import.differs, [], p.id + " comes back from a ZIP as it is mounted");
    assert.deepEqual(p.outsideLinks, [], p.id + " links to nothing outside its folder");
  }
  assert.deepEqual(r.shared, [], "no file is in two campaigns, or in a campaign and the application");
  assert.deepEqual(r.notices.map(x => x.name), Inventory.NOTICES);
});

test("the application's parts are the ones its image copies", () => {
  const docker = fs.readFileSync(path.join(__dirname, "..", "Dockerfile"), "utf8"), copied = [];
  for (const m of docker.matchAll(/^COPY (?!--)(.+)$/gm)) copied.push(...m[1].trim().split(/\s+/).slice(0, -1));
  assert.deepEqual([...Inventory.APP_PARTS].sort(), copied.sort());
});

test("a clean repository has no problems, and a pack without campaign.json keeps its name and features", t => {
  const r = run(repo(t));
  assert.deepEqual(r.problems, []);
  const [one, two] = r.packs;
  assert.deepEqual([one.id, one.manifest, one.builtInProfiles], ["one", true, ["ghoul.json"]]);
  assert.deepEqual([two.id, two.title, two.source, two.manifest, two.zip.madeManifest, two.zip.import.differs], ["two", "Two", "More Packs/Two", false, true, []]);
});

test("what would break a separate download is a problem", t => {
  const root = repo(t);
  put(root, "campaigns/one/Planning/Board.base", "view");
  put(root, "campaigns/one/.hidden/note.md", "x");
  put(root, "campaigns/one/content/game-start.json", { version: 1, tokens: [{ url: "/content/Monsters/images/Gone%20token.png" }], cover: "lairs/hall.md" });
  put(root, "campaigns/one/Lairs/Links.md", "[[Cellar]]\n[c](<../../../More Packs/Two/Lairs/Cellar.md>)\n[guide](../../../docs/guide.md)\n`[[Cellar]]`\n[web](https://example.com/a.md)\n");
  const r = run(root), has = re => assert.equal(r.problems.filter(p => re.test(p)).length, 1, re + " in\n" + r.problems.join("\n"));
  has(/^one: the export leaves out Planning\/Board\.base$/);
  assert.equal(r.packs[0].hidden, 1, "a hidden file is counted, not a problem");
  has(/names Monsters\/images\/Gone token\.png, which the pack does not hold$/);
  has(/names lairs\/hall\.md, which is spelled Lairs\/Hall\.md$/);
  has(/links to \[\[Cellar\]\], a note of two$/);
  has(/links to More Packs\/Two\/Lairs\/Cellar\.md, in two$/);
  assert.equal(r.problems.length, 5, r.problems.join("\n"));
  assert.deepEqual(r.packs[0].outsideLinks, ["Lairs/Links.md -> docs/guide.md"]);
});

test("an accepted omission is no problem while it is still left out", t => {
  const root = repo(t);
  put(root, "campaigns/one/Planning/Board.base", "view");
  assert.deepEqual(run(root, { zip: false, accepted: { one: ["Planning/Board.base"] } }).problems, []);
  fs.rmSync(path.join(root, "campaigns", "one", "Planning"), { recursive: true });
  assert.match(run(root, { zip: false, accepted: { one: ["Planning/Board.base"] } }).problems.join(), /no longer left out/);
});

test("a pack the import refuses, a missing folder and a file in two places are reported", t => {
  const root = repo(t);
  put(root, "campaigns/one/content/map-configs/bad.json", { map: "/content/Lairs/Hall.md" });
  put(root, "app/client/same.txt", "the same bytes"); put(root, "campaigns/one/same.txt", "the same bytes"); put(root, "campaigns/one/again.txt", "the same bytes");
  fs.rmSync(path.join(root, "More Packs"), { recursive: true });
  const r = run(root);
  assert.ok(r.problems.some(p => /^one: import: .*bad\.json/.test(p)), r.problems.join("\n"));
  assert.ok(r.problems.includes("two: its folder More Packs/Two does not exist"));
  assert.equal(r.shared.length, 1); assert.equal(r.packs[0].repeatedBytes, 14);
  assert.match(Inventory.report(r), /Problems:/);
});
