"use strict";
// The campaigns that people make or bring in, in a database that games are played from (docs/engineering/sqlite-foundation.md, "Campaigns made
// here"): each is a collection of its own, in the same tables as the free rules and the two campaigns of the application, and a game points at
// what its own copy of its campaign has. A moment after something was changed they are looked at again, beside the game. The folders are what
// is played, edited and exported, so nothing here may keep anybody from playing: what fails is said in the log, and tried again at the next change.
const path = require("node:path");
const { Worker } = require("node:worker_threads");
const Content = require("./repositories/content.js");
const { KEEPER, AUTHOR, references } = require("./own-campaigns-pack.js");
const Packs = require("../engine/built-in-packs.js");

const QUIET_MS = 1500, LONGEST_MS = 10000; // after the last change, and after the first of many
const keyOf = j => [j.dir, j.id, j.base ?? ""].join("\n");

// list(): what there is now: [{ dir, id, title, base, library, games: [game id] }]. base: the folder of the campaign of the application that a game's copy was
// made from; library: it is a campaign in the list and not only a game's copy.
function create({ storage, list, log = m => console.log(m), warn = m => console.error(m) }) {
  const marks = new Map(), said = new Set(); // key -> { mark, digest }; what was told already
  let timer = null, since = 0, running = Promise.resolve(), stop = null, closed = false;

  const read = (jobs, have) => new Promise((done, failed) => {
    const w = new Worker(path.join(__dirname, "own-campaigns-work.js"), { workerData: { jobs, have } });
    stop = () => { w.terminate(); failed(new Error("The server stops.")); };
    w.once("message", done); w.once("error", failed); w.once("exit", () => failed(new Error("The thread that reads them ended.")));
  }).finally(() => { stop = null; });

  // Looks at every campaign once. Answers { made: [title], games, gone }.
  async function sort() {
    const began = performance.now(), all = list(), jobs = [...new Map(all.map(c => [keyOf(c), c])).values()], kept = await storage.call("campaign.kept"), made = [];
    const have = new Set(kept.releases.map(r => r.digest));
    const found = jobs.length ? await read(jobs.map(({ dir, id, title, base }) => { const was = marks.get(keyOf({ dir, id, base })); return { dir, id, title, base, ...(was && (!was.digest || have.has(was.digest)) && { mark: was.mark }) }; }), [...have]) : [];
    const repo = Content.create(storage), of = new Map(), byDigest = new Map(kept.releases.map(r => [r.digest, r.releaseId])); // (a digest names its collection too)
    let creatorId = null;
    for (const [i, f] of found.entries()) {
      if (closed) return null;
      const job = jobs[i], key = keyOf(job), was = marks.get(key), digest = f.same ? was.digest : f.digest;
      if (f.pack && !byDigest.has(digest)) {
        creatorId ??= ((await repo.listCreators({ principal: KEEPER }))[0] ?? await repo.addCreator({ principal: KEEPER, name: AUTHOR })).creatorId;
        const done = await repo.publish(f.pack, { principal: KEEPER, creatorId, validators: Packs.validators, references: references(f.pack) });
        if (done.release) { byDigest.set(digest, done.release); made.push(`${job.title}, ${f.entries} entries`); } else f.left.push(done.findings[0]?.message ?? "it was refused");
      }
      if (!f.same && f.left.length) { const words = `${job.title}: ` + f.left.slice(0, 3).join("; ") + (f.left.length > 3 ? ` and ${f.left.length - 3} more` : ""); if (!said.has(words)) { said.add(words); warn("Of a campaign made here this was not put in the database's lists, and it is played all the same. " + words); } }
      marks.set(key, { mark: f.same ? was.mark : f.mark, digest }); of.set(key, byDigest.get(digest) ?? null);
    }
    for (const k of marks.keys()) if (!of.has(k)) marks.delete(k);
    const release = c => of.get(keyOf(c)) ?? undefined;
    const games = all.flatMap(c => c.games.map(gameId => ({ gameId, ...(release(c) && { releaseId: release(c) }) }))), keep = [...new Set(all.filter(c => c.library).map(release).filter(Boolean))];
    const known = new Set(games.map(g => g.gameId)); for (const { gameId } of kept.games) if (!known.has(gameId)) games.push({ gameId });
    // nothing is written when everything is as it should be
    const points = new Map(kept.games.map(g => [g.gameId, g.releaseId])), needed = new Set([...keep, ...games.map(g => g.releaseId)]);
    const still = games.every(g => points.get(g.gameId) === g.releaseId) && !made.length && kept.releases.every(r => needed.has(r.releaseId));
    const done = still ? { games: 0, gone: 0 } : await storage.call("campaign.keep", { games, keep });
    return { made, ...done, ms: Math.round(performance.now() - began) };
  }
  let first = true;
  const run = () => running = running.then(async () => {
    since = 0; if (closed) return;
    const done = await sort(); if (!done) return;
    if (first && done.made.length) log("DATABASE  The campaigns made here were sorted into its lists: " + done.made.join("; ") + ". It took " + (done.ms / 1000).toFixed(1) + " s, beside the game.");
    first = false;
  }).catch(e => { if (!closed) warn("The campaigns made here could not be sorted into the database's lists, and are played all the same: " + e.message); });

  return {
    run,
    // Something was changed that may be part of a campaign, or of which campaign a game is.
    changed() {
      if (closed) return;
      const now = Date.now(); since ||= now; clearTimeout(timer);
      timer = setTimeout(run, Math.max(0, Math.min(QUIET_MS, since + LONGEST_MS - now))); timer.unref?.();
    },
    async close() { closed = true; clearTimeout(timer); stop?.(); await running; }
  };
}

module.exports = { create };
