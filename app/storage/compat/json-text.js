"use strict";
// JSON files as text: what reading one the ordinary way would lose or hide. Nothing here ever repeats what is in a file, so its
// answers may be shown and kept in a report.

const DEPTH = 1000; // SQLite reads no deeper

// The text of a file, or null when it is not UTF-8: then it could not be given back sign for sign.
function decode(bytes) {
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
}

// { value } or { problem }: why it cannot be read, in words. The message of JSON.parse shows a piece of the file, so only its
// place is taken from it.
function parse(bytes) {
  const text = decode(bytes);
  if (text === null) return { problem: "It is not UTF-8 text." };
  if (!text.trim()) return { problem: "It is empty." };
  try { return { text, value: JSON.parse(text) }; }
  catch (e) { const at = /at position (\d+)/.exec(e.message); return { problem: "It is not whole JSON" + (at ? ": it breaks off or goes wrong at character " + at[1] + " of " + text.length + "." : ".") }; }
}
// The same for a file that has to hold an object.
function parseObject(bytes) {
  const r = parse(bytes);
  if (r.problem) return r;
  if (r.value === null || typeof r.value !== "object" || Array.isArray(r.value)) return { problem: "It holds no object." };
  const found = inspect(r.text);
  return found.depth > DEPTH ? { problem: "It is nested more than " + DEPTH + " levels deep." } : { ...r, ...found };
}

// Looks through a text that JSON.parse has accepted: { depth, repeated, inexact }. repeated: keys that stand twice in one object, of
// which a reader keeps the last. inexact: numbers that JavaScript cannot hold as they are written.
function inspect(text) {
  const open = [];
  let depth = 0, repeated = 0, inexact = 0, key = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 34) { // a string
      let end = i + 1;
      for (;; end++) { const s = text.charCodeAt(end); if (s === 92) end++; else if (s === 34) break; }
      if (key) { const raw = text.slice(i, end + 1), name = raw.includes("\\") ? JSON.parse(raw) : raw.slice(1, -1), keys = open[open.length - 1]; if (keys.has(name)) repeated++; else keys.add(name); key = false; }
      i = end;
    } else if (c === 123) { open.push(new Set()); depth = Math.max(depth, open.length); key = true; }
    else if (c === 91) { open.push(null); depth = Math.max(depth, open.length); key = false; }
    else if (c === 125 || c === 93) { open.pop(); key = false; }
    else if (c === 44) key = open[open.length - 1] !== null;
    else if (c === 45 || (c >= 48 && c <= 57)) {
      let end = i + 1;
      while (end < text.length && /[0-9.eE+-]/.test(text[end])) end++;
      if (!exact(text.slice(i, end))) inexact++;
      i = end - 1;
    }
  }
  return { depth, repeated, inexact };
}
function exact(token) {
  const n = Number(token), digits = token.replace(/^-|[eE].*$/g, "").replace(".", "").replace(/^0+/, "");
  if (!Number.isFinite(n) || (n === 0 && digits)) return false;
  return /^-?\d+$/.test(token) ? Number.isSafeInteger(n) : digits.length <= 17;
}

// Equal as JSON: the order of an object's keys does not count, everything else does, also -0.
function same(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
}

module.exports = { decode, parse, parseObject, inspect, same };
