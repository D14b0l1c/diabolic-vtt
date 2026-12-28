// Puts new content in a file's place so that a crash or a power cut leaves the old file or the new one, never a part of
// either: the content is written to a second file, flushed to the disk, renamed over the old file in one step, and then the
// folder is flushed so that the rename is kept too.
const fs = require("node:fs");
const path = require("node:path");

// Windows refuses the swap for as long as another program (a backup, a virus scanner) has the old file open.
const BUSY = ["EPERM", "EBUSY", "EACCES"];
// What a filesystem that has no flushing answers. A save must still work there.
const NO_FLUSH = ["EINVAL", "ENOSYS", "ENOTSUP", "EOPNOTSUPP"];

const wait = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// Flushes a folder's list of names where the platform can (Windows cannot). The new file is in place by now, so nothing
// here fails the save.
function flushFolder(dir) {
  if (process.platform === "win32") return;
  let fd;
  try { fd = fs.openSync(dir, "r"); fs.fsyncSync(fd); }
  catch (e) { if (![...NO_FLUSH, "EISDIR", "EPERM", "EACCES", "EBADF"].includes(e.code)) console.warn("The folder " + dir + " could not be flushed to the disk: " + e.message); }
  finally { if (fd !== undefined) try { fs.closeSync(fd); } catch {} }
}

// data takes the place of file. tmp: the second file; flag and mode: how it is opened; retries: how often a swap refused
// because the file is busy is tried again, at once and then every 10 ms. On failure the old file is as it was, the second file is removed and
// the error is thrown.
function replaceFile(file, data, { tmp = file + ".tmp", flag = "w", mode, retries = 0 } = {}) {
  const fd = fs.openSync(tmp, flag, mode); // outside the try: a second file that was never opened is not ours to remove
  try {
    try {
      fs.writeFileSync(fd, data);
      try { fs.fsyncSync(fd); } catch (e) { if (!NO_FLUSH.includes(e.code)) throw e; }
    } finally { fs.closeSync(fd); }
    for (let tries = 0; ; tries++) {
      try { fs.renameSync(tmp, file); break; }
      catch (e) { if (tries >= retries || !BUSY.includes(e.code)) throw e; if (tries > 2) wait(10); }
    }
  } catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
  flushFolder(path.dirname(file));
}

// Gives a finished file or folder its name in one step. Windows refuses that too for as long as another program looks at it, and
// a virus scanner looks at what was just written: tried again for about half a second.
function move(from, to) {
  for (let tries = 0; ; tries++) {
    try { return fs.renameSync(from, to); }
    catch (e) { if (tries >= 20 || !BUSY.includes(e.code)) throw e; wait(25); }
  }
}

module.exports = { replaceFile, flushFolder, move };
