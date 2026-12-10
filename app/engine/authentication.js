// Sign-in for a game run in protected mode (AUTH_MODE=protected; see docs/security-model.md). Node's crypto only.
//
// Who can sign in:
//   the DM      - with DM_PASSPHRASE.
//   a player    - with the name and the join code the DM made for them. The DM makes, resets and removes codes; a code is shown
//                 once, when it is made, and only its scrypt hash is kept.
// A sign-in opens a session: a random token the browser keeps in an HttpOnly cookie (a program may send it as a Bearer token
// instead). Only the token's SHA-256 is kept. A session ends when it is idle too long, when it reaches its full age, when the
// person signs out, or when the DM revokes it; resetting or removing a player's code ends every session of theirs.
// Failed sign-ins are limited per account and per address.
//
// The module keeps its records in memory and gives them out as JSON (toJSON) for the server to save, and takes them back
// (load). It never writes a file itself. now() is passed in so tests can move the clock.
"use strict";
const crypto = require("crypto");

const COOKIE = "dvtt_session";
const HOUR = 3600e3, MINUTE = 60e3;
const DEFAULTS = Object.freeze({
  idleMs: 12 * HOUR,          // a session nobody used for this long ends
  maxAgeMs: 7 * 24 * HOUR,    // and none lasts longer than this
  maxSessions: 500,           // the oldest are dropped past this
  accountFailures: 5,         // failed sign-ins for one account in the window before it waits
  addressFailures: 20,        // failed sign-ins from one address in the window before it waits
  windowMs: 15 * MINUTE,
  touchMs: MINUTE,            // how often a session's last use is reported as a change worth saving
});
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32, maxmem: 64 * 1024 * 1024 };
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
const NAME_MAX = 30;

const sha256 = v => crypto.createHash("sha256").update(String(v)).digest();
const hex = b => Buffer.from(b).toString("hex");
const sameBytes = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);
const scrypt = (secret, salt) => crypto.scryptSync(String(secret).normalize("NFKC"), salt, SCRYPT.keylen, SCRYPT);

