"use strict";
// Every change of the running game, one after another (docs/engineering/sqlite-foundation.md, "Playing from the database"). A turn is one
// request, one timer or one screen that came or went. Its work is done at once in the server's memory, and what it wants to tell
// anybody is held back; then everything it changed goes to the database as one commit. Only when that is made are the messages sent and
// the next turn begun. When it is not made, the last committed game is put back and only the sender is told.
//
// So nobody is ever answered, shown or saved half a change, and no other turn sees a change before it is committed. A turn is never
// done twice: when nobody can say whether a commit was made, everything waits until the database has been asked for its receipt.
//
// This knows nothing of SQL, of files or of the rules of the game. hooks:
//   mark()                  what undo() needs of the moment before a turn
//   gather({ all, receipt }) the plan of what the turn changed, or null. all: a plan also when nothing did
//   commit(plan)            a promise of the result. A failure has an outcome, as the errors of contract.js have
//   settle(plan, result)    the plan is committed; undo(mark, { tell }) what was not is forgotten and the last committed game is back in
//                           memory, and with tell the screens are sent it again
//   find(plan)              after an uncertain commit: opens the database again and answers the result, or null when it was not made
//   reload()                reads the committed game again, when the one in memory is not the one in the database
//   look(command)           { receipt, forgotten }: what is kept of an earlier command, { digest, result } or null; and up to which
//                           revision receipts were thrown away. now() gives { epoch, rev }
const { performance } = require("node:perf_hooks");
const crypto = require("node:crypto");
const { StorageError } = require("./contract.js");

const WAITING = 256, AGAIN_MS = 2000, LATE_MS = 2000;
const refusal = (code, message) => Object.assign(new Error(message), { name: "TurnRefused", code });
// What the sender of a turn is told. The database's own words are for the log.
const WORDS = {
  SAVE_FAILED: "That could not be saved, so it did not happen: the game is as it was before. Try again in a moment.",
  SAVE_UNCERTAIN: "The server could not make sure whether that was saved. The game is paused until it knows. Look at the game before you do it again.",
  GAME_PAUSED: "The game is paused, because the server is finding out what was saved last. Nothing was done. Try again in a moment.",
  TOO_BUSY: "The server has too much to do at the moment. Nothing was done. Try again.",
  STOPPING: "The server is stopping. Nothing was done.",
  REQUEST_REUSED: "This command's id was used for something else before. Nothing was done.",
  GAME_CHANGED: "The game was changed for another one, or for an older copy, since this was sent. Nothing was done.",
  COMMAND_EXPIRED: "This was sent too long ago to know whether it was done then, so it was not done now. Look at the game before you do it again.",
  STALE_REVISION: "The game has moved on since this was sent. Nothing was done."
};
const refused = code => refusal(code, WORDS[code]);

