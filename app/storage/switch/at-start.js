"use strict";
// The start of a server whose games have to be moved first (../legacy/chosen.js says when): from the files into the database, or back.
// The work is done in a thread of its own; meanwhile this one answers that the server is well and at work. Then the server's module is
// loaded again and plays: from the database, or from the files as before when anything went wrong before the database was in use.
//
// What decides is always what the disk says after the thread has ended, never what the thread said.
const { Worker } = require("node:worker_threads");
const path = require("node:path");
const Chosen = require("../legacy/chosen.js");
const Elsewhere = require("../legacy/games-in-database.js");
const Notices = require("./notices.js");
const Waiting = require("./waiting.js");

const GUIDE = "docs/engineering/switching-to-the-database.md";
const STEPS = { runtime: "Looking whether this computer can do it", look: "Looking at the saved games", room: "Looking whether there is enough room", backup: "Making a backup of everything", copy: "Copying the games into the database and comparing them", activate: "Changing over",
  write: "Writing the games as files", put: "Putting the files in their places" };
const say = line => console.log("DATABASE  " + line);
const version = () => require("../../package.json").version + (process.env.APP_BUILD ? "+" + process.env.APP_BUILD : "");

// Runs the thread to its end. Answers { done } or { failed: { code, detail, step, need } }.
function work(what, dataDir, onStep) {
  let end = null, step = "", stop = () => {};
  const over = new Promise(resolve => {
    const thread = new Worker(path.join(__dirname, "work.js"), { workerData: { what, dataDir } });
    stop = () => thread.terminate();
    thread.on("message", m => { if (m.say) say("    " + m.say); else if (m.step) onStep(step = m.step); else end = m; });
    thread.on("error", e => { end = { failed: { code: e.code === "ERR_WORKER_OUT_OF_MEMORY" ? "SWITCH_INTERRUPTED" : "INTERNAL", detail: String(e.message || e).slice(0, 300), step, need: 0 } }; });
    thread.on("exit", () => resolve(end || { failed: { code: "WORKER_CRASHED", detail: "", step, need: 0 } }));
  });
  return { over, stop: () => stop() };
}
// The last words of a server that may not start: another one is at work on the same folder, or has the port
function refuse(e) {
  console.error("\n*** THE SERVER DID NOT START ***\n" + (e.code === "EADDRINUSE" ? "The port " + process.env.PORT + " is in use, perhaps by another server on the same games." : e.code + ": " + e.message) + "\nNothing was changed. Stop the other server or command first, and never delete the lock.\n");
  process.exit(1);
}

// how: what chosen.js said; again(): loads the server's module anew
async function begin(how, dataDir, port, again) {
  const LastTry = require("./last-try.js"), { CODES } = require("../contract.js");
  const files = failure => { Chosen.settle({ start: "files", notice: failure && Notices.failed(failure) }); };
  const database = back => { Chosen.settle({ start: "database", by: how.by || "setting", notice: back && Notices.notBack(back) }); };
  const failed = (f, before) => {
    const lost = before ? "The last try failed, and nothing has changed since, so it is not tried again now." : "It did not work, and nothing was lost.";
    console.error("\n*** THE GAMES STAY IN FILES ***\n" + lost + " The server plays from the files, as before.\n  step: " + (STEPS[f.step] || f.step || "-") + "\n  why:  " + f.code + ": " + (CODES[f.code] || "") + (f.detail ? " " + f.detail : "") +
      "\nIt is tried again at a start when the files or the version of the program are others" + (f.code === "STORAGE_FULL" ? ", or when there is more room" : "") + ". " + GUIDE + " says more.\n");
  };
  let state = null, step = "runtime", waiting = null, running = null;
  if (how.start === "switch") {
    try { state = LastTry.worth(dataDir, version()); } catch (e) { state = { again: true, next: { version: version(), state: "trying", tries: 1, files: "", free: null } }; if (e.code !== "STORAGE_IO") console.error("The last try could not be looked at: " + e.message); }
    if (!state.again) { LastTry.write(dataDir, state.was); failed(state.was, true); files(state.was); return again(); }
  }
  try {
    waiting = await Waiting.open(port, { title: process.env.GAME_TITLE || "Diabolic VTT", words: how.start === "back" ? "The server is writing its games back as files. That can take some minutes." : "The server is moving its games into its new database. That happens once and can take some minutes. A backup is made first.", now: () => ({ step, text: STEPS[step] || "" }) });
  } catch (e) { return refuse(e); }
  // Told to stop (docker stop, Ctrl+C). It can be stopped at any moment; the next start begins again, or ends what was decided.
  const stopped = () => { if (state) LastTry.write(dataDir, { ...state.next, state: "stopped", step }); say("Stopped. The next start goes on."); process.exit(0); };
  for (const s of ["SIGTERM", "SIGINT"]) process.on(s, stopped);
  const began = Date.now();
  if (state) LastTry.write(dataDir, state.next);
  say(how.start === "back" ? "The games go back from the database to files (GAME_STORAGE=files)." : "The games of this server move from files into its database (GAME_STORAGE). Nobody has to do anything. It can take some minutes; do not switch the server off.");
  say("Until it is done a browser is told to wait (port " + waiting.port + ").");
  running = work(how.start, dataDir, s => { step = s; if (state && s !== "runtime") LastTry.write(dataDir, { ...state.next, step }); if (STEPS[s]) say(STEPS[s] + "."); });
  const { done, failed: failure } = await running.over;
  if (failure?.code === "INSTALLATION_LOCKED") { if (state) LastTry.write(dataDir, { ...state.next, state: "stopped" }); return refuse({ code: failure.code, message: CODES.INSTALLATION_LOCKED + " " + failure.detail }); }
  const there = Elsewhere.noted(dataDir), took = ((Date.now() - began) / 1000).toFixed(1) + " s";
  const go = next => () => waiting.close(() => { for (const s of ["SIGTERM", "SIGINT"]) process.removeListener(s, stopped); next(); });
  if (there) {
    if (how.start === "switch") {
      LastTry.forget(dataDir);
      say("DONE in " + took + ". The games are in the database, and the server plays from it from now on." + (done?.set ? " The files of before are kept in " + path.join(dataDir, ...Elsewhere.OLD.split("/")) + ". To go back: GAME_STORAGE=files (" + GUIDE + ")." : ""));
      database();
    } else { // the way back did not get to its end: the database still has the games
      console.error("\n*** THE GAMES STAY IN THE DATABASE ***\nThey could not be written back as files. Nothing was lost, and the server plays from the database.\n  why:  " + failure?.code + ": " + (CODES[failure?.code] || "") + " " + (failure?.detail || "") + "\nIt is tried again at the next start.\n");
      if (failure && require("node:fs").existsSync(Elsewhere.at(dataDir, Elsewhere.BACK))) return refuse({ code: failure.code, message: "The way back to files had begun and could not be ended. " + failure.detail + " Solve that, for example make room on the disk, and start again." });
      database(failure);
    }
    // the page that waits is answered until the database is open; a database that cannot be opened ends the server, and says why
    return require("../play.js").begin("1", dataDir, go(again), { by: "setting" });
  }
  if (how.start === "back") { say("DONE in " + took + ". The games are in files again. The database they were played from is kept, not in use."); files(); }
  else { const f = failure || { code: "INTERNAL", detail: "", step, need: 0 }; LastTry.write(dataDir, { ...state.next, state: "failed", code: f.code, step: f.step, detail: f.detail, need: f.need }); failed(f, false); files(f); }
  go(again)();
}

module.exports = { begin };
