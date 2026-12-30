"use strict";
// The store of the builders' library (engine/builder-library.js) in the server's database (repositories/library.js). The database is opened
// when something is first asked of it, which a server with BUILDERS=1 does at its start (what waits for its game). A server whose database
// cannot be used runs its games as before: only the builders are told that nothing can be kept. What goes wrong is said here in words for
// whoever asked; the details are for the log.
const { BuilderError } = require("../engine/builder-library.js");

const SAY = {
  STORAGE_FULL: [507, "SPACE_REQUIRED", "The server's disk is full. Nothing was saved."],
  COMMIT_UNCERTAIN: [503, "OUTCOME_UNKNOWN", "It is not known whether that was saved. Look at the list before you do it again."],
  REQUEST_REUSED: [409, "OPERATION_REUSED", "This operationId was used for something else."]
};
for (const code of ["DATABASE_BUSY", "QUEUE_FULL", "WORKER_CRASHED", "NOT_OPEN"]) SAY[code] = [503, "STORAGE_BUSY", "The library is busy. Nothing was saved. Try again in a moment."];

// open(): the database { call, health, reopen?, close }.
function create({ open, warn = () => {} }) {
  let opening = null, storage = null;
  const said = new Set(), note = text => { if (said.has(text)) return; said.add(text); warn(text); };
  async function repository() {
    opening ??= open().then(s => { storage = s; return require("./repositories/library.js").create(s); });
    try { return await opening; }
    catch (e) {
      opening = null; note("The builders cannot keep anything, because the database cannot be opened: " + e.message);
      throw new BuilderError(503, "STORAGE_UNAVAILABLE", "This server cannot keep what you make, because its database cannot be opened. The server's log says why. Games are not affected.");
    }
  }
  const asked = name => async (args = {}) => {
    const repo = await repository();
    try {
      if (storage.reopen && ["crashed", "blocked"].includes(storage.health().state)) await storage.reopen();
      return await repo[name](args);
    } catch (e) {
      if (e.code === "REVISION_CONFLICT") throw e; // the library has its own words for it
      warn("The builders' library: " + e.message);
      const [status, code, message] = SAY[e.code] || [503, "STORAGE_UNAVAILABLE", "The library could not do that. Nothing was changed. The server's log says why."];
      throw Object.assign(new BuilderError(status, code, message), { cause: e });
    }
  };
  return { ...Object.fromEntries(["list", "get", "put", "remove", "added", "add", "waiting", "arrived"].map(n => [n, asked(n)])),
    close: async () => { if (opening) { await opening.catch(() => {}); if (storage) await storage.close(); } } };
}

module.exports = { create };
