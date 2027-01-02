#!/usr/bin/env node
// The Character Builder page as one file that needs no server: node tools/distribution/build-character-file.js [output folder]
// It takes characters.html with its style, scripts, rules engine and free rules lists, and writes them into one HTML file that
// a browser opens from the disk (docs/character-builder-file.md). The same source always gives the same bytes.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const ROOT = path.join(__dirname, "..", ".."), APP = path.join(ROOT, "app"), CLIENT = path.join(APP, "client"), SRD = path.join(APP, "catalogs", "srd-5.1");
const read = (...p) => fs.readFileSync(path.join(...p), "utf8").replace(/\r\n/g, "\n");
const LISTS = ["weapons", "armor", "gear", "tools", "packs", "mounts-vehicles", "magic-items", "spells", "feats", "conditions", "attribution"];

// Text put inside a <script> may not hold what ends or hides one.
function inScript(text, name) {
  if (/<!--/.test(text)) throw new Error(name + " holds <!--, which cannot be written into a page");
  return text.replace(/<\/(script)/gi, "<\\/$1");
}
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function swap(html, from, to) {
  if (html.split(from).length !== 2) throw new Error("characters.html has changed: expected once: " + from);
  return html.replace(from, () => to);
}

// The rules engine as the server sends it (GET /engine/bundle.js): the server's own code for it, so the two cannot differ.
function engineBundle() {
  const server = read(APP, "server.js"), start = server.indexOf("const ENGINE_MODULES = "), end = server.indexOf("\n}\n", server.indexOf("function engineBundle()"));
  if (start < 0 || end < start) throw new Error("the rules engine bundle was not found in app/server.js");
  return vm.runInNewContext("(() => {" + server.slice(start, end + 3) + "return engineBundle().body.toString('utf8'); })()", { fs, path, crypto, Buffer, __dirname: APP }).replace(/\r\n/g, "\n");
}

// Runs before the page's scripts: the rules lists are in the file, and nothing else is asked for.
function offline(lists, minion) {
  const kept = window.fetch;
  window.fetch = (url, options) => (Object.hasOwn(lists, url) ? Promise.resolve(new Response(JSON.stringify(lists[url]), { headers: { "Content-Type": "application/json" } })) : url === "/api/saved-heroes" ? Promise.reject(new TypeError("There is no server.")) : kept(url, options)); // heroes stay in the browser
  // a hero from a game can have the server's stand-in picture
  addEventListener("error", e => { if (e.target instanceof HTMLImageElement && /\/minion\.svg$/.test(e.target.src)) e.target.src = minion; }, true);
}

function build() {
  const version = JSON.parse(read(APP, "package.json")).version;
  const lists = Object.fromEntries(LISTS.map(f => ["/srd/" + f + ".json", JSON.parse(read(SRD, f + ".json"))]));
  const minion = "data:image/svg+xml;base64," + Buffer.from(read(CLIENT, "minion.svg")).toString("base64");
  let html = read(CLIENT, "characters.html");
  // the file is the builder alone: the frame of the screens (client/shell) leads to pages of a server, and the file has none
  html = html.replace(/<script src="shell\/[^"]+"><\/script>\r?\n/g, "");
  html = swap(html, '<link rel="stylesheet" href="shell/shell.css">\n', "");
  html = swap(html, '<body class="characters ui-new">', '<body class="characters">');
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => "<script>\n" + inScript(src === "/engine/bundle.js" ? engineBundle() : read(CLIENT, src), src) + "\n</script>");
  const more = ["import-gaps.css", "add-to.css"];
  for (const f of more) html = swap(html, '<link rel="stylesheet" href="' + f + '">\n', "");
  html = swap(html, '<link rel="stylesheet" href="style.css">', "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'\">\n" +
    "<!--\nDiabolic VTT Character Builder " + version + "\n\n" + read(ROOT, "LICENSE").trim().replace(/--/g, "- -") + "\n-->\n" +
    "<style>\n" + ["style.css", ...more].map(f => read(CLIENT, f)).join("\n") + "\n</style>\n<script>\n" + inScript("(" + offline + ")(" + JSON.stringify(lists) + ", " + JSON.stringify(minion) + ");", "the rules lists") + "\n</script>");
  html = swap(html, '  <p><a href="/">Back to the table</a></p>\n', "");
  html = swap(html, "Save one as a file, or add it to a campaign or a game when you like.", "Save one as a file to play it.");
  html = swap(html, '<p class="hint">In a game, <b>Load a saved hero</b> offers all of these. For another server, use the file.</p>',
    '<p class="hint">To play one: choose <b>Save as file</b> here. In the game, choose <b>Load a saved hero</b>, then <b>Bring in a hero file or sheet PDF</b>.</p>\n' +
    '  <p class="hint">Diabolic VTT Character Builder ' + esc(version) + ". It works without the internet and sends nothing. " + esc(lists["/srd/attribution.json"].attribution) +
    " The rules material was shortened and reformatted. Diabolic VTT is not affiliated with, endorsed, sponsored, or specifically approved by Wizards of the Coast LLC.</p>");
  if (/<(script|img|link|iframe)\b[^>]*\b(src|href)="(?!data:)/.test(html.replace(/<script>[\s\S]*?<\/script>/g, ""))) throw new Error("characters.html loads something this tool does not put into the file");
  return { name: "diabolic-vtt-character-builder-" + version + ".html", html };
}

module.exports = { build, engineBundle };
if (require.main === module) {
  const out = path.resolve(process.argv[2] || "dist"), { name, html } = build();
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, name), html);
  console.log(path.join(out, name) + "  " + Buffer.byteLength(html) + " bytes  sha256:" + crypto.createHash("sha256").update(html).digest("hex"));
}