function create({ outbox, hooks, log = m => console.error(m), againMs = AGAIN_MS, lateMs = LATE_MS, waiting = WAITING }) {
  const queue = [];
  let now = null, unknown = false, closing = null, failing = null, lastError = null, lastCommitAt = null, lastCommitMs = null, commits = 0;
  let asked = false; // the running turn said that it changed something

  // turn: { work(), res, still, command, check(), prepare(), refuse(error), repeat(result) }
  //   work     does it, at once. What it throws undoes it. An answer of 400 or more is a refusal and undoes it too
  //   still    it cannot change anything (a picture): nothing is looked for afterwards
  //   prepare  a promise to wait for before; check  gives a refusal at the head of the queue, or null
  //   must     it cannot be done another time (a screen that has gone): only a stop refuses it, and a pause or a long line does not
  //   command  () => { principal, id, digest, epoch, seen, passing, revision }: a change that is made once however often it is sent.
  //            seen: the revision its sender had last been told when it was named; passing: its receipt is kept for a time only
  // Answers a promise of { ok, error }. It never fails.
  function run(turn) {
    return new Promise(done => {
      const t = { ...turn, done, since: performance.now() };
      const no = closing ? "STOPPING" : t.must ? "" : unknown ? "GAME_PAUSED" : queue.length >= waiting ? "TOO_BUSY" : "";
      if (no) return end(t, refused(no));
      queue.push(t);
      pump();
    });
  }
  // A timer comes again by itself, so it does not stand in line; and it does not try a disk that has just refused. But at a table that is
  // never idle it would not come at all, and a fight would stand still: once it has been passed over for so long it takes its place.
  const timers = new Map(); // work: when it last had its turn, or Infinity while it stands in line
  function runNow(work) {
    if (failing || closing) return null;
    if (!timers.has(work)) timers.set(work, performance.now());
    if ((now || queue.length) && performance.now() - timers.get(work) < lateMs) return null;
    timers.set(work, Infinity);
    return run({ work, quiet: true }).finally(() => timers.set(work, performance.now()));
  }

  let pumping = false;
  function pump() {
    if (pumping) return; // a turn that needed no commit is over at once: no turn begins inside another
    pumping = true;
    try { while (!now && queue.length) begin(queue.shift()); } finally { pumping = false; }
  }
  function begin(t) {
    now = t;
    if (!t.prepare && !t.command) return step(t);
    (async () => {
      await t.prepare?.();
      const no = t.check?.(); if (no) throw no; // who sent it may do it still, also when it is only told again
      const c = t.command?.(); if (!c) return;
      const { receipt: had, forgotten } = await hooks.look(c), at = hooks.now();
      if (had && had.digest !== c.digest) throw refused("REQUEST_REUSED");
      if (had) return void (t.done_ = had);
      if (c.epoch !== at.epoch || c.seen > at.rev) throw refused("GAME_CHANGED");
      if (c.passing && c.seen < forgotten) throw refused("COMMAND_EXPIRED"); // it may have been done, and nobody can say it any more
      if (c.revision !== undefined && c.revision !== at.rev) throw refused("STALE_REVISION");
      t.as = c;
    })().then(() => (t.done_ ? (t.repeat(t.done_.result), next(t, null)) : step(t)), e => next(t, e.name === "TurnRefused" ? e : failed(e)));
  }
  function step(t) {
    const no = t.check?.(); if (no) return next(t, no);
    let mark, plan = null, error = null;
    asked = false;
    try { mark = hooks.mark(); } catch (e) { return next(t, failed(e)); }
    t.mark = mark;
    outbox.hold(t, t.res);
    try { t.work(); } catch (e) { error = e; log("A turn failed: " + (e.stack || e)); }
    const refusal = outbox.answer(t).status >= 400;
    try { if (!t.still && (asked || t.as || outbox.any(t) || error)) plan = hooks.gather({ all: !!t.as && !refusal && !error, receipt: receiptFor(t) }); }
    catch (e) { error ??= e; plan = {}; log("The game could not be written down: " + (e.stack || e)); }
    if (error || refusal) { // nothing of a refused turn is kept, and nobody else hears of it
      if (plan) undo(t, false);
      if (error) outbox.drop(t); else if (plan) outbox.releaseAnswer(t); else outbox.release(t);
      return next(t, error && failed(error));
    }
    if (!plan) { release(t); return next(t, null); }
    commit(t, plan, 0);
  }
  const receiptFor = t => (t.as ? { principal: t.as.principal, command: t.as.id, digest: t.as.digest, result: JSON.stringify(outbox.answer(t)), ...(t.as.passing && { passing: true }) } : { command: "commit-" + crypto.randomUUID() });

  function commit(t, plan, tries) {
    const began = performance.now();
    hooks.commit(plan).then(result => { lastCommitMs = performance.now() - began; made(t, plan, result); }, e => {
      if (e.code === "DATABASE_BUSY" && e.outcome === "not-applied" && tries < 1) return commit(t, plan, tries + 1); // the very same plan: it says itself what it was made on
      if (e.outcome === "uncertain") return ask(t, plan, e);
      lost(t, e);
    }).catch(e => { log("The end of a turn failed: " + (e.stack || e)); if (now === t) { outbox.drop(t); next(t, failed(e)); } });
  }
  function made(t, plan, result) {
    commits++; failing = null; unknown = false; lastCommitAt = new Date().toISOString();
    hooks.settle(plan, result);
    t.told ? outbox.drop(t) : release(t);
    next(t, null);
  }
  async function lost(t, e) {
    failing = e.code || "INTERNAL"; unknown = false;
    log("THE CHANGE WAS NOT SAVED (" + e.message + "). The game is as it was last saved.");
    outbox.drop(t);
    if (e.code === "REVISION_CONFLICT") try { await hooks.reload(); } catch (x) { log("The saved game could not be read again: " + x.message); }
    undo(t, true);
    next(t, failed(e));
  }
  // Nobody knows whether the commit was made. Nothing else happens until the database has said it.
  async function ask(t, plan, e) {
    for (let first = true; ; first = false) {
      let result;
      try { result = await hooks.find(plan); }
      catch (x) {
        lastError = { code: x.code || "INTERNAL", at: new Date().toISOString() };
        if (first) { // whoever waits is told now, and not when the disk is well again
          log("IT IS NOT KNOWN WHETHER THE LAST CHANGE WAS SAVED (" + e.message + "; " + x.message + "). The game is paused.");
          unknown = true; failing = "COMMIT_UNCERTAIN";
          t.told = true; outbox.letGo(t); end(t, refused("SAVE_UNCERTAIN"));
          for (const w of queue.splice(0)) w.must ? queue.push(w) : end(w, refused("GAME_PAUSED"));
        }
        if (closing) return next(t, null);
        await new Promise(r => setTimeout(r, againMs));
        continue;
      }
      if (result) { made(t, plan, result); if (t.told) undo(t, true); return; }
      return lost(t, e);
    }
  }
  // leaving: the last word before the answer goes out
  function release(t) { try { t.leaving?.(); } catch (e) { log("An answer could not be marked: " + e.message); } outbox.release(t); }
  function undo(t, tell) {
    try { hooks.undo(t.mark, { tell: tell && !t.quiet }); }
    catch (e) { failing = "INTERNAL"; log("THE LAST SAVED GAME COULD NOT BE PUT BACK IN MEMORY: " + (e.stack || e)); }
  }
  // What went wrong in the storage, or in the program, as the sender is told it
  function failed(e) {
    lastError = { code: e.code || "INTERNAL", at: new Date().toISOString() };
    return Object.assign(refused("SAVE_FAILED"), { cause: e });
  }
  function end(t, error) {
    if (t.over) return;
    t.over = true;
    if (error) try { t.refuse?.(error); } catch (e) { log("A refusal could not be sent: " + e.message); }
    t.done({ ok: !error, error: error || null });
  }
  function next(t, error) { end(t, error); now = null; pump(); if (!now && !queue.length) idle.splice(0).forEach(fn => fn()); }
  const idle = [];

  return {
    run, runNow,
    // the running turn changed something that has to be kept
    changed() { asked = true; },
    // No new turn is taken; those that wait are refused, and the one that runs is finished.
    close() {
      return closing ??= (async () => {
        await null;
        for (const w of queue.splice(0)) end(w, refused("STOPPING"));
        if (now) await new Promise(r => idle.push(r));
      })();
    },
    health: () => ({ state: closing ? "stopping" : unknown ? "paused" : failing ? "failing" : "open", waiting: queue.length + (now ? 1 : 0), oldestAgeMs: now ? Math.round(performance.now() - now.since) : 0,
      commits, lastCommitAt, lastCommitMs: lastCommitMs === null ? null : Math.round(lastCommitMs * 10) / 10, lastError })
  };
}

module.exports = { create, refusal, refused, WORDS };
