"use strict";
// People who may send homebrew to this server and do nothing else here (docs/workshop.md, "Invited creators"). The DM invites somebody and gets a
// key for them, shown once. With it they send a file, read what the DM answered to their own files, and send a better one. It opens no
// game and no list of what is installed. What they sent waits here until the DM takes it to the Workshop's review like any other file.
//   <dir>/creators.json   the invitations (of a key only its hash), what was sent, and the last things that happened
//   <dir>/<id>.bin        a file that waits for the DM; it is deleted once it is accepted, declined or taken back
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const SafeWrite = require("./safe-write.js");
const Authentication = require("./authentication.js");

const DAY = 24 * 3600e3;
const LIMITS = Object.freeze({ bytes: 10 * 1024 * 1024, invitations: 50, days: 365, usualDays: 30, waitingEach: 5, waiting: 40, sentPerDay: 20, kept: 500, answers: 50, log: 500, textChars: 4000 });
const TOKEN = /^dvc_([a-f0-9]{16})_([A-Za-z0-9_-]{43})$/;
const SOURCE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// "sent" waits for the DM, "returned" for its creator; the others are over
const OPEN = Object.freeze(["announced", "sent", "returned"]);

class CreatorError extends Error { constructor(status, code, message, retryAfter) { super(message); this.status = status; this.code = code; if (retryAfter) this.retryAfter = retryAfter; } }
const refuse = (...a) => { throw new CreatorError(...a); };
const sha = v => crypto.createHash("sha256").update(v).digest("hex");
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const lines = (v, max = LIMITS.textChars) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n]|\p{Cf}/gu, "").trim().slice(0, max);
const isRecord = v => !!v && typeof v === "object" && !Array.isArray(v);

