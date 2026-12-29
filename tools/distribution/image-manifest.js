#!/usr/bin/env node
// What an image is built on, as an SPDX 2.3 file that security and license scanners read (docs/image-contents.md): the
// application, Node.js with what is built into it, npm's packages, and every Alpine Linux package, each with version and license.
//
//   node tools/distribution/image-manifest.js --out <file> --image <image> [--image <the same version for another processor>]
//
//   node tools/distribution/image-manifest.js --save <file.json> --image <image>      only keeps what the image says of itself
//
// Such a kept file can stand in the place of an image, also for image-sources.js: an image for another processor does not run here.
//
// It asks the image itself, in a container without a network, so it lists what is there and not what should be. It stops when a
// package is under a license whose text the image does not carry (app/base-image-licenses/). The same images give the same bytes.
// Exits 0, 1 when it cannot be made, 2 on bad usage. Needs Docker; Node built-ins only.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..", ".."), REPOSITORY = "https://github.com/D14b0l1c/diabolic-vtt";
// the license ids Alpine names, and the files of app/base-image-licenses/ with their texts
const TEXTS = Object.freeze({ "GPL-2.0-only": "GPL-2.0.txt", "GPL-2.0-or-later": "GPL-2.0.txt", "GPL-3.0-or-later": "GPL-3.0.txt", "LGPL-2.1-or-later": "LGPL-2.1.txt", "GCC-exception-3.1": "GCC-RUNTIME-LIBRARY-EXCEPTION.txt",
  "MPL-2.0": "MPL-2.0.txt", "Apache-2.0": "Apache-2.0.txt", MIT: "MIT-and-BSD-musl.txt", "BSD-2-Clause": "MIT-and-BSD-musl.txt", "BSD-3-Clause": "MIT-and-BSD-musl.txt", Zlib: "Zlib.txt" });
const PLATFORMS = { x64: "linux/amd64", arm64: "linux/arm64" };
const SPDX_EXPRESSION = /^\(?[A-Za-z0-9.+-]+(\)?\s+(AND|OR|WITH)\s+\(?[A-Za-z0-9.+-]+)*\)?$/;

// Runs inside the image. It only reads.
function inside() {
  const fs = require("fs"), path = require("path"), read = f => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } }, npm = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f);
      else if (e.name === "package.json" && /node_modules\/(@[^/]+\/)?[^/]+$/.test(dir)) { const p = JSON.parse(read(f)); npm.push({ name: p.name, version: p.version, license: typeof p.license === "string" ? p.license : "" }); }
    }
  })("/usr/local/lib/node_modules");
  const texts = path.join("/app", "licenses", "base-image");
  console.log(JSON.stringify({ arch: process.arch, app: JSON.parse(read("/app/package.json")).version, build: process.env.APP_BUILD || "", versions: process.versions, alpine: read("/etc/alpine-release").trim(),
    apk: read("/usr/lib/apk/db/installed") || read("/lib/apk/db/installed"), npm, texts: fs.existsSync(texts) ? fs.readdirSync(texts) : [] }));
}
const readImage = image => JSON.parse(execFileSync("docker", ["run", "--rm", "--network", "none", "--read-only", "--cap-drop", "ALL", "--entrypoint", "node", image, "-e", "(" + inside + ")()"], { encoding: "utf8", maxBuffer: 1 << 26 }));

// An image, or a .json file that --save made of one: { image, found }.
const look = image => (image.endsWith(".json") ? JSON.parse(fs.readFileSync(image, "utf8")) : { image, found: readImage(image) });

// Alpine's own list of what is installed: one block for each package, one letter for each field.
function alpinePackages(text) {
  const out = text.split("\n\n").map(block => Object.fromEntries(block.split("\n").filter(l => /^[PVALocU]:/.test(l)).map(l => [l[0], l.slice(2).trim()]))).filter(p => p.P)
    .map(p => ({ name: p.P, version: p.V, arch: p.A, license: p.L || "", origin: p.o || p.P, commit: p.c || "", url: p.U || "" }));
  if (!out.length || out.some(p => !p.version || !p.license || !/^[0-9a-f]{40}$/.test(p.commit))) throw new Error("the image's list of Alpine packages cannot be read");
  return out.sort((a, b) => (a.name < b.name ? -1 : 1));
}
const licenseIds = expression => expression.split(/[\s()]+/).filter(w => w && !["AND", "OR", "WITH"].includes(w));

// The packages whose license has no text in the image, one line for each.
function missingTexts(found) {
  const have = new Set(found.texts);
  return alpinePackages(found.apk).flatMap(p => licenseIds(p.license).filter(id => !Object.hasOwn(TEXTS, id) || !have.has(TEXTS[id])).map(id => p.name + ": " + id));
}

