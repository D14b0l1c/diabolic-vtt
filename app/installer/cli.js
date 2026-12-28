#!/usr/bin/env node
"use strict";
// The installer's command line inside the application image (docs/installer.md). A host runs distribution/dvtt or dvtt.ps1,
// which starts this in a container that sees only the folder of compose.yaml and the release files, and does itself what needs
// Docker: stopping, starting and checking the tabletop. It can also be run directly with node.
//
//   cli.js <step> [--install <folder>] [--release <folder>] [--image <name>] [--image-id <id>] [--container-image <name>] [--running] <command ...>
//
//   preview   prints the plan and changes nothing: exits 0 when there is nothing to do, 10 when there is
//   prepare   makes the same plan again and gets everything ready beside packs/: exits as preview does
//   switch    puts the prepared campaigns in place; what fails is undone at once
//   commit    keeps them: from here on there is a way back with rollback
//   recover   finishes or undoes what an interrupted run left: exits 10 when the tabletop was running then, else 0
//   probe --expect <id>,<id> --absent <id>   inside the started tabletop: is it healthy, and does it offer these campaigns?
//                                            Exits 3 when it does not, so that the launcher can tell it from Docker's own errors
//
// Exits 1 when something stops the command (nothing is changed then, or it says what is), 2 on bad usage.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Store = require("./store.js");
const { makePlan } = require("./plan.js");
const { ID, folderSource, parseCatalog } = require("./source.js");
const APP = require("../package.json").version;

const STEPS = ["preview", "prepare", "switch", "commit", "recover", "probe"];
const USAGE = `Which campaigns this tabletop offers. Saved games are never touched.

  setup --full                 offer every campaign of the release
  setup --packs <id>,<id>      offer exactly these
  setup --packs none           offer none
  packs add <id> ...           offer these too
  packs disable <id> ...       stop offering these
  packs verify                 are the campaign files as they were installed?
  status                       what is installed
  update                       change the campaigns to those of another release
  rollback                     go back to the selection before the last change

  --from <folder>   the folder with the release files (else the folder release beside compose.yaml)
  --plan            only show what would be done
  --yes             do not ask
  --no-start        with setup: do not start the tabletop
  --backup-made     you made a backup of your games, and the application may change`;

const usage = why => Object.assign(new Error(why + "\n\n" + USAGE), { usage: true });

// The host's own words: { command, ids, backupMade }.
function parseCommand(argv) {
  const words = [], flags = [], o = { command: "", ids: null, backupMade: false };
  let packs = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]; if (!a.startsWith("-")) { words.push(a); continue; }
    if (!["--packs", "--full", "--backup-made"].includes(a)) throw usage("Unknown option: " + a);
    flags.push(a);
    if (a === "--packs") { packs = argv[++i]; if (!packs || packs.startsWith("-")) throw usage("--packs needs campaign ids, or none."); }
  }
  o.backupMade = flags.includes("--backup-made");
  const list = v => [...new Set(v.flatMap(x => x.split(",")).map(x => x.trim()).filter(Boolean))];
  const ids = v => { const l = list(v), bad = l.find(x => !ID.test(x)); if (bad) throw usage("Not a campaign id: " + bad); return l; };
  const [first = "help", second = "", ...rest] = words;
  if (first === "packs" && ["add", "disable", "verify"].includes(second)) { o.command = second; if (second !== "verify") { o.ids = ids(rest); if (!o.ids.length) throw usage("packs " + second + " needs the id of a campaign."); } else if (rest.length) throw usage("packs verify takes no id."); }
  else if (["setup", "status", "update", "rollback", "help"].includes(first) && !second) o.command = first;
  else throw usage("Unknown command: " + words.join(" "));
  if (o.command !== "setup" && (packs !== null || flags.includes("--full"))) throw usage("--packs and --full belong to setup.");
  if (o.command === "setup") {
    if (packs !== null && flags.includes("--full")) throw usage("Give --full or --packs, not both.");
    // no choice given is not the same as none: null leaves the campaigns alone, [] is an empty selection
    if (flags.includes("--full")) o.ids = "all"; else if (packs !== null) { const l = list([packs]); if (!l.length || (l.includes("none") && l.length > 1)) throw usage("--packs needs campaign ids, or none."); o.ids = l[0] === "none" ? [] : ids(l); }
  }
  return o;
}

