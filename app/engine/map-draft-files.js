"use strict";
// Where map projects and their drafts are kept on the disk. engine/map-drafts.js decides what an edit does; this file only reads
// and writes, so another kind of storage can take its place by answering the same calls.
//   <root>/<project>/project.json                      the project and its boards
//   <root>/<project>/drafts/<board>/<revision>.json    the whole draft at that revision
//   <root>/<project>/drafts/<board>/<revision>.jsonl   the edits after it, one line each
//   <root>/<project>/releases/<release>.json           a room as it was put in the game; never changed
//   <root>/assets/<first two digits>/<digest>          a picture, kept once however many projects use it
// One server process writes here. Ids are made by the server and checked before they come into a path.
const fs = require("node:fs");
const path = require("node:path");
const SafeWrite = require("./safe-write.js");

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const RELEASE = /^rel_[0-9a-f]{32}$/;
const KEPT = 2; // whole copies of a draft: the newest, and the one before it in case the newest cannot be read

// before(path, made): told of a project's file, a release or a picture before it is written, or of its whole folder (made) when the project is new.
function create({ root, before = () => {}, warn = () => {} }) {
  const part = id => { if (typeof id !== "string" || !ID.test(id)) throw new Error("Not an id."); return id; };
  const projectFile = id => path.join(root, part(id), "project.json");
  const draftDir = (project, board) => path.join(root, part(project), "drafts", part(board));
  const assetFile = digest => { const m = /^sha256:([0-9a-f]{64})$/.exec(digest); if (!m) throw new Error("Not a digest."); return path.join(root, "assets", m[1].slice(0, 2), m[1]); };
  const revisions = dir => { try { return fs.readdirSync(dir).map(f => /^(\d{1,15})\.json$/.exec(f)).filter(Boolean).map(m => Number(m[1])).sort((a, b) => b - a); } catch (e) { if (e.code === "ENOENT") return []; throw e; } };

  return Object.freeze({
    projects() {
      let names; try { names = fs.readdirSync(root); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
      return names.filter(n => ID.test(n)).sort().map(n => {
        try { return this.project(n); } catch (e) { warn("The map project " + n + " could not be read: " + e.message); return null; }
      }).filter(Boolean);
    },
    // null: there is none
    project(id) {
      if (typeof id !== "string" || !ID.test(id)) return null;
      try { return JSON.parse(fs.readFileSync(projectFile(id), "utf8")); } catch (e) { if (e.code === "ENOENT" || e.code === "ENOTDIR") return null; throw e; }
    },
    saveProject(project) {
      const file = projectFile(project.id);
      const made = !fs.existsSync(file); before(made ? path.dirname(file) : file, made);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      SafeWrite.replaceFile(file, JSON.stringify(project), { mode: 0o600, retries: 20 });
      SafeWrite.flushFolder(root);
    },
    // when anything of it was last written, as an ISO date, or null
    changedAt(id) {
      const at = [], look = f => { try { at.push(fs.statSync(f).mtimeMs); } catch (e) { if (e.code !== "ENOENT") throw e; } }, drafts = path.join(root, part(id), "drafts");
      look(projectFile(id)); let boards = []; try { boards = fs.readdirSync(drafts); } catch (e) { if (e.code !== "ENOENT") throw e; }
      for (const b of boards) for (const f of fs.readdirSync(path.join(drafts, b))) look(path.join(drafts, b, f));
      return at.length ? new Date(Math.max(...at)).toISOString() : null;
    },
    // Everything of a project; with kept, all but the project itself. It has another name first, so that a stop halfway leaves no half of it.
    removeProject(id, kept = false) {
      const dir = path.join(root, part(id)), away = f => { if (!fs.existsSync(f)) return; const gone = path.join(root, ".removed-" + id + "-" + path.basename(f)); fs.rmSync(gone, { recursive: true, force: true }); fs.renameSync(f, gone); SafeWrite.flushFolder(root); try { fs.rmSync(gone, { recursive: true, force: true, maxRetries: 5 }); } catch (e) { warn("What was deleted of a map project is still on the disk: " + e.message); } };
      if (kept) for (const f of ["drafts", "releases"]) away(path.join(dir, f)); else away(dir);
    },
    removeBoard(project, board) { try { fs.rmSync(draftDir(project, board), { recursive: true, force: true, maxRetries: 5 }); } catch (e) { warn("The drawing of a deleted room is still on the disk: " + e.message); } },
    // A release is written once: the same id is the same content.
    saveRelease(project, id, text) {
      if (!RELEASE.test(id)) throw new Error("Not a release id.");
      const dir = path.join(root, part(project), "releases"), file = path.join(dir, id + ".json");
      if (fs.existsSync(file)) return;
      before(file, false);
      fs.mkdirSync(dir, { recursive: true });
      SafeWrite.replaceFile(file, text, { mode: 0o600, retries: 20 });
      SafeWrite.flushFolder(path.dirname(dir));
    },
    // Pictures by their content. A file in place is whole: it is written beside and renamed.
    saveAsset(digest, bytes) {
      const file = assetFile(digest);
      if (fs.existsSync(file)) return;
      before(file, false);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      SafeWrite.replaceFile(file, bytes, { mode: 0o600, retries: 20 });
    },
    readAsset(digest) { try { return fs.readFileSync(assetFile(digest)); } catch (e) { if (e.code === "ENOENT") return null; throw e; } },
    // the whole copies there are, newest first
    revisions: (project, board) => revisions(draftDir(project, board)),
    readCopy: (project, board, revision) => JSON.parse(fs.readFileSync(path.join(draftDir(project, board), revision + ".json"), "utf8")),
    saveCopy(project, board, copy) {
      const dir = draftDir(project, board);
      fs.mkdirSync(dir, { recursive: true });
      SafeWrite.replaceFile(path.join(dir, copy.revision + ".json"), JSON.stringify(copy), { mode: 0o600, retries: 20 });
      SafeWrite.flushFolder(path.dirname(dir));
      for (const old of revisions(dir).slice(KEPT)) for (const end of [".json", ".jsonl"]) {
        try { fs.unlinkSync(path.join(dir, old + end)); } catch (e) { if (e.code !== "ENOENT") warn("An old copy of a map draft could not be removed: " + e.message); }
      }
    },
    // The edits after a copy. A line is answered for only once its line end is on the disk, so what follows the last line end
    // was cut off by a crash before anybody was told it was saved: it is dropped.
    readEdits(project, board, revision, { look = false } = {}) { // look: the file is not to be touched
      const file = path.join(draftDir(project, board), revision + ".jsonl");
      let text; try { text = fs.readFileSync(file); } catch (e) { if (e.code === "ENOENT") return []; throw e; }
      const end = text.lastIndexOf(10) + 1;
      if (end < text.length && !look) fs.truncateSync(file, end);
      return text.toString("utf8", 0, end).split("\n").slice(0, -1).map(line => JSON.parse(line));
    },
    // On the disk when this returns. A failed one leaves the file as it was, or throws with e.unsure set when that failed too.
    appendEdit(project, board, revision, edit) {
      const dir = draftDir(project, board), file = path.join(dir, revision + ".jsonl"), fd = fs.openSync(file, "a", 0o600);
      let size;
      try {
        size = fs.fstatSync(fd).size;
        fs.writeFileSync(fd, JSON.stringify(edit) + "\n");
        fs.fsyncSync(fd);
      } catch (e) {
        try { if (size !== undefined) fs.ftruncateSync(fd, size); } catch { e.unsure = true; }
        throw e;
      } finally { fs.closeSync(fd); }
      if (size === 0) SafeWrite.flushFolder(dir);
    },
  });
}

module.exports = { ID, create };