function create({ dir, now = Date.now, limits = {}, warn = () => {} }) {
  const L = { ...LIMITS, ...limits }, FILE = path.join(dir, "creators.json");
  let all = { version: 1, invitations: [], submissions: [], log: [] };
  try { const read = JSON.parse(fs.readFileSync(FILE, "utf8")); if (!isRecord(read) || read.version !== 1 || ![read.invitations, read.submissions, read.log].every(Array.isArray)) throw Error("it is not what this server writes"); all = read; }
  catch (e) { if (e.code !== "ENOENT") { warn("The invited creators could not be read, so nobody can send anything: " + e.message); all = null; } }
  const file = id => path.join(dir, id + ".bin");
  const ready = () => all || refuse(503, "STORAGE_UNAVAILABLE", "The list of invited creators cannot be read. The server's log says why.");
  // Nothing counts before it is written: change(copy) works on a copy, which takes the place of the list once it is on the disk.
  function change(act) {
    const next = structuredClone(ready()), out = act(next); next.log = next.log.slice(-L.log);
    const over = next.submissions.filter(s => !OPEN.includes(s.state)); if (next.submissions.length > L.kept) { const gone = new Set(over.slice(0, next.submissions.length - L.kept).map(s => s.id)); next.submissions = next.submissions.filter(s => !gone.has(s.id)); }
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); SafeWrite.replaceFile(FILE, JSON.stringify(next), { mode: 0o600 }); all = next; return out;
  }
  const note = (a, who, what, about) => a.log.push({ at: now(), who, what, ...about });
  function sweep() {
    if (!all) return; let names = []; try { names = fs.readdirSync(dir); } catch { return; }
    const wanted = new Set(all.submissions.filter(s => s.digest && OPEN.includes(s.state)).map(s => s.id + ".bin"));
    for (const n of names) if (n.endsWith(".bin") && !wanted.has(n)) fs.rmSync(path.join(dir, n), { force: true });
  }
  sweep();

  const live = i => !i.revokedAt && now() < i.expiresAt, iso = n => n ? new Date(n).toISOString() : null;
  const invitationView = i => ({ id: i.id, name: i.name, source: i.source || null, createdAt: iso(i.createdAt), expiresAt: iso(i.expiresAt), revokedAt: iso(i.revokedAt), lastUsedAt: iso(i.lastUsedAt), open: live(i) });
  const view = s => ({ id: s.id, fileName: s.fileName, bytes: s.bytes, digest: s.digest || null, note: s.note, state: s.state, sentAt: iso(s.sentAt || s.createdAt), replaces: s.replaces || null, answers: s.answers.map(a => ({ at: iso(a.at), by: a.by, state: a.state, text: a.text })) });
  // for the DM: also whose it is, and what of it was installed
  const fullView = s => ({ ...view(s), creator: s.creator, name: (all.invitations.find(i => i.id === s.creator) || {}).name || "", installed: s.installed || [] });

  // ----- the DM's side; by: the DM's name -----
  function invite({ name, source, days = L.usualDays } = {}, by) {
    const who = Authentication.cleanName(name); if (!who) refuse(400, "BAD_NAME", "Say who is invited.");
    if (source !== undefined && source !== null && source !== "" && !(typeof source === "string" && source.length <= 60 && SOURCE.test(source))) refuse(400, "BAD_SOURCE", "A collection id has small letters, digits and hyphens.");
    if (!Number.isInteger(days) || days < 1 || days > L.days) refuse(400, "BAD_REQUEST", `days must be from 1 to ${L.days}.`);
    const id = crypto.randomBytes(8).toString("hex"), secret = crypto.randomBytes(32).toString("base64url");
    return change(a => {
      if (a.invitations.filter(live).length >= L.invitations) refuse(507, "SPACE_REQUIRED", "Too many people are invited. Take an invitation back first.");
      // an invitation that is over is forgotten with the last thing sent on it
      if (a.invitations.length >= L.invitations * 2) a.invitations = a.invitations.filter(i => live(i) || a.submissions.some(s => s.creator === i.id));
      const i = { id, name: who, ...(source ? { source } : {}), hash: sha(secret), createdAt: now(), expiresAt: now() + days * DAY }; a.invitations.push(i); note(a, by, "invited", { creator: id, name: who });
      return { invitation: invitationView(i), key: `dvc_${id}_${secret}` };
    });
  }
  function revoke(id, by) {
    if (!ready().invitations.some(i => i.id === id)) refuse(404, "NOT_FOUND", "There is no such invitation.");
    return change(a => { const i = a.invitations.find(i => i.id === id); if (!i.revokedAt) { i.revokedAt = now(); note(a, by, "revoked", { creator: id, name: i.name }); } return invitationView(i); });
  }
  const list = () => { const a = ready(); return { invitations: a.invitations.map(invitationView).reverse(), submissions: a.submissions.filter(s => s.digest).map(fullView).reverse(), log: a.log.slice(-100).reverse().map(e => ({ ...e, at: iso(e.at) })) }; };
  const theirs = id => ready().submissions.find(s => s.id === id && s.digest) || refuse(404, "NOT_FOUND", "There is no such file from a creator.");
  // The file for the Workshop's review: { fileName, bytes, digest, source }.
  function open(id) {
    const s = theirs(id); if (!OPEN.includes(s.state)) refuse(409, "DECIDED", "This file was decided on already, and is not kept.");
    let bytes; try { bytes = fs.readFileSync(file(id)); } catch { refuse(503, "STORAGE_UNAVAILABLE", "The file cannot be read."); }
    if ("sha256:" + sha(bytes) !== s.digest) refuse(409, "FILE_CHANGED", "The stored file is not what was sent. Ask for it again.");
    return { fileName: s.fileName, bytes, digest: s.digest };
  }
  const sourceOf = id => { const s = theirs(id), i = all.invitations.find(i => i.id === s.creator); return (i && i.source) || null; };
  // state: "returned" (a better one is wanted) or "declined".
  function answer(id, { state, text } = {}, by) {
    const s = theirs(id), said = lines(text); if (!["returned", "declined"].includes(state)) refuse(400, "BAD_REQUEST", "state must be returned or declined.");
    if (state === "returned" && !said) refuse(400, "BAD_REQUEST", "Say what should be different.");
    if (!OPEN.includes(s.state)) refuse(409, "DECIDED", "This file was decided on already."); if (s.answers.length >= L.answers) refuse(409, "TOO_MANY", "There are too many answers to this file. Accept or decline it.");
    const out = change(a => { const t = a.submissions.find(x => x.id === id); t.state = state; t.answers.push({ at: now(), by, state, text: said }); note(a, by, state, { creator: t.creator, submission: id, digest: t.digest }); return fullView(t); });
    sweep(); return out;
  }
  // Something of this file was installed: the digest of exactly that. A file may hold several things, so it can happen more than once.
  function installed(id, digest, by) {
    const s = ready().submissions.find(s => s.id === id); if (!s || (s.installed || []).includes(digest)) return;
    change(a => { const t = a.submissions.find(x => x.id === id); t.installed = [...(t.installed || []), digest].slice(-100); if (t.state !== "accepted") { t.state = "accepted"; t.answers.push({ at: now(), by, state: "accepted", text: "" }); } note(a, by, "installed", { creator: t.creator, submission: id, digest }); });
    sweep();
  }

  // ----- the creator's side -----
  // Whose key it is, or null. It is asked again for every request, so a key taken back stops at once.
  function whose(token) {
    const m = typeof token === "string" && token.match(TOKEN), i = m && all && all.invitations.find(i => i.id === m[1]), good = same(sha(m ? m[2] : ""), i ? i.hash : sha("nobody"));
    return i && good && live(i) ? i.id : null;
  }
  const me = id => ready().invitations.find(i => i.id === id && live(i)) || refuse(401, "KEY_REFUSED", "This key is not known, has run out or was taken back.");
  const own = (who, id) => ready().submissions.find(s => s.id === id && s.creator === me(who).id) || refuse(404, "NOT_FOUND", "You sent no such file.");
  function inbox(who) {
    const i = me(who), seen = !i.lastUsedAt || now() - i.lastUsedAt > 60e3; if (seen) change(a => { a.invitations.find(x => x.id === who).lastUsedAt = now(); });
    return { name: i.name, source: i.source || null, expiresAt: iso(i.expiresAt), most: L.bytes, submissions: all.submissions.filter(s => s.creator === who && s.digest).map(view).reverse() };
  }
  // Announces a file, as an import is announced (import-staging.js). replaces: an own file that this one is the better version of.
  function announce(who, { fileName, declaredBytes, note: text, replaces } = {}, key) {
    const i = me(who); if (typeof key !== "string" || !/^[\w.:-]{8,100}$/.test(key)) refuse(400, "KEY_REQUIRED", "Send an Idempotency-Key of 8 to 100 letters, digits or . : _ -");
    if (!Number.isInteger(declaredBytes) || declaredBytes < 1) refuse(400, "BAD_REQUEST", "declaredBytes must be the size of the file.");
    if (declaredBytes > L.bytes) refuse(413, "LIMIT_EXCEEDED", `A file may be ${Math.floor(L.bytes / 1048576)} MB at most.`);
    const name = String(fileName ?? "").replace(/^.*[\\/]/, "").replace(/[\p{Cc}\p{Cf}<>]/gu, "").trim().slice(0, 120) || "file", said = lines(text), mark = sha(who + " " + key), request = sha(JSON.stringify([name, declaredBytes, said, replaces || null]));
    const before = all.submissions.find(s => s.key === mark); if (before) return before.request === request ? view(before) : refuse(409, "KEY_REUSED", "That Idempotency-Key was used for another file.");
    if (replaces) { const old = own(who, replaces); if (!["sent", "returned"].includes(old.state)) refuse(409, "DECIDED", "That file was decided on already. Send this one as a new file."); }
    const mine = all.submissions.filter(s => s.creator === who && now() - s.createdAt < DAY); if (mine.length >= L.sentPerDay) refuse(429, "TOO_MANY", "That is enough for one day. Send the next one tomorrow.", 3600);
    const waits = s => s.state === "sent" && s.id !== replaces; if (all.submissions.filter(s => s.creator === who && waits(s)).length >= L.waitingEach || all.submissions.filter(waits).length >= L.waiting) refuse(507, "SPACE_REQUIRED", "Too many files wait for the DM. Take one back, or wait for an answer.");
    return change(a => {
      a.submissions = a.submissions.filter(s => s.digest || now() - s.createdAt < DAY); // (announced and never sent)
      const s = { id: "sub_" + crypto.randomBytes(16).toString("hex"), creator: i.id, key: mark, request, fileName: name, bytes: declaredBytes, note: said, ...(replaces ? { replaces } : {}), state: "announced", createdAt: now(), answers: [] };
      a.submissions.push(s); return view(s);
    });
  }
  function receive(who, id, bytes) {
    const s = own(who, id), digest = "sha256:" + sha(bytes);
    if (s.digest) return s.digest === digest ? view(s) : refuse(409, "FILE_FIXED", "This file was sent already. Send a changed one as a new file.");
    if (bytes.length !== s.bytes) refuse(400, "SIZE_MISMATCH", `The file has ${bytes.length} bytes, not the ${s.bytes} that were announced.`);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); SafeWrite.replaceFile(file(id), bytes, { mode: 0o600 });
    const out = change(a => {
      const t = a.submissions.find(x => x.id === id), old = t.replaces && a.submissions.find(x => x.id === t.replaces); Object.assign(t, { digest, state: "sent", sentAt: now() }); if (old && OPEN.includes(old.state)) old.state = "replaced";
      note(a, me(who).name, "sent", { creator: who, submission: id, digest }); return view(t);
    });
    sweep(); return out;
  }
  function takeBack(who, id) {
    const s = own(who, id); if (!OPEN.includes(s.state)) refuse(409, "DECIDED", "This file was decided on already.");
    change(a => { const t = a.submissions.find(x => x.id === id); t.state = "withdrawn"; note(a, me(who).name, "withdrew", { creator: who, submission: id, ...(t.digest ? { digest: t.digest } : {}) }); }); sweep();
  }
  return { most: L.bytes, invite, revoke, list, open, sourceOf, answer, installed, whose, inbox, announce, receive, takeBack, waiting: () => all ? all.submissions.filter(s => s.state === "sent").length : 0 };
}

module.exports = { create, CreatorError, LIMITS };
