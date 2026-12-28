// What kind of file somebody sent to the Workshop, told from its bytes and never from its name (docs/workshop.md). Pure: no files, no
// network. It runs in a worker (import-worker.js), since a large or hostile file must not hold up the table.
"use strict";

const LIMITS = Object.freeze({ depth: 32, headerChars: 4000 });
const HOMEBREW = "diabolic-vtt-homebrew", MAP_SETUP = "diabolic-vtt-map-setup";

const finding = (severity, code, message, more = {}) => ({ severity, code, path: "", message, ...more });
const answer = (family, ...findings) => ({ family, findings });
const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);

// How deep the lists and objects of a JSON text go, without reading it into memory first; stops once past the limit.
function depthOf(text, limit) {
  let depth = 0, most = 0, quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (quoted) { if (c === 92) i++; else if (c === 34) quoted = false; }
    else if (c === 34) quoted = true;
    else if (c === 123 || c === 91) { if (++depth > most) most = depth; if (most > limit) return most; }
    else if (c === 125 || c === 93) depth--;
  }
  return most;
}

function inspectJson(text) {
  if (depthOf(text, LIMITS.depth) > LIMITS.depth) return answer("unknown", finding("error", "LIMIT_EXCEEDED", `The file nests more than ${LIMITS.depth} levels deep.`));
  let v;
  try { v = JSON.parse(text); } catch (e) { return answer("unknown", finding("error", "BAD_JSON", "This is not a complete JSON file: " + String(e.message).slice(0, 160))); }
  if (!isObject(v)) return answer("unknown", finding("error", "FORMAT_UNSUPPORTED", "A homebrew file is one JSON object with a format and entries."));
  if (v.format === HOMEBREW) {
    if (!Number.isInteger(v.schemaVersion) || v.schemaVersion < 1) return answer("homebrew-json", finding("error", "BAD_SCHEMA_VERSION", "The file does not say which schemaVersion it is.", { path: "/schemaVersion" }));
    if (v.schemaVersion > 1) return answer("homebrew-json", finding("error", "SCHEMA_TOO_NEW", `This file is schemaVersion ${v.schemaVersion}; this server reads version 1. Update the server to use it.`, { path: "/schemaVersion" }));
    return answer("homebrew-json");
  }
  if (v.format === MAP_SETUP) return answer("map-setup", finding("error", "WRONG_IMPORT", "This is a file of room setups. Load it in the Map tab, under Room setups."));
  if (v.format !== undefined) return answer("unknown", finding("error", "FORMAT_UNSUPPORTED", "The file names a format this server does not know.", { path: "/format" }));
  if (Array.isArray(v.tokens) && Array.isArray(v.sheets)) return answer("saved-game", finding("error", "WRONG_IMPORT", "This is a saved game. Import it with the saved-game backups."));
  if (Number.isInteger(v.version) && Array.isArray(v.entries)) return answer("campaign-rules", finding("error", "WRONG_IMPORT", "This is a campaign's own rules file. It belongs in the campaign as content/rules-catalog.json."));
  return answer("unknown", finding("error", "FORMAT_UNSUPPORTED", "This JSON file is not a homebrew file: it has no format."));
}

// { family, findings }. A family this server cannot take has an error that says why or where the file belongs.
function inspect(bytes) {
  if (!bytes.length) return answer("unknown", finding("error", "EMPTY_FILE", "The file is empty."));
  if (bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b && [3, 5, 7].includes(bytes[2]))
    return answer("zip", finding("error", "WRONG_IMPORT", "This is a ZIP file. If it is a campaign, import it on the DM dashboard. ZIP files of homebrew cannot be read yet."));
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return answer("unknown", finding("error", "BAD_TEXT", "The file is not UTF-8 text. In a spreadsheet program, save it as CSV UTF-8.")); }
  if (text.includes("\0")) return answer("unknown", finding("error", "BAD_TEXT", "The file holds characters no text file has."));
  if (/^\s*[{[]/.test(text)) return inspectJson(text);
  const start = text.trimStart().slice(0, LIMITS.headerChars), header = start.split(/\r?\n/, 1)[0];
  if (/[,;\t]/.test(header) && /(^|[,;\t"\s])(name|label|title|item|spell)($|[,;\t"\s])/i.test(header)) return answer("csv");
  return answer("unknown", finding("error", "FORMAT_UNSUPPORTED", "This is neither a JSON homebrew file nor a CSV table whose first row names its columns, one of them \"name\"."));
}

module.exports = { inspect, depthOf, LIMITS };
