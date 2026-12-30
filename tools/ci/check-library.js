#!/usr/bin/env node
// Which campaigns does a running server offer? Compares GET /api/library/campaigns with the ones named, in any order.
//
//   node tools/ci/check-library.js --url http://127.0.0.1:38082 [--expect mounted/starter-campaign]... [--start mounted/starter-campaign]
//
// No --expect: the library must be empty. --start also starts a new game of that campaign, which copies it into the server's
// data volume: only for a throwaway server. Exits 0 when all is as named, 1 when not, 2 on bad usage. Node built-ins only.
"use strict";

function parseArgs(argv) {
  const o = { url: "", expect: [], start: "" };
  for (let i = 0; i < argv.length; i += 2) {
    const [a, v] = [argv[i], argv[i + 1]];
    if (!v || v.startsWith("--")) throw new Error(a + " needs a value");
    if (a === "--url") o.url = v.replace(/\/+$/, ""); else if (a === "--expect") o.expect.push(v); else if (a === "--start") o.start = v;
    else throw new Error("unknown argument: " + a);
  }
  if (!o.url) throw new Error("--url is needed");
  return o;
}

async function checkLibrary({ url, expect, start }) {
  const call = async (path, body) => {
    const r = await fetch(url + path, { signal: AbortSignal.timeout(60000), ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
    if (!r.ok) throw new Error(path + " answered " + r.status + ": " + (await r.text()).slice(0, 300));
    return r.json();
  };
  const got = (await call("/api/library/campaigns")).map(c => c.ref).sort(), want = [...expect].sort();
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error("the library lists " + (got.join(", ") || "no campaign") + ", not " + (want.join(", ") || "no campaign"));
  if (start) await call("/api/games", { campaign: start, name: "Library check" });
  return "library: " + (got.join(", ") || "no campaign") + (start ? "; a game of " + start + " was started" : "");
}

module.exports = { parseArgs, checkLibrary };

if (require.main === module) {
  let o; try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  checkLibrary(o).then(m => console.log("ok   " + m), e => { console.error("FAIL " + e.message); process.exitCode = 1; });
}