// images: [{ image, found }], one for each processor. commit and created name the source it was built from.
function manifest({ images, commit, created }) {
  const version = images[0].found.app, seen = new Set(), packages = [], relationships = [], id = (...parts) => "SPDXRef-" + parts.join("-").replace(/[^A-Za-z0-9.-]+/g, "-");
  const purl = (type, locator) => [{ referenceCategory: "PACKAGE-MANAGER", referenceType: "purl", referenceLocator: "pkg:" + type + "/" + locator }];
  const add = (SPDXID, p, inside, relationshipType = "CONTAINS") => {
    if (!seen.has(SPDXID)) {
      seen.add(SPDXID); const { license = "", ...rest } = p, declared = SPDX_EXPRESSION.test(license) ? license : "NOASSERTION";
      packages.push({ SPDXID, downloadLocation: "NOASSERTION", filesAnalyzed: false, licenseConcluded: "NOASSERTION", licenseDeclared: declared, copyrightText: "NOASSERTION", ...rest });
    }
    const r = { spdxElementId: inside, relationshipType, relatedSpdxElement: SPDXID }; if (!relationships.some(x => JSON.stringify(x) === JSON.stringify(r))) relationships.push(r);
    return SPDXID;
  };
  for (const { image, found } of images) {
    if (found.app !== version || found.build !== images[0].found.build) throw new Error("the images are not of the same version and commit");
    if (found.build && !commit.startsWith(found.build)) throw new Error("the image was built from " + found.build + ", and this checkout is " + commit.slice(0, 12));
    const platform = PLATFORMS[found.arch]; if (!platform) throw new Error("this tool does not know the processor " + found.arch);
    const none = missingTexts(found); if (none.length) throw new Error("the image carries no text of the license of " + none.join(", ") + " (app/base-image-licenses/ and TEXTS in this tool)");
    const digest = /@sha256:([0-9a-f]{64})$/.exec(image), label = platform.split("/")[1];
    const top = add(id("Image", label), { name: "diabolic-vtt-image-" + label, versionInfo: version, comment: "The container image for " + platform + ": " + image, primaryPackagePurpose: "CONTAINER", ...(digest && { externalRefs: purl("oci", "diabolic-vtt@sha256%3A" + digest[1] + "?arch=" + label + "&repository_url=" + encodeURIComponent(image.split("@")[0].replace(/:[\w.-]+$/, ""))) }) }, "SPDXRef-DOCUMENT", "DESCRIBES");
    add(id("Application"), { name: "diabolic-vtt", versionInfo: version, license: "MIT", downloadLocation: "git+" + REPOSITORY + "@" + commit, homepage: REPOSITORY, primaryPackagePurpose: "APPLICATION", comment: "No npm packages. Campaign, rules and art notices: THIRD-PARTY-NOTICES.md and the files it names.", externalRefs: purl("github", "d14b0l1c/diabolic-vtt@" + commit) }, top);
    const { node, modules, napi, ...builtIn } = found.versions;
    const engine = add(id("Node.js", node), { name: "node", versionInfo: node, license: "MIT", homepage: "https://nodejs.org", externalRefs: [{ referenceCategory: "SECURITY", referenceType: "cpe23Type", referenceLocator: "cpe:2.3:a:nodejs:node.js:" + node + ":*:*:*:*:*:*:*" }, ...purl("generic", "node@" + node)] }, top);
    for (const name of Object.keys(builtIn).sort()) if (builtIn[name]) add(id("Node.js", "part", name, builtIn[name]), { name, versionInfo: builtIn[name], comment: "Built into Node.js. Its license is in Node.js's LICENSE file." }, engine);
    for (const p of [...found.npm].sort((a, b) => (a.name + "@" + a.version < b.name + "@" + b.version ? -1 : 1))) add(id("npm", p.name, p.version), { name: p.name, versionInfo: p.version, license: p.license, externalRefs: purl("npm", p.name.replace("@", "%40") + "@" + p.version) }, top);
    for (const p of alpinePackages(found.apk)) add(id("Alpine", p.arch, p.name, p.version), { name: p.name, versionInfo: p.version, license: p.license, supplier: "Organization: Alpine Linux", ...(p.url && { homepage: p.url }), sourceInfo: "Built from main/" + p.origin + " of https://gitlab.alpinelinux.org/alpine/aports at commit " + p.commit, externalRefs: purl("apk", "alpine/" + p.name.replaceAll("+", "%2B") + "@" + p.version + "?arch=" + p.arch + "&distro=alpine-" + found.alpine) }, top);
  }
  const body = { packages, relationships }, print = crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 16);
  return { spdxVersion: "SPDX-2.3", dataLicense: "CC0-1.0", SPDXID: "SPDXRef-DOCUMENT", name: "diabolic-vtt-" + version, documentNamespace: REPOSITORY + "/spdx/diabolic-vtt-" + version + "-" + commit.slice(0, 12) + "-" + print,
    creationInfo: { created, creators: ["Tool: diabolic-vtt-image-manifest"] }, ...body };
}

function parseArgs(argv) {
  const o = { out: "", save: "", images: [] };
  for (let i = 0; i < argv.length; i += 2) {
    const [a, v] = [argv[i], argv[i + 1]]; if (!["--out", "--save", "--image"].includes(a) || !v || v.startsWith("--")) throw new Error("usage: --out <file> --image <image> [--image <image>]");
    if (a === "--image") o.images.push(v); else o[a.slice(2)] = v;
  }
  if (!o.out === !o.save || !o.images.length || (o.save && o.images.length > 1)) throw new Error("give --out and at least one --image, or --save and one --image");
  return o;
}

module.exports = { TEXTS, look, alpinePackages, licenseIds, missingTexts, manifest, parseArgs };

if (require.main === module) {
  let o; try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  try {
    if (o.save) { fs.writeFileSync(o.save, JSON.stringify(look(o.images[0])) + "\n"); process.exit(0); }
    const [commit, time] = execFileSync("git", ["show", "-s", "--format=%H %ct", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim().split(" ");
    const m = manifest({ images: o.images.map(look), commit, created: new Date(time * 1000).toISOString().replace(".000Z", "Z") });
    fs.writeFileSync(o.out, JSON.stringify(m, null, 2) + "\n");
    console.log("ok   " + m.packages.length + " packages, every Alpine package with the text of its license in the image");
  } catch (e) { console.error("FAIL " + e.message); process.exitCode = 1; }
}
