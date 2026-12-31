"use strict";
// distribution/compose.yaml runs a ready-made image with the campaigns in packs/. It must stay the same server as
// docker-compose.yml: same settings, port, data volume and local AI; only where the image and the campaigns come from differs.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs, checkLibrary } = require("../../tools/ci/check-library.js");
const { apiFixture } = require("./api-test-kit.js");

const root = path.join(__dirname, "..", ".."), read = rel => fs.readFileSync(path.join(root, ...rel.split("/")), "utf8").replace(/\r/g, "");
const source = read("docker-compose.yml"), release = read("distribution/compose.yaml");
const plain = text => text.split("\n").filter(l => !/^\s*(#|$)/.test(l)).join("\n");
const part = (text, from, to) => { const p = plain(text), a = p.indexOf(from), b = p.indexOf(to, a + 1); assert.ok(a >= 0 && b > a, from.trim()); return p.slice(a, b); };

test("the settings and the local AI service are the ones of docker-compose.yml", () => {
  assert.equal(part(release, "    environment:\n", "    volumes:\n"), part(source, "    environment:\n", "    volumes:\n"));
  assert.equal(part(release, "  ollama:\n", "\nvolumes:"), part(source, "  ollama:\n", "\nvolumes:"));
});

test("the port, the container name and the data volume are the same unless .env names others", () => {
  const volume = "    name: ${DVTT_DATA_VOLUME:-diabolic-vtt-data}", lines = ['    ports: ["30000:3000"]', "    container_name: diabolic-vtt", "    name: diabolic-vtt-data"];
  for (const f of [source, release]) {
    assert.ok(plain(f).split("\n").includes(volume), volume);
    const defaults = plain(f).replace(/\$\{DVTT_(?:PORT|NAME|DATA_VOLUME):-([^}]+)\}/g, "$1").split("\n");
    for (const line of lines) assert.ok(defaults.includes(line), line);
  }
  for (const line of lines.slice(0, 2)) assert.ok(plain(source).split("\n").includes(line), line);
  for (const mount of ["diabolic-vtt-data:/data", "${DVTT_BOOKS:-./books}:/books:ro", "${DVTT_HOMEBREW:-./homebrew}:/homebrew:ro"]) for (const f of [source, release]) assert.ok(plain(f).includes("      - " + mount), mount);
});

test("it builds nothing, names no campaign, needs an image and a packs folder", () => {
  const text = plain(release);
  assert.doesNotMatch(text, /^\s*build:/m);
  assert.doesNotMatch(text, /halloween|winter|starter|CONTENT_DIR/i);
  assert.match(text, /^ {4}image: \$\{DVTT_IMAGE:\?[^}]+\}$/m);
  assert.match(text, /- type: bind\n\s+source: \.\/packs\n\s+target: \/packs\n\s+read_only: true\n\s+bind:\n\s+create_host_path: false\n/);
  assert.deepEqual(fs.readdirSync(path.join(root, "distribution", "packs"), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name), [], "no campaign is kept in the repository's packs folder");
  for (const name of [...text.matchAll(/\$\{([A-Z_]+)/g)].map(m => m[1])) assert.match(read("distribution/.env.example"), new RegExp("^#?" + name + "=", "m"), name + " is in .env.example");
});

test("the library check names what a server offers", { timeout: 60000 }, async t => {
  assert.throws(() => parseArgs([])); assert.throws(() => parseArgs(["--url", "x", "--bogus", "y"]));
  assert.deepEqual(parseArgs(["--url", "http://x/", "--expect", "a", "--expect", "b"]), { url: "http://x", expect: ["a", "b"], start: "" });
  const f = await apiFixture(t), url = f.base, refs = (await (await fetch(url + "/api/library/campaigns")).json()).map(c => c.ref);
  assert.match(await checkLibrary({ url, expect: refs, start: "" }), /^library: /);
  await assert.rejects(checkLibrary({ url, expect: [...refs, "mounted/other"], start: "" }), /not .*mounted\/other/);
});
