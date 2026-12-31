// Diabolic VTT - the original cards and art of the community homebrew (homebrew/README.md, "Available collections"): which pictures belong to
// an entry, and whose they are. The pictures are not in the application's image. A server has them when the homebrew folder is beside it
// (docs/workshop.md, "The creators' pictures"); without the folder nothing is shown. Only what a creator's folder lists is ever served.
//
//   <folder>/<creator>/collection.json         the creator's collection: its source.author is who made the pictures
//   <folder>/<creator>/original-cards/<entry id>-<n>.webp        the cards of an entry
//   <folder>/<creator>/original-cards/<entry id>-art-<n>.webp    its art alone, shown first
//
// create({ dir, warn }) -> { of(key), byPost(text, name), at(url) }
//   of        what belongs to an entry's key ("hb-<source id>:<kind>:<id>")
//   byPost    the same for a copy of an entry under another key: every entry names its original post at its end
//   at        a picture by its address: { file, name, credit }, or null
// A set: { name, by, page?, post?, credit, pictures: [address] }
"use strict";
const fs = require("node:fs"), path = require("node:path"), Contract = require("./content-contract.js");
const BASE = "/homebrew-pictures/", FOLDER = /^[a-z0-9][a-z0-9-]{0,63}$/, FILE = /^([a-z0-9][a-z0-9-]*?)(-art)?-(\d{1,3})\.webp$/;
const POST = /Original post: (https:\/\/[^\s*<>"]{1,300}?)[*.]*\s*$/m;
const web = v => (typeof v === "string" && /^https:\/\/[^\s<>"]{1,300}$/.test(v) ? v : "");
const plain = v => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
const postOf = text => { const m = POST.exec(String(text ?? "")); return m ? web(m[1]) : ""; };

function create({ dir, warn = () => {} }) {
  let index = null; // read when the first picture is asked for, and kept
  function read() {
    if (index) return index;
    index = { keys: new Map(), posts: new Map(), files: new Map() };
    let folders = []; try { folders = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory() && FOLDER.test(d.name)).map(d => d.name).sort(); } catch { return index; }
    for (const folder of folders) try { creator(folder); } catch (e) { warn(`The pictures in homebrew/${folder} are not shown: ${e.message}`); }
    return index;
  }
  function creator(folder) {
    const cards = path.join(dir, folder, "original-cards"); if (!fs.existsSync(cards)) return;
    const pack = JSON.parse(fs.readFileSync(path.join(dir, folder, "collection.json"), "utf8").replace(/^\ufeff/, "")), by = plain(pack.source && pack.source.author), space = Contract.namespaceOf(pack.source && pack.source.id);
    if (!by || !space || !Array.isArray(pack.entries)) throw Error("its collection does not say who made it.");
    const files = new Map();
    for (const f of fs.readdirSync(cards, { withFileTypes: true })) { const m = f.isFile() && FILE.exec(f.name); if (m) files.set(m[1], [...(files.get(m[1]) || []), { file: f.name, art: !!m[2], n: Number(m[3]) }]); }
    for (const e of pack.entries) {
      const own = e && files.get(e.id); if (!own) continue;
      const data = e.data || {}, post = postOf(data.text) || postOf(data.source && data.source.attribution), name = plain(e.name);
      const set = Object.freeze({ name, by, ...(web(pack.source.url) ? { page: pack.source.url } : {}), ...(post ? { post } : {}), credit: `Picture by ${by}.` + (post ? ` Original post: ${post}` : ""),
        pictures: Object.freeze(own.sort((a, b) => b.art - a.art || a.n - b.n).map(f => `${BASE}${folder}/${f.file}`)) });
      index.keys.set(`${space}:${e.kind}:${e.id}`, set);
      if (post) index.posts.set(post, [...(index.posts.get(post) || []), set]);
      for (const f of own) index.files.set(`${BASE}${folder}/${f.file}`, { file: path.join(cards, f.file), name, credit: set.credit });
    }
  }
  // several entries can come from one post: then the name decides, and an unknown one gets none rather than another's
  function byPost(text, name) {
    const post = postOf(text), all = (post && read().posts.get(post)) || [], same = plain(name).toLowerCase();
    return all.find(s => s.name.toLowerCase() === same) || (all.length === 1 ? all[0] : null);
  }
  return Object.freeze({ of: key => read().keys.get(String(key)) || null, byPost, at: url => (typeof url === "string" && read().files.get(url)) || null });
}
module.exports = { create, BASE };
