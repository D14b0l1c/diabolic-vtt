"use strict";
// The installer's files, all in the folder of compose.yaml (docs/installer.md):
//
//   packs/<id>/              the campaigns the tabletop offers
//   install.lock.json        what the installer put there: release, image, and every campaign's revision and file hashes
//   .dvtt/staging/           a change being made: in/<id>/ new campaigns, next.json the next lock, out/ what will be the rollback
//   .dvtt/rollback/          the way back: lock.json the previous lock, packs/<id>/ the campaigns the last change took out
//   .dvtt/journal.json       a change is under way; its moves are listed in it
//
// A change is made in this order, so that a stop at any point leaves something the next run can finish or undo:
//   prepare   writes everything that is new into staging/, then the journal. packs/ is not touched. Only this can fill the disk.
//   move      renames campaigns from packs/ to staging/out/ and from staging/in/ (or rollback/) to packs/
//   commit    renames the journal to journal.done.json: from here on a recovery finishes the change. Then lock, rollback, tidy up.
//   undo      renames back what was moved, then the journal to journal.undone.json, then tidies up
// Where a campaign is says which of its renames were made, so nothing is guessed and nothing else needs recording.
const fs = require("node:fs");
const path = require("node:path");
const { replaceFile, flushFolder } = require("../engine/safe-write.js");
const { fingerprint, moveFolder } = require("../engine/game-library.js");
const CampaignPackage = require("../engine/campaign-package.js");
const { validatePack } = require("../engine/campaign-creator.js");
const { ID, sha256 } = require("./source.js");

