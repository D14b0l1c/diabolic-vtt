// Finds every place in the server's source that writes to the disk, by file and enclosing function (docs/engineering/
// storage-inventory.md, "The guard"). Not a test file itself. Run by hand it prints what it finds: node app/tests/storage-writes-scan.js
//
// It reads the text of a file, not a parsed program: strings, comments and regular expressions are blanked, and the names of the
// functions a place stands in are followed by their brackets. Line numbers play no part.
//   - any mention of a node:fs function that changes the disk, whether it is called there or handed on
//   - openSync / open, unless its second argument is "r"
//   - a call of SafeWrite.replaceFile or SafeWrite.move and of the names in the list's "writers": the app's own functions that write. Only name(...)
//     is seen, not such a function handed on by its name
//   - ways to write this cannot follow: node:fs taken apart or under another name than one plain const, fs[...], and modules that
//     can write by themselves (child processes, workers, SQLite). They are reported as calls named "unseen: ...".
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const app = path.join(__dirname, "..");
const WRITES = ["appendFile", "chmod", "chown", "copyFile", "cp", "createWriteStream", "fchmod", "fchown", "ftruncate", "futimes", "lchown", "link", "lutimes", "mkdir", "mkdtemp",
  "rename", "rm", "rmdir", "symlink", "truncate", "unlink", "utimes", "write", "writeFile", "writev"].flatMap(n => (n === "createWriteStream" ? [n] : [n, n + "Sync"]));
const OTHER = /^(node:)?(child_process|worker_threads|cluster|sqlite)$/;

// The text with the inside of every string, template text, comment and regular expression made blank, the same length.
function blank(src) {
  const out = src.split(""), hide = (a, b) => { for (let i = a; i < b; i++) if (out[i] !== "\n") out[i] = " "; };
  const templates = []; // for each open ${ : how many { are open inside it
  let i = 0, last = "", word = ""; // last: the last sign that counted; word: the word it ended, if any
  const text = from => { // the text part of a template, up to its end or the next ${
    for (i = from; i < src.length; i++) {
      if (src[i] === "\\") { i++; continue; }
      if (src[i] === "`") { hide(from, i); i++; last = "`"; word = ""; return; }
      if (src[i] === "$" && src[i + 1] === "{") { hide(from, i + 1); i += 2; templates.push(0); last = "{"; word = ""; return; }
    }
  };
  while (i < src.length) {
    const c = src[i], two = src.slice(i, i + 2);
    if (/\s/.test(c)) { i++; continue; }
    if (two === "//") { let e = src.indexOf("\n", i); if (e < 0) e = src.length; hide(i, e); i = e; continue; }
    if (two === "/*") { let e = src.indexOf("*/", i + 2); e = e < 0 ? src.length : e + 2; hide(i, e); i = e; continue; }
    if (c === '"' || c === "'") { let e = i + 1; while (e < src.length && src[e] !== c) e += src[e] === "\\" ? 2 : 1; hide(i + 1, e); i = e + 1; last = c; word = ""; continue; }
    if (c === "`") { text(i + 1); continue; }
    if (c === "/" && (!last || "(,=:[!&|?{;+-*%<>~^}".includes(last) || /^(return|typeof|case|in|of|do|else|void|delete|throw|new|await|yield)$/.test(word))) {
      let e = i + 1, set = false; // a regular expression
      for (; e < src.length && src[e] !== "\n"; e++) { if (src[e] === "\\") e++; else if (src[e] === "[") set = true; else if (src[e] === "]") set = false; else if (src[e] === "/" && !set) break; }
      hide(i, e + 1); i = e + 1; while (/[a-z]/.test(src[i] || "")) { out[i] = " "; i++; }
      out[e] = "0"; last = "0"; word = ""; continue;
    }
    if (/[\w$]/.test(c)) { const m = /^[\w$]+/.exec(src.slice(i, i + 200))[0]; i += m.length; last = "a"; word = m; continue; }
    if (templates.length && c === "{") templates[templates.length - 1]++;
    if (templates.length && c === "}" && templates[templates.length - 1]-- === 0) { templates.pop(); text(i + 1); continue; }
    last = c; word = ""; i++;
  }
  return out.join("");
}

// The functions of a blanked text: [{ name, from, to }], a function without a name of its own as name "".
function functions(code) {
  const pairs = new Map(), opened = [], found = [], close = { ")": "(", "]": "[", "}": "{" };
  for (let i = 0; i < code.length; i++) {
    if ("([{".includes(code[i])) opened.push(i);
    else if (close[code[i]]) { const at = opened.pop(); if (at === undefined || code[at] !== close[code[i]]) throw new Error("brackets do not match near: " + code.slice(Math.max(0, i - 80), i + 1).trim()); pairs.set(at, i); pairs.set(i, at); }
  }
  if (opened.length) throw new Error("a bracket is not closed near: " + code.slice(opened.at(-1), opened.at(-1) + 80).trim());
  const back = i => { while (i >= 0 && /\s/.test(code[i])) i--; return i; };
  // the name a function gets from what stands before it: name = ..., name: ..., or none
  const given = i => { let m = /([\w$]+)\s*[=:]\s*(?:async\s*)?$/.exec(code.slice(Math.max(0, i - 200), i)); return m ? m[1] : ""; };
  for (let i = 0; i < code.length; i++) {
    if (code[i] === "{") {
      const p = back(i - 1); if (code[p] !== ")") continue;
      const before = code.slice(Math.max(0, pairs.get(p) - 200), pairs.get(p)), m = /(\bfunction\s*\*?\s*)?([\w$]*)\s*$/.exec(before);
      if (m[1]) found.push({ name: m[2] || given(pairs.get(p) - m[0].length), from: i, to: pairs.get(i) });
      else if (m[2] && !/^(if|for|while|switch|catch|with|function|await|of)$/.test(m[2])) found.push({ name: m[2], from: i, to: pairs.get(i) }); // a method
      else if (m[2] === "function") found.push({ name: given(pairs.get(p) - m[0].length), from: i, to: pairs.get(i) });
    } else if (code[i] === "=" && code[i + 1] === ">") {
      let p = back(i - 1);
      if (code[p] === ")") p = pairs.get(p); else while (p > 0 && /[\w$]/.test(code[p - 1])) p--;
      const name = given(p);
      let from = i + 2; while (/\s/.test(code[from] || "")) from++;
      let to = from;
      if (code[from] === "{") to = pairs.get(from);
      else for (; to < code.length && !",;)]}".includes(code[to]); to++) if (pairs.has(to) && pairs.get(to) > to) to = pairs.get(to);
      found.push({ name, from, to });
    }
  }
  return found;
}