const mb = n => (n < 1e5 ? (n / 1e3).toFixed(1) + " kB" : (n / 1e6).toFixed(1) + " MB");
function planText(plan) {
  const out = [];
  for (const i of plan.items) out.push("  " + i.action.padEnd(14) + i.title + " (" + i.id + ")" + (i.from === "zip" ? ", " + mb(i.bytes) : i.from === "kept" ? ", from the copy kept here" : ""));
  if (plan.items.length) out.unshift(plan.next ? "Campaigns of release " + plan.next.release + ":" : "Campaigns:");
  for (const n of plan.notes) out.push("  Note: " + n);
  if (plan.blocks.length) out.push("", "This cannot be done yet, and nothing was changed:", ...plan.blocks.map(b => "  - " + b));
  else if (!plan.change) out.push("Nothing to change.");
  else {
    if (plan.unpackBytes) out.push("  Disk: " + mb(plan.unpackBytes) + " to unpack, " + mb(plan.freeBytes) + " free.");
    out.push("  The tabletop stops for a moment if it is running. Saved games are not touched: each has its own copy of its campaign.");
  }
  return out.join("\n");
}

function statusText(store, verify) {
  const lock = store.lock(), folders = store.folders(), out = []; let bad = false;
  if (store.pending()) { bad = true; out.push("A change was interrupted. Run the same command again to make it, or rollback to only undo it."); }
  if (!lock) { out.push("Nothing was set up here with the installer yet."); if (folders && folders.length) out.push("In packs, put there by hand: " + folders.join(", ")); return { text: out.join("\n"), bad: bad || verify }; }
  out.push("Release " + lock.release + ", change number " + lock.generation + ", image " + lock.image);
  if (!folders) { bad = true; out.push("The packs folder is missing: the tabletop cannot start."); }
  for (const p of lock.packs) {
    const d = folders ? store.changes(p.id, p.files) : null; if (!d || d.length) bad = true;
    out.push("  " + p.title + " (" + p.id + "), " + mb(p.bytes) + (p.release !== lock.release ? ", of release " + p.release : "") + ": " + (!d ? "its folder is missing" : d.length ? "changed here" : "as installed"));
    if (verify && d) for (const x of d) out.push("      " + x);
  }
  if (!lock.packs.length) out.push("  No campaign is offered by the installer.");
  const own = (folders || []).filter(f => !lock.packs.some(p => p.id === f)); if (own.length) out.push("  Not from the installer: " + own.join(", "));
  const kept = store.keptLock();
  out.push(kept && !lock.rolledBack ? "rollback goes back to: " + (kept.packs.map(p => p.id).join(", ") || "no campaign") + " (release " + kept.release + ")" : "There is no earlier selection to go back to.");
  const held = store.bytesOf(store.paths.rollback); if (held) out.push("Kept to go back: " + mb(held));
  return { text: out.join("\n"), bad };
}