const LOCK_FORMAT = 1, JOURNAL_FORMAT = 1;
const JUNK = /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i; // what a file manager leaves by looking at a folder: not a change
const json = v => JSON.stringify(v, null, 2) + "\n";
const lstat = f => { try { return fs.lstatSync(f); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
const there = f => lstat(f) !== null;
const remove = f => fs.rmSync(f, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
const move = (from, to) => { moveFolder(from, to); flushFolder(path.dirname(from)); flushFolder(path.dirname(to)); };

// Every file of a campaign folder and its hash, hidden ones too; a link or a device is never followed.
function listing(dir, rel = "", out = {}) {
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) listing(dir, r, out);
    else if (!JUNK.test(e.name)) out[r] = e.isFile() ? sha256(fs.readFileSync(path.join(dir, r))) : "not a file";
  }
  return out;
}
// How a folder differs from the files it should hold: [] or the names, each with what happened to it.
function differences(dir, files) {
  if (!lstat(dir).isDirectory()) return ["the folder itself: replaced by something else"];
  const now = listing(dir), names = [...new Set([...Object.keys(files), ...Object.keys(now)])].sort();
  return names.filter(n => now[n] !== files[n]).map(n => n + ": " + (!Object.hasOwn(files, n) ? "added" : !Object.hasOwn(now, n) ? "missing" : "changed"));
}

function open(install) {
  const at = (...p) => path.join(install, ...p), hidden = at(".dvtt"), staging = path.join(hidden, "staging"), rollback = path.join(hidden, "rollback");
  const P = { packs: at("packs"), lock: at("install.lock.json"), hidden, staging, rollback, journal: path.join(hidden, "journal.json"), done: path.join(hidden, "journal.done.json"), undone: path.join(hidden, "journal.undone.json") };
  const pack = id => path.join(P.packs, id), kept = id => path.join(rollback, "packs", id), fresh = id => path.join(staging, "in", id), out = id => path.join(staging, "out", "packs", id);

  function readLock(file, name) {
    let raw; try { raw = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { if (e.code === "ENOENT") return null; throw new Error(name + " cannot be read, so nothing is changed: " + e.message); }
    if (!raw || raw.format !== LOCK_FORMAT || !Array.isArray(raw.packs) || raw.packs.some(p => !p || !ID.test(p.id) || !p.files || typeof p.files !== "object")) throw new Error(name + " is not one this installer reads, so nothing is changed. Was it written by a newer version?");
    return raw;
  }
  // campaign folders, the host's own among them (the library reads every folder that is not hidden)
  function folders() {
    const st = lstat(P.packs); if (!st) return null;
    if (!st.isDirectory()) throw new Error("packs is not a folder. The installer does not work through a link.");
    return fs.readdirSync(P.packs, { withFileTypes: true }).filter(e => !e.name.startsWith(".") && (e.isDirectory() || e.isSymbolicLink())).map(e => e.name).sort();
  }
  const pending = () => (there(P.done) ? "done" : there(P.undone) ? "undone" : there(P.journal) ? "open" : "");
  function readJournal(file) {
    let j; try { j = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { throw new Error("The journal of the interrupted change cannot be read (" + e.message + "). Nothing was moved."); }
    if (!j || j.format !== JOURNAL_FORMAT || !Array.isArray(j.moves) || j.moves.some(m => !m || !ID.test(m.id))) throw new Error("The journal of the interrupted change is not one this installer reads. Nothing was moved.");
    return j;
  }
  // where the new folder of a move comes from: unpacked just now, or kept from the change before
  const origin = m => (m.in === "kept" ? kept(m.id) : fresh(m.id));

  // One campaign's ZIP, unpacked into staging and checked to be the campaign the catalog names. Answers its file hashes.
  function unpack(p, bytes) {
    const dir = fresh(p.id), wrong = why => { throw new Error(p.asset + " is not the campaign the catalog names: " + why + "."); };
    for (const e of CampaignPackage.readZip(bytes)) {
      const rel = e.name.startsWith(p.id + "/") ? e.name.slice(p.id.length + 1) : wrong("it holds " + e.name.slice(0, 80) + ", outside its folder");
      if (!CampaignPackage.ALLOWED.test(rel)) wrong("it holds " + rel.slice(0, 80) + ", a kind of file no campaign has");
      const f = path.join(dir, ...rel.split("/"));
      fs.mkdirSync(path.dirname(f), { recursive: true });
      replaceFile(f, e.data);
    }
    if (!there(path.join(dir, "campaign.json"))) wrong("it has no campaign.json");
    if (fingerprint(dir) !== p.revision) wrong("its content is another revision");
    const check = validatePack(dir); if (!check.ok) wrong(check.errors.slice(0, 3).join(" "));
    if (JSON.parse(fs.readFileSync(path.join(dir, "campaign.json"), "utf8")).id !== p.id) wrong("its campaign.json has another id");
    return listing(dir);
  }

  // Everything a plan needs, made ready beside packs/. running: the tabletop was running, for whoever has to recover.
  function prepare(plan, source, { running = false } = {}) {
    if (pending()) throw new Error("An interrupted change has to be recovered first.");
    try {
      remove(staging);
      fs.mkdirSync(path.join(staging, "in"), { recursive: true }); fs.mkdirSync(path.join(staging, "out", "packs"), { recursive: true });
      fs.mkdirSync(P.packs, { recursive: true });
      if (fs.statSync(P.packs).dev !== fs.statSync(staging).dev) throw new Error("packs is on another disk than the folder it is in. Campaigns are changed by renaming, which needs one disk.");
      fs.accessSync(P.packs, fs.constants.W_OK);
      for (const m of plan.moves) if (m.in === "zip") plan.next.packs.find(p => p.id === m.id).files = unpack(m.pack, source.read(m.pack));
      replaceFile(path.join(staging, "next.json"), json(plan.next));
      if (there(P.lock)) replaceFile(path.join(staging, "out", "lock.json"), fs.readFileSync(P.lock));
      // for the launcher's check of the started tabletop: the campaigns it must offer, and those it must not
      replaceFile(path.join(staging, "expect"), plan.next.packs.map(p => p.id).join(",") + "\n");
      replaceFile(path.join(staging, "absent"), plan.moves.filter(m => !m.in).map(m => m.id).join(",") + "\n");
      replaceFile(P.journal, json({ format: JOURNAL_FORMAT, command: plan.command, running, rotate: plan.rotate, moves: plan.moves.map(m => ({ id: m.id, out: m.out, in: m.in })) }), { tmp: path.join(staging, "journal.tmp") }); // unfinished, it is a part of staging
    } catch (e) {
      try { remove(staging); } catch {}
      if (["EACCES", "EPERM", "EROFS"].includes(e.code)) throw new Error("The installer may not write in the folder of compose.yaml (" + e.code + "). Check who owns it and packs/. Nothing was changed.");
      if (["ENOSPC", "EDQUOT"].includes(e.code)) throw new Error("The disk is full. What was unpacked is removed again and nothing was changed.");
      throw new Error(e.message + (/\.$/.test(e.message) ? "" : ".") + " Nothing was changed.");
    }
  }

  function switchPacks() {
    if (pending() !== "open") throw new Error("There is no prepared change.");
    const j = readJournal(P.journal), lock = readLock(P.lock, "install.lock.json");
    try {
      // between the plan and now the host had time to edit
      for (const m of j.moves) {
        if (m.out) { const d = differences(pack(m.id), lock.packs.find(p => p.id === m.id).files); if (d.length) throw new Error("packs/" + m.id + " was changed just now (" + d.slice(0, 5).join("; ") + ")."); }
        else if (there(pack(m.id))) throw new Error("packs/" + m.id + " appeared just now.");
      }
      for (const m of j.moves) { if (m.out) move(pack(m.id), out(m.id)); if (m.in) move(origin(m), pack(m.id)); }
    } catch (e) { undo(); throw new Error(e.message + " The campaigns are as they were."); }
  }

  function undo() {
    const j = readJournal(P.journal);
    for (const m of [...j.moves].reverse()) {
      if (m.in && !there(origin(m)) && (m.out ? !there(out(m.id)) : !there(pack(m.id)))) throw new Error("A part of the interrupted change of " + m.id + " is gone from .dvtt, so it is not clear which copy is which. Nothing more was moved.");
      if (m.in && !there(origin(m)) && there(pack(m.id))) move(pack(m.id), origin(m));
      if (m.out && there(out(m.id))) {
        if (there(pack(m.id))) throw new Error("packs/" + m.id + " exists, and so does the earlier one the installer has to put back (.dvtt/staging/out/packs/" + m.id + "). Move packs/" + m.id + " somewhere else, then run this again.");
        move(out(m.id), pack(m.id));
      }
    }
    fs.renameSync(P.journal, P.undone); flushFolder(hidden);
    tidy(P.undone);
  }
  const tidy = journal => { remove(staging); fs.rmSync(journal, { force: true }); };

  function commit() {
    if (pending() !== "open") throw new Error("There is no change to finish.");
    const j = readJournal(P.journal);
    for (const m of j.moves) if (m.in ? there(origin(m)) || !there(pack(m.id)) : there(pack(m.id))) throw new Error("The campaigns were not all put in place.");
    fs.renameSync(P.journal, P.done); flushFolder(hidden);
    finish(j);
  }
  function finish(j) {
    const next = path.join(staging, "next.json"), before = path.join(staging, "out");
    if (there(next)) move(next, P.lock);
    if (j.rotate && there(before)) { remove(rollback); move(before, rollback); }
    tidy(P.done);
  }

  // Finishes or undoes what an earlier run left: { result: "", "finished" or "undone", running }.
  function recover() {
    const state = pending(); if (!state) return { result: "", running: false };
    const j = readJournal(state === "done" ? P.done : state === "undone" ? P.undone : P.journal);
    if (state === "done") finish(j); else if (state === "undone") tidy(P.undone); else undo();
    return { result: state === "done" ? "finished" : "undone", running: j.running === true };
  }

  return { paths: P, folders, pending, recover, prepare, switchPacks, commit,
    lock: () => readLock(P.lock, "install.lock.json"), keptLock: () => readLock(path.join(rollback, "lock.json"), "The kept previous selection"),
    // null when the folder is not there, else how it differs from these files
    changes: (id, files) => (there(pack(id)) ? differences(pack(id), files) : null), keptChanges: (id, files) => (there(kept(id)) ? differences(kept(id), files) : null),
    // the file hashes of a folder somebody else put there, when it is exactly this revision; else null
    same: (id, revision) => { if (!lstat(pack(id)).isDirectory()) return null; const files = listing(pack(id)); return !Object.entries(files).some(([n, h]) => h === "not a file" || /(^|\/)\./.test(n)) && fingerprint(pack(id)) === revision ? files : null; },
    freeBytes: () => { const s = fs.statfsSync(install); return s.bavail * s.bsize; }, bytesOf };
}
// what a folder takes on the disk
function bytesOf(dir) { let n = 0; for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) { const f = path.join(dir, e.name); n += e.isDirectory() ? bytesOf(f) : e.isFile() ? fs.statSync(f).size : 0; } return n; }

module.exports = { LOCK_FORMAT, open };
