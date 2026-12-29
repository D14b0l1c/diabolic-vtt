"use strict";
// The content contract: the shape of a content pack file ("diabolic-vtt-homebrew"), the identity of what it holds, and the
// digest that names one exact version of it. Homebrew, monsters, characters, maps, downloads and the database share it.
// It checks the envelope and the identity. What is inside an entry's `data` belongs to that kind's builder, which passes a
// validator; here `data` only has to be safe, bounded JSON. Text is checked and carried, never run or interpreted.
// Pure: no files, no network, no clock, no chance. A page can load it after rulesets.js (globalThis.ContentContract); the
// digests need Node. The guide, with every rule and code: docs/engineering/content-contract.md
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    const { createHash } = require("node:crypto");
    module.exports = factory(require("./rulesets.js"), bytes => createHash("sha256").update(bytes).digest("hex"));
  } else root.ContentContract = factory(root.Rulesets, null);
})(typeof globalThis === "object" ? globalThis : this, function (Rulesets, sha256) {
  "use strict";
  const FORMAT = "diabolic-vtt-homebrew", SCHEMA_VERSION = 1;
  // What a pack may hold. Being listed here does not make a kind playable: each builder says what it supports.
  const KINDS = Object.freeze(["item", "weapon", "armor", "spell", "ability", "feat", "class", "subclass", "race", "background", "condition",
    "monster", "companion", "map", "encounter", "handout", "magic-item", "subrace", "effect", "npc", "poison", "disease", "trap", "madness", "mechanic", "lore"]);
  // The engine's catalog says "creature" for a monster. Both are read, "monster" is written.
  const publicKind = kind => kind === "creature" ? "monster" : kind;
  const engineKind = kind => kind === "monster" ? "creature" : kind;

  // Namespaces with one fixed meaning. The first list are collections that come with the application: a dependency may name
  // them, and a pack may claim one only when the application itself reads it (checkPack's builtIn).
  const BUILT_IN = Object.freeze([...Rulesets.list().map(r => r.coreNamespace), "halloween-haunted-mansion", "winter-wonderland"]);
  const RESERVED = Object.freeze([...BUILT_IN, "campaign", "custom", "system", "core"]);
  const HOMEBREW = "hb-";
  const SHARING = Object.freeze(["private", "shared"]);
  const REDISTRIBUTION = Object.freeze(["allowed", "with-attribution", "not-allowed", "unknown"]);
  // depth, list, properties, key and text are the content catalog's own limits, so a pack that passes here fits there.
  const LIMITS = Object.freeze({ depth: 20, list: 2000, properties: 500, key: 120, text: 16000, entryValues: 20000, packValues: 400000, packText: 10000000,
    localId: 60, name: 120, line: 200, url: 500, attribution: 2000, versions: 50, collections: 200, findings: 100, message: 300 });
  const CODES = Object.freeze({
    FORMAT_UNSUPPORTED: "The file is not a content pack.",
    VERSION_UNSUPPORTED: "The pack was made for another version of the format.",
    RULESET_UNSUPPORTED: "The pack names no ruleset this version plays.",
    FIELD_MISSING: "A required field is not there.",
    BAD_VALUE: "A field has the wrong type, length or value.",
    BAD_ID: "An id is not written as ids are.",
    RESERVED_ID: "The id belongs to the application.",
    KIND_UNKNOWN: "The kind is not one a pack can hold.",
    DUPLICATE_ENTRY: "Two entries have the same kind and id.",
    DUPLICATE_ASSET: "Two asset records have the same digest.",
    DUPLICATE_DEPENDENCY: "The same collection is named twice.",
    SELF_DEPENDENCY: "The pack depends on itself.",
    UNSAFE_KEY: "A field name that JavaScript treats specially.",
    UNSAFE_VALUE: "A value that JSON cannot carry exactly.",
    TOO_DEEP: "The data is nested too deeply.",
    TOO_LARGE: "A text, list, object, entry or the whole pack is over its limit.",
    VALIDATOR_FAILED: "The check for this kind of entry did not finish.",
    UNKNOWN_FIELD: "A field this version does not know. It is kept.",
    LICENSE_UNKNOWN: "Nothing says whether this may be passed on.",
    ATTRIBUTION_MISSING: "The license asks for a credit and none is given.",
    MORE_FINDINGS: "There are more findings of this severity than are listed.",
  });
  // Where a pack was read from and when: said by whoever moves the file, so no part of what the pack is. Kept, not digested.
  const TRANSPORT = Object.freeze(["exportedAt", "uploadedAt", "importedAt", "file"]);

  const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/, DIGEST = /^sha256:[0-9a-f]{64}$/, RELEASE = /^rel_[0-9a-f]{32}$/;
  const VERSION = /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,39}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const MIME = /^[a-z]+\/[a-z0-9][a-z0-9.+-]{0,79}$/, WEB = /^https?:\/\/[^\s<>"\\]+$/;
  const LONE = /\p{Surrogate}/u; // half of a character pair: it has no UTF-8 form
  const own = (o, k) => Object.hasOwn(o, k) ? o[k] : undefined;
  const isSlug = (v, max = 80) => typeof v === "string" && v.length <= max && SLUG.test(v);
  const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0; // UTF-16 code units, the same in every locale

  // ---------- identity ----------
  const isSourceId = v => isSlug(v, 80 - HOMEBREW.length);
  // the namespace a collection's keys carry: its own id for one that comes with the application, "hb-<id>" for any other
  const namespaceOf = sourceId => BUILT_IN.includes(sourceId) ? sourceId : isSourceId(sourceId) && !RESERVED.includes(sourceId) ? HOMEBREW + sourceId : null;
  // "<namespace>:<kind>:<id>" -> { namespace, kind, id }, or null
  function parseKey(text) {
    const parts = typeof text === "string" && text.length <= 200 ? text.split(":") : [];
    if (parts.length !== 3) return null;
    const [namespace, kind, id] = [parts[0], publicKind(parts[1]), parts[2]];
    return isSlug(namespace) && KINDS.includes(kind) && isSlug(id) ? { namespace, kind, id } : null;
  }
  function formatKey({ namespace, kind, id } = {}) {
    const text = [namespace, kind, id].every(x => typeof x === "string") ? [namespace, publicKind(kind), id].join(":") : "";
    if (!parseKey(text)) throw new TypeError("Not a content key");
    return text;
  }
  // A reference that still means the same thing later: { ref, release, digest }. A "campaign:" key also names its campaign and a
  // "custom:" key its game, because every campaign and every game has those namespaces; such a key may have no release.
  // Answers the reference in its normal form, or null when it is not one.
  function parsePin(value) {
    if (!isRecord(value) || Object.keys(value).some(k => !["ref", "release", "digest", "campaign", "game"].includes(k))) return null;
    const at = parseKey(own(value, "ref")); if (!at) return null;
    const scope = { campaign: "campaign", custom: "game" }[at.namespace], [release, digest] = [own(value, "release"), own(value, "digest")];
    for (const k of ["campaign", "game"]) if (k === scope ? !isSlug(own(value, k)) : own(value, k) !== undefined) return null;
    if (!(scope && release === undefined && digest === undefined) && !(matches(RELEASE, release) && matches(DIGEST, digest))) return null;
    return { ref: formatKey(at), ...(scope ? { [scope]: value[scope] } : {}), ...(release ? { release, digest } : {}) };
  }
  // one text for one pinned reference, to compare or index by
  function formatPin(value) {
    const pin = parsePin(value); if (!pin) throw new TypeError("Not a pinned reference");
    return canonicalJson(pin);
  }
  const matches = (re, v) => typeof v === "string" && re.test(v);
  const isDigest = v => matches(DIGEST, v);

  // ---------- safe JSON ----------
  function isRecord(v) {
    if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
    const proto = Object.getPrototypeOf(v); return proto === null || proto === Object.prototype;
  }
  const pointer = segments => segments.map(s => "/" + String(s).replace(/~/g, "~0").replace(/\//g, "~1")).join("");
  const quote = v => JSON.stringify(typeof v === "string" ? v.slice(0, 40).replace(/\p{Surrogate}/gu, "\ufffd") + (v.length > 40 ? "..." : "") : v === null || ["number", "boolean"].includes(typeof v) ? v : Array.isArray(v) ? "a list" : typeof v === "object" ? "an object" : "nothing");
  const BROKEN = Symbol("refused"); // stands in a copy for a value that was refused and reported
  // A deep copy of plain JSON. What JSON cannot carry exactly, and what is over a limit, is reported and refused, never repaired;
  // only -0 becomes 0. `budget` counts down over everything copied with it.
  function copy(v, at, depth, budget, report) {
    if (budget.values <= 0 || budget.text < 0) { if (!budget.told) { budget.told = true; report("TOO_LARGE", budget.at, budget.message); } return BROKEN; }
    budget.values--;
    if (v === null || typeof v === "boolean") return v;
    if (typeof v === "number") {
      if (Number.isFinite(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER) return v === 0 ? 0 : v;
      report("UNSAFE_VALUE", at, "This number is too large to be kept exactly. Write it as text."); return BROKEN;
    }
    if (typeof v === "string") {
      if (v.length > LIMITS.text) { report("TOO_LARGE", at, `This text is ${v.length} characters long; ${LIMITS.text} is the most.`); return BROKEN; }
      if (LONE.test(v)) { report("UNSAFE_VALUE", at, "This text holds half a character, which cannot be saved. Type it again."); return BROKEN; }
      budget.text -= v.length; return v;
    }
    const list = Array.isArray(v);
    if (!list && !isRecord(v)) { report("UNSAFE_VALUE", at, "This is not something a JSON file can hold."); return BROKEN; }
    if (depth >= LIMITS.depth) { report("TOO_DEEP", at, `The data goes more than ${LIMITS.depth} levels deep.`); return BROKEN; }
    if (list) {
      if (v.length > LIMITS.list) { report("TOO_LARGE", at, `This list has ${v.length} rows; ${LIMITS.list} is the most.`); return BROKEN; }
      const out = [];
      for (let i = 0; i < v.length && !budget.told; i++) out.push(copy(v[i], [...at, i], depth + 1, budget, report)); // by index: a gap is undefined, and refused
      return out;
    }
    const keys = Object.keys(v), out = {};
    if (keys.length > LIMITS.properties) { report("TOO_LARGE", at, `This object has ${keys.length} fields; ${LIMITS.properties} is the most.`); return BROKEN; }
    for (const k of keys) {
      if (budget.told) break;
      if (["__proto__", "prototype", "constructor"].includes(k)) report("UNSAFE_KEY", [...at, k], `A field may not be named ${quote(k)}.`);
      else if (k.length > LIMITS.key) report("TOO_LARGE", at, `A field name here is ${k.length} characters long; ${LIMITS.key} is the most.`);
      else if (LONE.test(k)) report("UNSAFE_VALUE", at, "A field name here holds half a character, which cannot be saved.");
      else { budget.text -= k.length; out[k] = copy(v[k], [...at, k], depth + 1, budget, report); }
    }
    return out;
  }
  const packBudget = () => ({ values: LIMITS.packValues, text: LIMITS.packText, at: [], message: "The pack is too large. Split it into several." });

  // The one text of a JSON value: no spaces, object keys sorted by UTF-16 code unit, lists in their own order, strings and
  // numbers as JSON.stringify writes them, -0 as 0. Text is not Unicode-normalised. A value it cannot write exactly is a TypeError.
  function canonicalJson(value) {
    const budget = { ...packBudget(), values: 2 * LIMITS.packValues, text: 2 * LIMITS.packText }; // a normal pack is a little larger than the file was
    const safe = copy(value, [], 0, budget, (code, at, message) => { throw Object.assign(new TypeError(message), { code, path: pointer(at) }); });
    const write = v => Array.isArray(v) ? "[" + v.map(write).join(",") + "]"
      : v !== null && typeof v === "object" ? "{" + Object.keys(v).sort(byText).map(k => JSON.stringify(k) + ":" + write(v[k])).join(",") + "}"
      : JSON.stringify(v);
    return write(safe);
  }

  // ---------- findings ----------
  // { severity, code, path, message }, plus `index` (its place in the file, from 0) and `entry` (its key, once it has a valid one)
  // for a finding inside an entry. `path` is a JSON Pointer inside the entry, or inside the file when there is no `index`.
  function collector() {
    const lists = { error: [], warning: [] }, more = { error: false, warning: false };
    function add(severity, code, path, message, where = {}) {
      if (lists[severity].length >= LIMITS.findings) { more[severity] = true; return; }
      lists[severity].push({ severity, code, path, message, ...where });
    }
    const all = () => ["error", "warning"].flatMap(s => more[s]
      ? [...lists[s], { severity: s, code: "MORE_FINDINGS", path: "", message: `Only the first ${LIMITS.findings} ${s === "error" ? "errors" : "warnings"} are listed.` }] : lists[s]);
    return { add, all, failed: () => lists.error.length > 0 };
  }
  // where a finding is, counted from the top of the file
  const filePath = f => Number.isInteger(f.index) ? `/entries/${f.index}${f.path}` : f.path;

  // ---------- reading a record ----------
  // Readers for one record. Each reports what is wrong and answers undefined for it; a missing optional field and null are the same.
  function fields(record, say, known) {
    const seen = k => { const v = own(record, k); return v === undefined || v === null ? undefined : v; };
    const wrong = (k, message) => { say.error("BAD_VALUE", [k], message); };
    function get(k, required, ok, message) {
      const v = seen(k);
      if (v === BROKEN) return undefined;
      if (v === undefined) { if (required) say.error("FIELD_MISSING", [k], `"${k}" is missing.`); return undefined; }
      return ok(v) ? v : wrong(k, message);
    }
    const text = (k, max, { required = false, lines = false } = {}) => {
      const v = get(k, required, x => typeof x === "string" && x.trim() !== "" && x.length <= max && !(lines ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(x),
        `"${k}" must be ${lines ? "text" : "one line of text"} of 1 to ${max} characters.`);
      return v === undefined ? undefined : v.trim();
    };
    const web = k => get(k, false, x => typeof x === "string" && x.length <= LIMITS.url && WEB.test(x), `"${k}" must be a web address that starts with https:// or http://.`);
    const rest = () => Object.fromEntries(Object.keys(record).filter(k => !known.includes(k)).map(k => {
      say.warn("UNKNOWN_FIELD", [k], `This version does not know the field ${quote(k)}. It is kept as it is.`); return [k, record[k]];
    }));
    // when and where the file moved: text, kept as written
    const transport = keys => tidy(Object.fromEntries(keys.map(k => [k, text(k, LIMITS.line)])));
    return { get, text, web, rest, transport };
  }
  const tidy = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  // a record, or null after saying what is wrong
  function recordOf(v, say, required, what) {
    if (v === BROKEN) return null;
    if (v === undefined || v === null) { if (required) say.error("FIELD_MISSING", [], `${what} is missing.`); return null; }
    if (isRecord(v)) return v;
    say.error("BAD_VALUE", [], `${what} must be an object, not ${quote(v)}.`); return null;
  }
  // One row that names a collection: { source, versions, required }. A pack and a campaign name one in the same way, but a campaign
  // may leave the versions out (anyVersion): then any will do, and the list is empty. what: how the row is called in a finding.
  // others: the ids named before it. Answers the row, with what was wrong already said, or undefined when it names nothing.
  function sourceRow(v, say, { what, others, self, anyVersion = false }) {
    const d = recordOf(v, say, true, what); if (!d) return undefined;
    const f = fields(d, say, ["source", "versions", "required"]), id = own(d, "source"), label = x => matches(VERSION, x);
    if (id === undefined || id === null) say.error("FIELD_MISSING", ["source"], `${what} has no "source", the id of a collection.`);
    else if (id !== BROKEN && !namespaceOf(id)) say.error(RESERVED.includes(id) ? "RESERVED_ID" : "BAD_ID", ["source"], `${quote(id)} is not the id of a collection.`);
    else if (self !== undefined && id === self) say.error("SELF_DEPENDENCY", ["source"], "A collection cannot depend on itself.");
    else if (others.has(id)) say.error("DUPLICATE_DEPENDENCY", ["source"], `${quote(id)} is named twice. List its versions in one row.`);
    const versions = f.get("versions", !anyVersion, x => label(x) || (Array.isArray(x) && (anyVersion || x.length > 0) && x.length <= LIMITS.versions && x.every(label)), '"versions" must be one exact version label or a list of them. Ranges are not read.');
    const required = f.get("required", false, x => typeof x === "boolean", '"required" must be true or false.');
    return typeof id === "string" ? { source: id, versions: [...new Set([].concat(versions || []))].sort(byText), required: required ?? true, ...f.rest() } : undefined;
  }
  // The collections a campaign names (campaign.json `collections`). Answers { collections, findings }: the rows in their normal form
  // and their own order, without those that have an error. A campaign is never refused for this list.
  function checkCollections(value) {
    const found = collector(), rows = new Map(), whole = packBudget();
    const at = (...base) => ({ error: (code, path, message) => found.add("error", code, pointer(["collections", ...base, ...path]), message),
      warn: (code, path, message) => found.add("warning", code, pointer(["collections", ...base, ...path]), message) });
    if (value === undefined || value === null) return { collections: [], findings: [] };
    if (!Array.isArray(value)) at().error("BAD_VALUE", [], '"collections" must be a list.');
    else if (value.length > LIMITS.collections) at().error("TOO_LARGE", [], `"collections" has ${value.length} rows; ${LIMITS.collections} is the most.`);
    else Array.from(value).forEach((v, i) => {
      let wrong = false;
      const say = at(i), error = (...a) => { wrong = true; say.error(...a); };
      const row = sourceRow(copy(v, [], 2, whole, error), { ...say, error }, { what: "The row", others: rows, anyVersion: true });
      if (row && !wrong) rows.set(row.source, row);
    });
    return { collections: [...rows.values()], findings: found.all() };
  }

  // ---------- the pack ----------
  // Checks a parsed pack file. Answers { pack, findings }: `pack` is a normal copy (see the guide), or null when there is an error.
  // validators: { <kind>: entry => findings }. Each gets its own copy of { key, kind, id, name, ruleset, dmOnly, data } and answers
  // a list of { severity, code, path, message } with the path inside the entry ("/data/actions/0/name").
  // builtIn: true lets a pack claim an id kept for the collections that come with the application. Never for a file someone sends.
  function checkPack(value, { validators = {}, builtIn = false } = {}) {
    for (const k of Object.keys(validators)) if (!KINDS.includes(k) || typeof validators[k] !== "function") throw new TypeError("Invalid validator");
    const found = collector(), answer = pack => ({ pack: found.failed() ? null : pack, findings: found.all() });
    const at = (where, base = []) => ({
      error: (code, path, message) => found.add("error", code, pointer([...base, ...path]), message, where),
      warn: (code, path, message) => found.add("warning", code, pointer([...base, ...path]), message, where),
    });
    const top = at({});
    if (!isRecord(value)) { top.error("FORMAT_UNSUPPORTED", [], "This is not a content pack: a pack is one JSON object."); return answer(null); }
    if (own(value, "format") !== FORMAT) { top.error("FORMAT_UNSUPPORTED", ["format"], `This is not a content pack: its format must be "${FORMAT}".`); return answer(null); }
    if (own(value, "schemaVersion") !== SCHEMA_VERSION) { top.error("VERSION_UNSUPPORTED", ["schemaVersion"], `This version reads packs with schemaVersion ${SCHEMA_VERSION}.`); return answer(null); }

    function listAt(k) {
      const v = own(value, k);
      if (v === undefined || v === null) { if (k === "entries") top.error("FIELD_MISSING", [k], '"entries" is missing.'); return []; }
      if (!Array.isArray(v)) { top.error("BAD_VALUE", [k], `"${k}" must be a list.`); return []; }
      if (v.length > LIMITS.list) { top.error("TOO_LARGE", [k], `"${k}" has ${v.length} rows; ${LIMITS.list} is the most.`); return []; }
      return Array.from(v); // a gap becomes undefined, and is refused like it
    }
    const whole = packBudget();
    const safe = (v, path, say) => copy(v, path, path.length, whole, say.error);

    function license(v, base) {
      const say = at({}, base), l = recordOf(v, say, false, "The license") || {};
      const f = fields(l, say, ["id", "url", "attribution", "redistribution"]);
      const given = f.get("redistribution", false, x => REDISTRIBUTION.includes(x), `"redistribution" must be one of: ${REDISTRIBUTION.join(", ")}.`);
      const out = tidy({ id: f.text("id", LIMITS.line), url: f.web("url"), attribution: f.text("attribution", LIMITS.attribution, { lines: true }), redistribution: given || "unknown" });
      if (out.redistribution === "unknown") say.warn("LICENSE_UNKNOWN", [], "Nothing says whether this may be passed on. It can be used privately, and is left out of anything shared.");
      if (out.redistribution === "with-attribution" && !out.attribution) say.warn("ATTRIBUTION_MISSING", ["attribution"], "The license asks for a credit. Write it here, or this cannot be shared.");
      return { ...out, ...f.rest() };
    }

    // the envelope
    const head = Object.create(null); // no inherited names: "constructor" is reported like any other field
    for (const k of Object.keys(value)) if (!["entries", "assets", "dependencies"].includes(k)) {
      const part = copy({ [k]: value[k] }, [], 0, whole, top.error); if (part !== BROKEN && Object.hasOwn(part, k)) head[k] = part[k];
    }
    const h = fields(head, top, ["format", "schemaVersion", "source", "packVersion", "ruleset", "license", ...TRANSPORT]);
    const ruleset = Rulesets.fromAnySpelling(head.ruleset);
    if (!ruleset && head.ruleset !== BROKEN) top.error("RULESET_UNSUPPORTED", ["ruleset"], `The ruleset must be ${Rulesets.list().map(r => quote(r.id)).join(" or ")}.`);
    const packVersion = h.get("packVersion", true, x => matches(VERSION, x), '"packVersion" must be a label such as 1.0.0: letters, digits, dots, hyphens, plus signs and underscores, at most 40.');

    const sourceSay = at({}, ["source"]), raw = recordOf(head.source, sourceSay, true, "The source");
    let source = {}, namespace = null;
    if (raw) {
      const f = fields(raw, sourceSay, ["id", "author", "sharing", "name", "url", "uid"]);
      const id = own(raw, "id");
      if (id === undefined || id === null) sourceSay.error("FIELD_MISSING", ["id"], "The collection has no id.");
      else if (id !== BROKEN && !isSourceId(id)) sourceSay.error("BAD_ID", ["id"], `${quote(id)} is not an id: use lower-case letters, digits and hyphens, at most ${80 - HOMEBREW.length}.`);
      else if (RESERVED.includes(id) && !(builtIn && BUILT_IN.includes(id))) sourceSay.error("RESERVED_ID", ["id"], `The id ${quote(id)} is kept for the application. Choose another.`);
      else if (id !== BROKEN) namespace = namespaceOf(id);
      const uid = f.get("uid", false, x => matches(UUID, x), '"uid" must be a UUID.');
      source = tidy({ id, author: f.text("author", LIMITS.name), sharing: f.get("sharing", false, x => SHARING.includes(x), `"sharing" must be one of: ${SHARING.join(", ")}.`) || "private",
        name: f.text("name", LIMITS.name), url: f.web("url"), uid: uid && uid.toLowerCase(), ...f.rest() });
    }

    // the collections it needs
    const needs = new Map();
    listAt("dependencies").forEach((v, i) => {
      const row = sourceRow(safe(v, ["dependencies", i], top), at({}, ["dependencies", i]), { what: "The dependency", others: needs, self: namespace ? source.id : undefined });
      if (row) needs.set(row.source, row);
    });

    // the records of its pictures and other files
    const assets = new Map();
    listAt("assets").forEach((v, i) => {
      const base = ["assets", i], say = at({}, base), a = recordOf(safe(v, base, top), say, true, "The asset"); if (!a) return;
      const f = fields(a, say, ["digest", "mime", "bytes", "width", "height", "license", "file"]), whole = (lo, hi) => x => Number.isInteger(x) && x >= lo && x <= hi;
      const digest = f.get("digest", true, isDigest, '"digest" must be sha256: and 64 lower-case hexadecimal digits.');
      if (digest && assets.has(digest)) say.error("DUPLICATE_ASSET", ["digest"], "This file is already listed. One record is enough.");
      const mime = f.get("mime", true, x => matches(MIME, x), '"mime" must be a type such as image/png.');
      const picture = !!mime && mime.startsWith("image/"), side = k => f.get(k, picture, whole(1, 65535), `"${k}" must be a whole number of pixels.`);
      const row = tidy({ digest, mime, bytes: f.get("bytes", true, whole(1, Number.MAX_SAFE_INTEGER), '"bytes" must be the size of the file as a whole number.'),
        width: side("width"), height: side("height"), license: license(own(a, "license"), [...base, "license"]), ...f.transport(["file"]), ...f.rest() });
      if (digest) assets.set(digest, row);
    });

    // the entries
    const entries = new Map();
    listAt("entries").forEach((v, index) => {
      const known = namespace && isRecord(v) && isSlug(own(v, "id"), LIMITS.localId) && KINDS.includes(publicKind(own(v, "kind")));
      const key = known ? formatKey({ namespace, kind: v.kind, id: v.id }) : null, where = { index, ...(key ? { entry: key } : {}) }, say = at(where);
      const budget = { values: LIMITS.entryValues, text: whole.text, at: [], message: `The entry is too large: it may hold ${LIMITS.entryValues} values, and the whole pack ${LIMITS.packText} characters.` };
      if (whole.values <= 0 || whole.text < 0) { copy(null, [], 0, whole, top.error); return; }
      let dirty = false;
      const e = recordOf(copy(v, [], 2, budget, (...a) => { dirty = true; say.error(...a); }), say, true, "The entry");
      whole.values -= LIMITS.entryValues - budget.values; whole.text = budget.text;
      if (!e) return;
      const f = fields(e, say, ["kind", "id", "name", "dmOnly", "data"]), id = own(e, "id"), kind = publicKind(own(e, "kind"));
      const idOk = isSlug(id, LIMITS.localId), kindOk = KINDS.includes(kind);
      if (kind === undefined || kind === null) say.error("FIELD_MISSING", ["kind"], "The entry does not say what kind it is.");
      else if (kind !== BROKEN && !kindOk) say.error("KIND_UNKNOWN", ["kind"], `${quote(kind)} is not a kind a pack can hold. The kinds are: ${KINDS.join(", ")}.`);
      if (id === undefined || id === null) say.error("FIELD_MISSING", ["id"], "The entry has no id.");
      else if (id !== BROKEN && !idOk) say.error("BAD_ID", ["id"], `${quote(id)} is not an id: use lower-case letters, digits and hyphens, at most ${LIMITS.localId}.`);
      const name = f.text("name", LIMITS.name, { required: true }), dmOnly = f.get("dmOnly", false, x => typeof x === "boolean", '"dmOnly" must be true or false.');
      const data = f.get("data", true, isRecord, '"data" must be an object.');
      const row = tidy({ kind, id, name, dmOnly: dmOnly || undefined, data, ...f.rest() });
      if (!idOk || !kindOk) return;
      const place = kind + ":" + id;
      if (entries.has(place)) { say.error("DUPLICATE_ENTRY", ["id"], `Entry ${entries.get(place).index + 1} is already the ${kind} ${quote(id)}.`); return; }
      entries.set(place, { index, row });
      if (key && name && data && ruleset && !dirty && Object.hasOwn(validators, kind)) joined(validators[kind], { key, kind, id, name, ruleset: ruleset.id, dmOnly: !!dmOnly, data }, where);
    });
    // A validator's own findings. One that throws, or answers something else, is a fault in the program: its text is not passed on.
    function joined(validator, entry, where) {
      let rows = null;
      try { rows = validator(structuredClone(entry)); } catch {}
      const good = r => isRecord(r) && (r.severity === "error" || r.severity === "warning") && matches(/^[A-Z][A-Z0-9_]{1,39}$/, r.code)
        && typeof r.message === "string" && matches(/^(\/([^~/]|~[01])*)*$/, r.path) && r.path.length <= 1000;
      if (!Array.isArray(rows) || !rows.every(good)) found.add("error", "VALIDATOR_FAILED", "", "This entry could not be checked. That is a fault in the application, not in the pack.", where);
      else for (const r of rows) found.add(r.severity, r.code, r.path, r.message.slice(0, LIMITS.message), where);
    }

    const pack = { format: FORMAT, schemaVersion: SCHEMA_VERSION, source, packVersion, ruleset: ruleset && ruleset.id,
      license: head.license === BROKEN ? undefined : license(head.license, ["license"]), ...h.transport(TRANSPORT), ...h.rest(),
      // each row has its own identity, so the order it was written in says nothing: sorted, the same collection is the same text
      dependencies: sorted(needs), assets: sorted(assets), entries: sorted(entries).map(x => x.row) };
    return answer(pack);
  }
  const sorted = map => [...map.keys()].sort(byText).map(k => map.get(k));

  // ---------- licenses and releases ----------
  // Whether a licence record lets the thing go into something shared. Silence is not permission.
  const mayRedistribute = license => isRecord(license) && (license.redistribution === "allowed"
    || (license.redistribution === "with-attribution" && typeof license.attribution === "string" && license.attribution.trim() !== ""));

  // "sha256:<hex>" of a file's bytes, or of a text as UTF-8
  function digestOf(bytes) {
    if (!sha256) throw new Error("Digests are made on the server");
    return "sha256:" + sha256(bytes);
  }
  // The digest of a pack: of the canonical JSON of its normal form without the transport fields. Any spelling of the same pack gives
  // the same digest. A pack with an error has none (a TypeError).
  function packDigest(value, { builtIn = false } = {}) {
    const { pack } = checkPack(value, { builtIn });
    if (!pack) throw new TypeError("A pack with errors has no digest");
    for (const k of TRANSPORT) delete pack[k];
    for (const a of pack.assets) delete a.file;
    return digestOf(canonicalJson(pack));
  }
  // The id of a release: "rel_" and 32 hexadecimal digits. sourceKey is the server's own key of the collection, so the same pack from
  // two creators is two releases. Either spelling of the ruleset gives the same id.
  function releaseId(sourceKey, ruleset, digest) {
    const rules = Rulesets.fromAnySpelling(ruleset);
    if (typeof sourceKey !== "string" || !sourceKey || sourceKey.length > LIMITS.line || !rules || !isDigest(digest)) throw new TypeError("A release needs a source key, a known ruleset and a digest");
    return "rel_" + digestOf(canonicalJson([sourceKey, rules.id, digest])).slice(7, 39);
  }

  return Object.freeze({ FORMAT, SCHEMA_VERSION, KINDS, RESERVED, BUILT_IN, SHARING, REDISTRIBUTION, TRANSPORT, LIMITS, CODES,
    publicKind, engineKind, namespaceOf, parseKey, formatKey, parsePin, formatPin, isDigest, pointer, filePath, canonicalJson,
    checkPack, checkCollections, mayRedistribute, digestOf, packDigest, releaseId });
});