// Inside the tabletop's own container. The list is read the way the server reads it (engine/game-library.js), because the
// server's own answer can ask for the DM's passphrase, which the installer never handles.
async function probe({ expect, absent, seconds = 60 }) {
  const url = "http://127.0.0.1:" + (process.env.PORT || 3000) + "/api/health", end = Date.now() + seconds * 1000;
  for (let why = ""; ;) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(5000) }); if (r.ok) break; why = "it answers " + r.status; } catch (e) { why = "it does not answer"; }
    if (Date.now() > end) throw new Error("The tabletop is not healthy: " + why + ".");
    await new Promise(r => setTimeout(r, 500));
  }
  const nowhere = path.join(os.tmpdir(), "dvtt-probe-none"), { create } = require("../engine/game-library.js");
  const got = create({ dataDir: nowhere, contentDir: nowhere, packsDir: process.env.CONTENT_PACKS_DIR || "" }).campaigns().map(c => c.id);
  const missing = expect.filter(id => !got.includes(id)), extra = absent.filter(id => got.includes(id));
  if (missing.length || extra.length) throw new Error("The tabletop " + [missing.length ? "does not offer " + missing.join(", ") : "", extra.length ? "still offers " + extra.join(", ") : ""].filter(Boolean).join(" and ") + ".");
  return "The tabletop is healthy and offers " + (got.join(", ") || "no campaign") + ".";
}

// Everything but probe. Answers { code, text }.
function run(argv) {
  const o = { install: ".", release: "", image: "", "image-id": "", "container-image": "" }, rest = [], step = argv[0]; let running = false;
  if (!STEPS.includes(step)) throw usage("Unknown step: " + step);
  for (let i = 1; i < argv.length; i++) {
    const key = argv[i].slice(2);
    if (argv[i] === "--running") running = true; else if (argv[i].startsWith("--") && Object.hasOwn(o, key)) o[key] = argv[++i] || ""; else rest.push(argv[i]);
  }
  const store = Store.open(path.resolve(o.install));
  if (step === "switch") { store.switchPacks(); return { code: 0, text: "" }; }
  if (step === "commit") { store.commit(); return { code: 0, text: "" }; }
  if (step === "recover") { const r = store.recover(); return { code: r.running ? 10 : 0, text: r.result ? "The interrupted change was " + r.result + "." : "" }; }
  const c = parseCommand(rest);
  if (c.command === "help") return { code: 0, text: USAGE };
  if (c.command === "status" || c.command === "verify") { const s = statusText(store, c.command === "verify"); return { code: c.command === "verify" && s.bad ? 1 : 0, text: s.text }; }
  if (store.pending()) return { code: step === "preview" ? 10 : 1, text: "A change was interrupted. It is " + (store.pending() === "done" ? "finished" : "undone") + " first" + (c.command === "rollback" && store.pending() !== "done" ? ", and that is all rollback does then." : ", then this is planned.") };
  const source = o.release ? folderSource(path.resolve(o.release)) : null, beside = path.join(path.resolve(o.install), "catalog.json");
  const catalog = ["disable", "rollback"].includes(c.command) ? null : source ? source.catalog() : fs.existsSync(beside) ? parseCatalog(fs.readFileSync(beside)) : null;
  const plan = makePlan({ ...c, store, catalog, source, app: APP, image: o.image, imageId: o["image-id"], container: o["container-image"] });
  const text = planText(plan);
  if (plan.blocks.length) return { code: 1, text };
  if (!plan.change) return { code: 0, text };
  if (step === "prepare") { store.prepare(plan, source, { running }); return { code: 10, text: "" }; } // the plan was shown by preview
  return { code: 10, text };
}

module.exports = { USAGE, parseCommand, planText, run, probe };

if (require.main === module) {
  process.umask(0o022); // the tabletop reads the campaigns as another user
  const fail = e => { console.error(e.message); process.exitCode = e.usage ? 2 : process.argv[2] === "probe" ? 3 : 1; };
  try {
    if (process.argv[2] === "probe") {
      const list = name => { const i = process.argv.indexOf(name); return i < 0 ? [] : String(process.argv[i + 1] || "").split(",").filter(Boolean); };
      probe({ expect: list("--expect"), absent: list("--absent") }).then(m => console.log(m), fail);
    } else { const r = run(process.argv.slice(2)); if (r.text) console.log(r.text); process.exitCode = r.code; }
  } catch (e) { fail(e); }
}