// What the list calls a place: the outermost function with a name around it. A module's create() is looked through, since it
// holds the module's functions. So a helper inside a function can be named, renamed or split off without a change here.
function placeOf(all, at) {
  const names = all.filter(f => f.from <= at && at <= f.to && f.name).sort((a, b) => a.from - b.from).map(f => f.name);
  return names[0] === "create" && names[1] ? names[1] : names[0] || "(top level)";
}

function scanText(src, { writers = [] } = {}) {
  const code = blank(src), all = functions(code), out = {}, plain = new Set();
  const add = (at, call) => { const place = placeOf(all, at); (out[place] = out[place] || {})[call] = (out[place][call] || 0) + 1; };
  // how the file takes node:fs: const <name> = require("node:fs") and nothing else
  for (const m of code.matchAll(/\brequire\s*\(\s*["'`]/g)) {
    const at = m.index, name = /^require\s*\(\s*["'`]([^"'`]*)/.exec(src.slice(at))[1];
    if (OTHER.test(name)) add(at, "unseen: " + name.replace("node:", ""));
    if (!/^(node:)?fs(\/promises)?$/.test(name)) continue;
    const own = /(?:\bconst|,)\s+([\w$]+)\s*=\s*$/.exec(code.slice(Math.max(0, at - 100), at)), after = code.slice(code.indexOf(")", at) + 1);
    if (own && /^\s*[,;\n]/.test(after)) plain.add(own[1]); else add(at, "unseen: fs under another name");
  }
  if (/\bimport\b[^;]*\bfrom\s*["'](node:)?fs/.test(src) && /\bimport\b/.test(code)) add(0, "unseen: fs under another name");
  for (const name of plain) {
    const n = name.replace(/\$/g, "\\$");
    for (const m of code.matchAll(new RegExp("(?<![\\w$.])" + n + "\\s*(\\.\\s*promises\\s*)?(?:\\?\\.|\\.)\\s*([\\w$]+)", "g"))) {
      const call = m[2], end = m.index + m[0].length;
      if (/^open(Sync)?$/.test(call)) { if (!/^\s*\(\s*[^,()]*(\([^()]*\)[^,()]*)*,\s*["']r["']\s*[,)]/.test(src.slice(end))) add(m.index, "fs." + call); }
      else if (WRITES.includes(call)) add(m.index, "fs." + call);
    }
    // fs[...], fs handed on whole, or its functions taken out of it
    for (const m of code.matchAll(new RegExp("(?<![\\w$.])" + n + "(?![\\w$])(?!\\s*(\\.|\\?\\.))", "g")))
      if (!/^\s*=\s*require/.test(code.slice(m.index + name.length)) && !/[.]\s*$/.test(code.slice(0, m.index).slice(-3)) && !/^\s*:/.test(code.slice(m.index + name.length))) add(m.index, "unseen: fs under another name");
  }
  for (const name of ["SafeWrite.replaceFile", "SafeWrite.move", ...writers]) {
    // name(...) here; not where it is made, and not the same word after another dot
    const [word, arg] = name.split("("), n = word.replace(/[.$]/g, "\\$&");
    for (const m of code.matchAll(new RegExp("(?<![\\w$.])" + n + "\\s*\\(" + (arg ? "\\s*" + arg.replace(/\)$/, "\\s*\\)") : ""), "g")))
      if (!/\bfunction\s*$/.test(code.slice(0, m.index).slice(-20))) add(m.index, name);
  }
  return out;
}

// Every .js file of the app that runs on the server: { "app/server.js": { <place>: { <call>: <how many> } } }, files without a
// write left out. Tests and the pages' own scripts are not part of it.
function sources() {
  const out = [];
  const walk = rel => { for (const e of fs.readdirSync(path.join(app, rel), { withFileTypes: true })) { const r = rel ? rel + "/" + e.name : e.name; if (e.isDirectory()) { if (!["tests", "client", "node_modules"].includes(r)) walk(r); } else if (/\.(js|cjs|mjs)$/.test(e.name)) out.push(r); } };
  walk("");
  return out.sort();
}
function scan(writers = {}) {
  const out = {};
  for (const rel of sources()) {
    const file = "app/" + rel; let found;
    try { found = scanText(fs.readFileSync(path.join(app, ...rel.split("/")), "utf8"), { writers: writers[file] || [] }); }
    catch (e) { throw new Error(file + " could not be read for its writes (" + e.message + "). The reader is app/tests/storage-writes-scan.js."); }
    if (Object.keys(found).length) out[file] = found;
  }
  return out;
}

module.exports = { scan, scanText, sources, WRITES };
if (require.main === module) {
  let writers = {}; try { writers = JSON.parse(fs.readFileSync(path.join(app, "..", "docs", "engineering", "storage-writes.json"), "utf8")).writers; } catch {}
  console.log(JSON.stringify(scan(writers), null, 2));
}
