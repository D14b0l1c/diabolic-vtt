"use strict";
// What the image is built on (docs/image-contents.md): the SPDX list, the license texts and the source code of the copyleft packages.
// Docker and Alpine's servers are not needed here: an image's answer and the downloads are made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync, spawnSync } = require("node:child_process");
const Manifest = require("../../tools/distribution/image-manifest.js");
const Sources = require("../../tools/distribution/image-sources.js");

const TEXTS = path.join(__dirname, "..", "base-image-licenses"), COMMIT = "a".repeat(40), RECIPE = "b".repeat(40);
const apk = (arch, more = "") => `C:Q1x=\nP:busybox\nV:1.0.0-r2\nA:${arch}\nL:GPL-2.0-only\no:busybox\nc:${RECIPE}\nU:https://busybox.net/\nF:bin\n\nC:Q1y=\nP:ssl_client\nV:1.0.0-r2\nA:${arch}\nL:GPL-2.0-only\no:busybox\nc:${RECIPE}\n\nP:zlib\nV:1.3-r0\nA:${arch}\nL:Zlib\no:zlib\nc:${RECIPE}\n\n${more}`;
const found = (arch = "x64", more) => ({ arch, app: "1.2.3", build: COMMIT.slice(0, 12), versions: { node: "26.1.0", modules: "147", napi: "10", v8: "14.6", nghttp3: "" }, alpine: "3.25.0", apk: apk(arch === "x64" ? "x86_64" : "aarch64", more), npm: [{ name: "@a/b", version: "1.0.0", license: "ISC" }, { name: "c", version: "2.0.0", license: "see file" }], texts: fs.readdirSync(TEXTS) });
const make = founds => Manifest.manifest({ images: founds.map(f => ({ image: "registry.example/vtt@sha256:" + "c".repeat(64), found: f })), commit: COMMIT, created: "2026-01-02T03:04:05Z" });

test("the list names the application, Node.js, its parts, npm's packages and Alpine's, each once and joined to its image", () => {
  const m = make([found("x64"), found("arm64")]), by = name => m.packages.filter(p => p.name === name);
  assert.equal(m.spdxVersion, "SPDX-2.3"); assert.equal(by("diabolic-vtt").length, 1); assert.equal(by("node")[0].versionInfo, "26.1.0"); assert.equal(by("v8").length, 1);
  assert.deepEqual(m.packages.filter(p => ["modules", "napi", "nghttp3"].includes(p.name)), [], "what is no part is left out");
  assert.equal(by("busybox").length, 2, "one for each processor"); assert.equal(by("busybox")[0].licenseDeclared, "GPL-2.0-only"); assert.ok(by("busybox")[0].sourceInfo.includes(RECIPE));
  assert.equal(by("c")[0].licenseDeclared, "NOASSERTION", "a license that is no SPDX name is not passed on as one"); assert.equal(by("@a/b")[0].externalRefs[0].referenceLocator, "pkg:npm/%40a/b@1.0.0");
  const ids = m.packages.map(p => p.SPDXID); assert.equal(new Set(ids).size, ids.length); for (const id of ids) assert.match(id, /^SPDXRef-[A-Za-z0-9.-]+$/);
  for (const id of ids) assert.ok(m.relationships.some(r => r.relatedSpdxElement === id), id + " belongs to something");
  assert.deepEqual(m.relationships.filter(r => r.relationshipType === "DESCRIBES").map(r => r.relatedSpdxElement), ["SPDXRef-Image-amd64", "SPDXRef-Image-arm64"]);
  assert.equal(JSON.stringify(make([found("x64"), found("arm64")])), JSON.stringify(m), "the same images give the same file");
});

