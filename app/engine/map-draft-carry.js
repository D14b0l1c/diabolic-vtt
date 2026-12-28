"use strict";
// Brings the map projects that were kept as files (engine/map-draft-files.js) into the server's database, once (docs/map-library.md, "Where
// the maps are kept"). Each is read back and compared before it counts as brought over. The files are only read: they stay as they are, and
// a server without the database goes on with them. When a project's files have changed since, because somebody drew with the database
// off, what they hold now comes in beside it as another project: neither is lost.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { isDeepStrictEqual } = require("node:util");
const { ID, create: createFiles } = require("./map-draft-files.js");
const { picturesOf } = require("./map-draft-database.js");

// What was brought over is noted in the database itself, so that an older copy of the database does not claim what it does not have.
const NOTE = { kind: "map-files", id: "atlas" }, BESIDE = " (from the files)";
const sha = b => crypto.createHash("sha256").update(b).digest("hex");

// everything of a project's folder in one sum, with the names
function sumOf(dir) {
  const hash = crypto.createHash("sha256");
  (function walk(at) { for (const f of fs.readdirSync(path.join(dir, at), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const rel = path.posix.join(at, f.name); if (f.isDirectory()) walk(rel); else if (f.isFile() && /\.jsonl?$/.test(f.name)) hash.update(rel + "\n" + sha(fs.readFileSync(path.join(dir, rel))) + "\n");
  } })("");
  return hash.digest("hex");
}

// root: the folder of the files. library: storage/repositories/library.js. pictures: storage/sqlite/assets.js. Answers how many came over.
async function carry({ root, library, pictures, warn = () => {}, newId = () => "map-" + crypto.randomBytes(8).toString("hex") }) {
  if (!fs.existsSync(root)) return 0;
  const { maps } = library, from = createFiles({ root, warn }); let note = await library.get(NOTE), carried = 0;
  const pictureFile = digest => path.join(root, "assets", digest.slice(7, 9), digest.slice(7));

  const noted = async (id, what) => { note = (await library.put([{ ...NOTE, name: "Drawings brought over from files", data: { projects: { ...(note ? note.data.projects : {}), [id]: what } }, rev: note ? note.rev : 0 }]))[0]; };
  const remove = async id => { const p = await maps.read(id); if (p) await maps.write([{ do: "removeProject", id, rev: p.rev }]); };

  for (const project of from.projects()) {
    const { id } = project; if (!ID.test(id)) continue;
    const sum = sumOf(path.join(root, id)), had = note && note.data.projects[id]; if (had && !had.begun && had.sum === sum) continue;
    let made = "";
    try {
      if (had && had.begun) await remove(had.begun); // the server stopped while it came over
      const before = had && had.begun ? had.before : had;
      const all = read(project), there = await maps.read(id);
      const as = !there && !before ? all : !before && same(there, all) ? null : beside(all);
      if (as) {
        await noted(id, { begun: as.project.id, ...(before ? { before } : {}) }); made = as.project.id;
        for (const p of as.pictures) pictures.keep(pictureFile(p.digest), { digest: p.digest, bytes: p.bytes }); // it measures the file too
        pictures.flush();
        const list = [{ do: "project", id: as.project.id, ...(project.gameId.startsWith("@") ? {} : { gameId: project.gameId }), name: as.project.name, document: as.project, rev: 0 },
          ...as.drafts.map(d => ({ do: "draft", id: as.project.id, ...d, keep: 10 })), ...as.edits.map(e => ({ do: "edit", id: as.project.id, ...e })),
          ...as.releases.map(r => ({ do: "release", id: as.project.id, ...r })), ...as.pictures.map(p => ({ do: "asset", id: as.project.id, ...p }))];
        for (let i = 0; i < list.length; i += 900) await maps.write(list.slice(i, i + 900));
        const now = await maps.read(as.project.id); let whole = same(now, as) && as.pictures.every(p => pictures.sound(p.digest, p.bytes));
        for (const r of as.releases) whole &&= isDeepStrictEqual(await maps.release(as.project.id, r.releaseId), r.document);
        if (!whole) throw new Error("it was not the same when it was read back");
      }
      await noted(id, { sum, as: as ? as.project.id : id }); if (as) carried++;
    } catch (e) {
      if (made) await remove(made); // when that fails too, nothing is served: the database is not usable
      warn("The map project “" + project.name + "” (" + id + ") was not brought into the database, and is still in its files: " + e.message);
    }
  }
  return carried;

  function read(project) {
    const drafts = [], edits = [], releases = [], images = [];
    for (const { id: boardId, name } of project.boards) {
      const copies = from.revisions(project.id, boardId).sort((a, b) => a - b), kept = [];
      for (const revision of copies) try { drafts.push({ boardId, revision, document: from.readCopy(project.id, boardId, revision) }); kept.push(revision); } catch (e) { warn("Copy " + revision + " of the room “" + name + "” cannot be read and was left out: " + e.message); }
      if (!kept.length) { warn("The room “" + name + "” of “" + project.name + "” cannot be read. It stays in its files."); continue; }
      for (const revision of copies) for (const edit of from.readEdits(project.id, boardId, revision, { look: true })) if (edit.revision > kept[0]) edits.push({ boardId, revision: edit.revision, edit });
    }
    const dir = path.join(root, project.id, "releases");
    for (const { id: releaseId } of project.releases || []) { const file = path.join(dir, releaseId + ".json"); if (!releases.some(r => r.releaseId === releaseId) && fs.existsSync(file)) releases.push({ releaseId, document: JSON.parse(fs.readFileSync(file, "utf8")) }); }
    for (const [digest, p] of picturesOf(project)) {
      const bytes = from.readAsset(digest); if (!bytes || "sha256:" + sha(bytes) !== digest) { warn("A picture of “" + project.name + "” is missing or damaged" + (p.name ? ": " + p.name : "") + "."); continue; }
      images.push({ digest, bytes: bytes.length, mime: p.mime, width: p.width, height: p.height });
    }
    return { project, drafts, edits, releases, pictures: images };
  }
  // is what the database has of a project what its files have
  function same(row, all) {
    const list = (rows, key) => Object.fromEntries(rows.map(r => [r.boardId + "/" + r.revision, r[key]]));
    return !!row && isDeepStrictEqual(row.document, all.project) && isDeepStrictEqual(list(row.drafts, "document"), list(all.drafts, "document")) && isDeepStrictEqual(list(row.edits, "edit"), list(all.edits, "edit"))
      && isDeepStrictEqual(row.releases.map(r => r.releaseId).sort(), all.releases.map(r => r.releaseId).sort()) && isDeepStrictEqual(row.assets.map(a => a.digest).sort(), all.pictures.map(p => p.digest).sort());
  }
  function beside(all) { return { ...all, project: { ...all.project, id: newId(), name: all.project.name.slice(0, 80 - BESIDE.length) + BESIDE } }; }
}

module.exports = { carry, NOTE };