// A person's name as the game shows it: trimmed, inner spaces folded, no < or >, 30 characters at most. Empty: not a name.
function cleanName(v) { return String(v == null ? "" : v).replace(/[<>\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX); }
const nameKey = n => cleanName(n).toLowerCase();

// A join code: 12 letters and digits from an alphabet without look-alikes, shown in three groups (about 59 bits).
function makeCode() {
  let out = "";
  while (out.length < 12) { const b = crypto.randomBytes(1)[0]; if (b < 248) out += CODE_ALPHABET[b % CODE_ALPHABET.length]; } // 248 = 8 * 31: no bias
  return out.slice(0, 4) + "-" + out.slice(4, 8) + "-" + out.slice(8);
}
// what a person typed, compared without its dashes, spaces and case
const normalCode = v => String(v == null ? "" : v).toUpperCase().replace(/[^A-Z0-9]/g, "");

// ---------- failed sign-in limits ----------
function createLimiter({ max, windowMs, now = Date.now }) {
  const failures = new Map(); // key -> [times]
  const recent = key => { const t = now(), list = (failures.get(key) || []).filter(x => t - x < windowMs); if (list.length) failures.set(key, list); else failures.delete(key); return list; };
  return {
    // how long until this key may try again, in ms; 0: it may now
    wait(key) { const list = recent(key); return list.length >= max ? Math.max(1, windowMs - (now() - list[list.length - max])) : 0; },
    fail(key) { const list = recent(key); list.push(now()); failures.set(key, list.slice(-max)); if (failures.size > 10000) failures.delete(failures.keys().next().value); },
    clear(key) { failures.delete(key); },
    size() { return failures.size; },
  };
}

// ---------- the store ----------
function create(options = {}) {
  const o = { ...DEFAULTS, ...options }, now = o.now || Date.now;
  const dmPassphrase = typeof o.dmPassphrase === "string" && o.dmPassphrase ? o.dmPassphrase : null;
  const dmName = cleanName(o.dmName) || "DM";
  const onChange = typeof o.onChange === "function" ? o.onChange : () => {};
  const players = new Map();   // name key -> { name, salt, hash, createdAt }
  const sessions = new Map();  // token hash (hex) -> { id, role, name, createdAt, lastSeen, reported }
  const accounts = createLimiter({ max: o.accountFailures, windowMs: o.windowMs, now });
  const addresses = createLimiter({ max: o.addressFailures, windowMs: o.windowMs, now });
  const dummy = { salt: crypto.randomBytes(16), hash: null };
  dummy.hash = scrypt("not a code", dummy.salt);

  const view = s => ({ id: s.id, role: s.role, name: s.name, createdAt: s.createdAt, lastSeen: s.lastSeen, expiresAt: Math.min(s.lastSeen + o.idleMs, s.createdAt + o.maxAgeMs) });
  const expired = (s, t = now()) => t - s.lastSeen >= o.idleMs || t - s.createdAt >= o.maxAgeMs;
  function prune() {
    let changed = false;
    for (const [k, s] of sessions) if (expired(s)) { sessions.delete(k); changed = true; }
    while (sessions.size > o.maxSessions) {
      let oldest = null;
      for (const [k, s] of sessions) if (!oldest || s.lastSeen < oldest[1].lastSeen) oldest = [k, s];
      sessions.delete(oldest[0]); changed = true;
    }
    return changed;
  }
  function open(role, name) {
    const token = crypto.randomBytes(32).toString("base64url"), t = now();
    const s = { id: crypto.randomUUID(), role, name, createdAt: t, lastSeen: t, reported: t };
    sessions.set(hex(sha256(token)), s);
    prune(); onChange("session");
    return { token, session: view(s) };
  }
  function endWhere(test) {
    const ended = [];
    for (const [k, s] of sessions) if (test(s)) { sessions.delete(k); ended.push(s.id); }
    if (ended.length) onChange("session");
    return ended;
  }

  // role "dm" or "player"; secret: the passphrase or the join code; address: where the request came from.
  // Answers { ok: true, token, session } or { ok: false, code, message, retryAfterS? }. Never says which part was wrong.
  function login({ role, name, secret, address } = {}) {
    if (role !== "dm" && role !== "player") return { ok: false, code: "BAD_REQUEST", message: "Sign in as the DM or as a player." };
    const who = role === "dm" ? dmName : cleanName(name); // the DM is always DM_NAME, so no player can share the DM's name
    if (!who) return { ok: false, code: "BAD_REQUEST", message: "Type your name." };
    if (typeof secret !== "string" || !secret || secret.length > 200) return { ok: false, code: "BAD_REQUEST", message: role === "dm" ? "Type the DM passphrase." : "Type your join code." };
    const accountKey = role + ":" + (role === "dm" ? "" : nameKey(who)), addressKey = String(address || "unknown");
    const wait = Math.max(accounts.wait(accountKey), addresses.wait(addressKey));
    if (wait) return { ok: false, code: "RATE_LIMITED", message: "Too many tries. Wait a few minutes and try again.", retryAfterS: Math.ceil(wait / 1000) };
    let good = false;
    if (role === "dm") good = !!dmPassphrase && sameBytes(sha256(secret), sha256(dmPassphrase));
    else {
      const p = players.get(nameKey(who)), code = normalCode(secret);
      const hash = scrypt(code, p ? p.salt : dummy.salt); // the same work whether or not the name exists
      good = !!p && sameBytes(hash, p.hash);
    }
    if (!good) {
      accounts.fail(accountKey); addresses.fail(addressKey);
      return { ok: false, code: "BAD_CREDENTIALS", message: role === "dm" ? "That passphrase is not right." : "That name and join code do not match." };
    }
    accounts.clear(accountKey);
    const p = role === "player" ? players.get(nameKey(who)) : null;
    return { ok: true, ...open(role, p ? p.name : who) };
  }

  // The session a token belongs to, or null. Using it keeps it alive (the idle limit starts again).
  function verify(token) {
    if (typeof token !== "string" || !token || token.length > 200) return null;
    const key = hex(sha256(token)), s = sessions.get(key);
    if (!s) return null;
    const t = now();
    if (expired(s, t)) { sessions.delete(key); onChange("session"); return null; }
    s.lastSeen = t;
    if (t - s.reported >= o.touchMs) { s.reported = t; onChange("touch"); }
    return view(s);
  }

  // A session by its id, for an open event stream: an open screen is in use, so this also keeps it alive. null: it has ended.
  function touchSession(id) {
    for (const [k, s] of sessions) {
      if (s.id !== id) continue;
      const t = now();
      if (expired(s, t)) { sessions.delete(k); onChange("session"); return null; }
      s.lastSeen = t;
      if (t - s.reported >= o.touchMs) { s.reported = t; onChange("touch"); }
      return view(s);
    }
    return null;
  }

  function logout(token) {
    if (typeof token !== "string" || !token) return false;
    const key = hex(sha256(token)), had = sessions.delete(key);
    if (had) onChange("session");
    return had;
  }

  // ---------- players and their join codes (the DM's) ----------
  function addPlayer(name) {
    const n = cleanName(name);
    if (!n) throw refusal("BAD_NAME", "Type the player's name.");
    if (nameKey(n) === nameKey(dmName)) throw refusal("BAD_NAME", "That name is the DM's.");
    if (players.has(nameKey(n))) throw refusal("NAME_TAKEN", "There is already a player with that name. Reset their code instead.");
    return setCode(n);
  }
  function resetCode(name) {
    const p = players.get(nameKey(name));
    if (!p) throw refusal("NO_PLAYER", "There is no player with that name.");
    const out = setCode(p.name, p.createdAt);
    return { ...out, endedSessions: endWhere(s => s.role === "player" && nameKey(s.name) === nameKey(p.name)) };
  }
  function setCode(n, createdAt = now()) {
    const code = makeCode(), salt = crypto.randomBytes(16);
    players.set(nameKey(n), { name: n, salt, hash: scrypt(normalCode(code), salt), createdAt });
    onChange("players");
    return { name: n, code };
  }
  function removePlayer(name) {
    const p = players.get(nameKey(name));
    if (!p) throw refusal("NO_PLAYER", "There is no player with that name.");
    players.delete(nameKey(name)); onChange("players");
    return { name: p.name, endedSessions: endWhere(s => s.role === "player" && nameKey(s.name) === nameKey(p.name)) };
  }
  function listPlayers() {
    prune();
    return [...players.values()].map(p => ({ name: p.name, createdAt: p.createdAt, sessions: [...sessions.values()].filter(s => s.role === "player" && nameKey(s.name) === nameKey(p.name)).length }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  // ---------- sessions (the DM's view) ----------
  function listSessions() { if (prune()) onChange("session"); return [...sessions.values()].map(view).sort((a, b) => b.lastSeen - a.lastSeen); }
  function revokeSession(id) { return endWhere(s => s.id === id); }
  function revokeName(name, role) { return endWhere(s => nameKey(s.name) === nameKey(name) && (!role || s.role === role)); }
  function revokeAll({ keep } = {}) { return endWhere(s => s.id !== keep); }

  // ---------- saving ----------
  function toJSON() {
    prune();
    return {
      version: 1,
      players: [...players.values()].map(p => ({ name: p.name, salt: hex(p.salt), hash: hex(p.hash), createdAt: p.createdAt })),
      sessions: [...sessions].map(([k, s]) => ({ tokenHash: k, id: s.id, role: s.role, name: s.name, createdAt: s.createdAt, lastSeen: s.lastSeen })),
    };
  }
  // Records written by toJSON. Anything malformed is skipped, never trusted.
  function load(json) {
    players.clear(); sessions.clear();
    if (!json || typeof json !== "object" || json.version !== 1) return;
    const isHex = (v, n) => typeof v === "string" && v.length === n * 2 && /^[0-9a-f]+$/.test(v);
    for (const p of Array.isArray(json.players) ? json.players : []) {
      const n = cleanName(p && p.name);
      if (!n || !isHex(p.salt, 16) || !isHex(p.hash, SCRYPT.keylen) || players.has(nameKey(n))) continue;
      players.set(nameKey(n), { name: n, salt: Buffer.from(p.salt, "hex"), hash: Buffer.from(p.hash, "hex"), createdAt: Number(p.createdAt) || 0 });
    }
    for (const s of Array.isArray(json.sessions) ? json.sessions : []) {
      if (!s || !isHex(s.tokenHash, 32) || (s.role !== "dm" && s.role !== "player") || !cleanName(s.name) || typeof s.id !== "string") continue;
      if (s.role === "player" && !players.has(nameKey(s.name))) continue; // a removed player's session does not come back
      const createdAt = Number(s.createdAt), lastSeen = Number(s.lastSeen);
      if (!Number.isFinite(createdAt) || !Number.isFinite(lastSeen)) continue;
      sessions.set(s.tokenHash, { id: s.id.slice(0, 60), role: s.role, name: cleanName(s.name), createdAt, lastSeen, reported: lastSeen });
    }
    prune();
  }

  return { login, verify, touchSession, logout, addPlayer, resetCode, removePlayer, listPlayers, listSessions, revokeSession, revokeName, revokeAll,
    toJSON, load, dmName, dmConfigured: !!dmPassphrase, options: Object.freeze({ idleMs: o.idleMs, maxAgeMs: o.maxAgeMs }) };
}

function refusal(code, message) { const e = new Error(message); e.code = code; return e; }

// ---------- the token on a request ----------
// From "Authorization: Bearer <token>" first, then the session cookie. null: none.
function tokenFrom(headers = {}) {
  const auth = headers.authorization;
  if (typeof auth === "string") { const m = auth.match(/^Bearer\s+([A-Za-z0-9_-]{20,200})\s*$/); if (m) return m[1]; }
  const cookie = typeof headers.cookie === "string" ? headers.cookie : "";
  for (const part of cookie.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === COOKIE) { const v = part.slice(i + 1).trim(); return /^[A-Za-z0-9_-]{20,200}$/.test(v) ? v : null; }
  }
  return null;
}
// The Set-Cookie value for a new session: HttpOnly (page scripts cannot read it), SameSite=Strict (another site's page cannot
// send it), Secure when the game is served over HTTPS.
function sessionCookie(token, { maxAgeS, secure = false } = {}) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict` + (Number.isFinite(maxAgeS) ? `; Max-Age=${Math.max(0, Math.floor(maxAgeS))}` : "") + (secure ? "; Secure" : "");
}
function clearedCookie({ secure = false } = {}) { return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0` + (secure ? "; Secure" : ""); }

module.exports = { create, createLimiter, tokenFrom, sessionCookie, clearedCookie, cleanName, makeCode, normalCode, COOKIE, DEFAULTS };