test("it stops at a license without a text, another commit and images that do not belong together", () => {
  assert.throws(() => make([found("x64", `P:odd\nV:1-r0\nA:x86_64\nL:SSPL-1.0\no:odd\nc:${RECIPE}\n\n`)]), /odd: SSPL-1\.0/);
  assert.throws(() => make([{ ...found(), texts: [] }]), /busybox: GPL-2\.0-only/);
  assert.throws(() => make([{ ...found(), build: "d".repeat(12) }]), /built from dddddddddddd/);
  assert.throws(() => make([found(), { ...found("arm64"), app: "1.2.4" }]), /same version/);
  assert.throws(() => Manifest.alpinePackages("nothing"), /cannot be read/);
  for (const argv of [[], ["--out", "a"], ["--image", "a"], ["--out", "--image"], ["--what", "a"], ["--save", "a", "--out", "b", "--image", "c"], ["--save", "a", "--image", "b", "--image", "c"]]) assert.throws(() => Manifest.parseArgs(argv));
});

test("every text is there, in the table and in the image", () => {
  const readme = fs.readFileSync(path.join(TEXTS, "README.md"), "utf8");
  for (const f of new Set(Object.values(Manifest.TEXTS))) { assert.ok(fs.statSync(path.join(TEXTS, f)).size > 500, f); assert.ok(readme.includes("](" + f + ")"), f + " is in the table"); }
  assert.match(fs.readFileSync(path.join(__dirname, "..", "Dockerfile"), "utf8"), /^COPY base-image-licenses \.\/licenses\/base-image$/m);
});

test("the source code is what Alpine built from, checked, and only of the packages that ask for it", { skip: spawnSync("tar", ["--version"], { encoding: "utf8" }).stdout?.includes("GNU") ? false : "needs GNU tar" }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dvtt-sources-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const sha = b => crypto.createHash("sha512").update(b).digest("hex"), archive = Buffer.from("the source"), patch = Buffer.from("a patch");
  const recipe = (sum, version = "1.0.0") => {
    const at = path.join(dir, "aports"), folder = path.join(at, "aports-x", "main", "busybox"); fs.rmSync(at, { recursive: true, force: true }); fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "fix.patch"), patch); fs.writeFileSync(path.join(folder, "APKBUILD"), `pkgname=busybox\npkgver=${version}\npkgrel=2\ntouch /tmp/never\nsha512sums="\n${sum}  busybox-1.0.0.tar.bz2\n${sha(patch)}  fix.patch\n"\n`);
    return execFileSync("tar", ["-czf", "-", "-C", at, "aports-x"]);
  };
  const run = async tgz => { const asked = [], to = fs.mkdtempSync(path.join(dir, "to-")); return { made: await Sources.collect({ founds: [found("x64"), found("arm64")], dir: to, get: async url => { asked.push(url); return url.includes("gitlab") ? tgz : archive; } }), asked, to }; };
  const r = await run(recipe(sha(archive)));
  assert.deepEqual(r.made, ["busybox-1.0.0-r2"], "once for both packages and both processors, and zlib does not ask for it");
  assert.deepEqual(r.asked, ["https://gitlab.alpinelinux.org/alpine/aports/-/archive/" + RECIPE + "/aports-" + RECIPE + ".tar.gz?path=main/busybox", "https://distfiles.alpinelinux.org/distfiles/v3.25/busybox-1.0.0.tar.bz2"]);
  assert.deepEqual(fs.readdirSync(path.join(r.to, "busybox-1.0.0-r2")).sort(), ["aports-busybox.tar.gz", "busybox-1.0.0.tar.bz2"]); assert.match(fs.readFileSync(path.join(r.to, "README.txt"), "utf8"), /ssl_client \(GPL-2\.0-only\)/);
  await assert.rejects(run(recipe(sha("another"))), /not the file Alpine built from/);
  await assert.rejects(run(recipe(sha(archive), "1.0.1")), /is of 1\.0\.1-r2/);
  assert.throws(() => Sources.checksums('sha512sums="\n' + "a".repeat(128) + '  ../../etc/passwd\n"'), /cannot be read/);
});
