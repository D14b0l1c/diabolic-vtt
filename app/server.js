// Diabolic VTT v0.1 - a tiny self-hosted virtual tabletop.
// No dependencies: Node's http server, Server-Sent Events for live sync, JSON file for state.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const CONTENT = path.resolve(process.env.CONTENT_DIR || "/content"); // campaign pack (read-only)
const DATA = path.resolve(process.env.DATA_DIR || "/data");          // live game state (volume)
const CLIENT = path.join(__dirname, "client");
const TITLE = process.env.GAME_TITLE || "Diabolic VTT";
const UPLOADS = path.join(DATA, "uploads");
const STATE_FILE = path.join(DATA, "state.json");
fs.mkdirSync(UPLOADS, { recursive: true });

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".svg": "image/svg+xml", ".json": "application/json" };
const IMG = /\.(png|jpe?g|webp|gif)$/i;

// ---------- catalog: maps and tokens found in the campaign pack ----------
function listImages(dir) {
  const full = path.join(CONTENT, dir);
  try { return fs.readdirSync(full).filter(f => IMG.test(f)).map(f => ({ file: f, url: "/content/" + encodeURI(dir + "/" + f) })); }
  catch { return []; }
}
function catalog() {
  const maps = listImages("Lairs/images").filter(i => / map\./i.test(i.file))
    .map(i => ({ name: i.file.replace(/ map\.\w+$/i, ""), url: i.url }));
  const tokens = [];
  for (const [dir, kind] of [["Monsters/images", "monster"], ["NPCs/images", "npc"], ["Villain/images", "villain"]])
    for (const i of listImages(dir).filter(i => / token\./i.test(i.file)))
      tokens.push({ name: i.file.replace(/ token\.\w+$/i, ""), url: i.url, kind });
  const uploads = fs.readdirSync(UPLOADS).filter(f => IMG.test(f))
    .map(f => ({ name: f.replace(/^\w+-/, "").replace(IMG, ""), url: "/uploads/" + encodeURIComponent(f), kind: "player" }));
  const cover = listImages("Handouts").find(i => /cover/i.test(i.file));
  return { title: TITLE, maps, tokens: tokens.concat(uploads), cover: cover && cover.url };
}

// ---------- state ----------
let state = { map: null, tokens: [], chat: [], sheets: [] };
try { state = Object.assign(state, JSON.parse(fs.readFileSync(STATE_FILE, "utf8"))); } catch {}
if (!state.map) { const m = catalog().maps[0]; state.map = m ? m.url : null; }
let saveTimer = null;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(() => fs.writeFile(STATE_FILE, JSON.stringify(state), () => {}), 300); }

const clients = new Set();
function broadcast(msg) { const s = `data: ${JSON.stringify(msg)}\n\n`; for (const c of clients) c.write(s); }
function chat(entry) { entry.t = Date.now(); state.chat.push(entry); state.chat = state.chat.slice(-200); broadcast({ type: "chat", entry }); }

function roll(expr, adv) {
  const e = String(expr).replace(/\s/g, "").toLowerCase();
  if (!/^[+-]?(\d{0,2}d\d{1,3}|\d{1,3})([+-](\d{0,2}d\d{1,3}|\d{1,3}))*$/.test(e)) return null;
  let dice = [], total = 0, count = 0, d20s = 0, nat = null, dropped = null; const parts = [];
  for (const m of e.matchAll(/([+-]?)(?:(\d{0,2})d(\d{1,3})|(\d{1,3}))/g)) {
    const sign = m[1] === "-" ? -1 : 1;
    if (m[3]) {
      const n = Math.max(1, Number(m[2] || 1)), sides = Math.max(2, Number(m[3]));
      if ((count += n) > 50) return null;
      for (let i = 0; i < n; i++) {
        let v = crypto.randomInt(1, sides + 1);
        if (sides === 20 && n === 1 && adv && dropped === null) {
          const w = crypto.randomInt(1, 21), keep = adv === "adv" ? Math.max(v, w) : Math.min(v, w);
          dropped = v === keep ? w : v; v = keep;
        }
        if (sides === 20) { d20s++; nat = v; }
        dice.push(v); total += sign * v;
      }
      parts.push(`${m[1] || "+"}${n}d${sides}`);
    } else { total += sign * Number(m[4]); parts.push(`${m[1] || "+"}${m[4]}`); }
  }
  return { expr: parts.join("").replace(/^\+/, ""), dice, total, nat: d20s === 1 ? nat : null, dropped, adv: dropped !== null ? adv : null };
}

// ---------- character sheets (2014 5E) ----------
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(Math.max(Math.round(v), lo), hi) : d; };
const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
function cleanSheet(a) {
  const t = (v, n) => String(v ?? "").slice(0, n);
  const s = {
    id: /^[\w-]{6,40}$/.test(a.id) ? a.id : crypto.randomBytes(8).toString("hex"),
    name: t(a.name, 40) || "New hero", cls: t(a.cls, 40), race: t(a.race, 40), level: num(a.level, 1, 20, 1),
    ac: num(a.ac, 0, 40, 10), hp: num(a.hp, -999, 999, 10), hpMax: num(a.hpMax, 1, 999, 10), temp: num(a.temp, 0, 999, 0),
    speed: num(a.speed, 0, 200, 30), hitDice: t(a.hitDice, 40), conditions: t(a.conditions, 200), insp: !!a.insp,
    abil: {}, saves: {}, skills: {}, spellAbil: ["int", "wis", "cha"].includes(a.spellAbil) ? a.spellAbil : "",
    attacks: (Array.isArray(a.attacks) ? a.attacks : []).slice(0, 12).map(x => ({ name: t(x && x.name, 40), hit: num(x && x.hit, -10, 30, 0), dmg: t(x && x.dmg, 40) })),
    death: { s: num(a.death && a.death.s, 0, 3, 0), f: num(a.death && a.death.f, 0, 3, 0) },
    features: t(a.features, 6000), spells: t(a.spells, 6000), inventory: t(a.inventory, 6000), notes: t(a.notes, 6000),
    token: /^\/(uploads|content)\//.test(a.token || "") ? t(a.token, 300) : "",
  };
  for (const k of ABIL) { s.abil[k] = num(a.abil && a.abil[k], 1, 30, 10); s.saves[k] = !!(a.saves && a.saves[k]); }
  for (const [k, v] of Object.entries(a.skills || {}).slice(0, 30)) s.skills[t(k, 20)] = num(v, 0, 2, 0);
  return s;
}

const clean = (s, n = 40) => String(s || "").replace(/[<>]/g, "").slice(0, n);
function act(a) {
  const who = clean(a.who) || "Someone", dm = a.role === "dm";
  switch (a.type) {
    case "map": if (catalog().maps.some(m => m.url === a.url)) { state.map = a.url; state.tokens = state.tokens.filter(t => t.kind === "player"); chat({ sys: true, text: `${who} opened a new map.` }); } break;
    case "add": state.tokens.push({ id: crypto.randomUUID(), url: String(a.url), name: clean(a.name), kind: clean(a.kind, 10),
      owner: who, sheetId: clean(a.sheetId), x: Number(a.x) || 0.5, y: Number(a.y) || 0.5, size: Number(a.size) || 1, hidden: !!a.hidden }); break;
    case "move": { const t = state.tokens.find(t => t.id === a.id); if (t) { t.x = Math.min(Math.max(+a.x, 0), 1); t.y = Math.min(Math.max(+a.y, 0), 1); } break; }
    case "update": { const t = state.tokens.find(t => t.id === a.id); if (t) { if ("size" in a) t.size = Math.min(Math.max(+a.size, 0.5), 6); if ("hidden" in a) t.hidden = !!a.hidden; } break; }
    case "remove": state.tokens = state.tokens.filter(t => t.id !== a.id); break;
    case "chat": if (clean(a.text, 500)) chat({ who, text: clean(a.text, 500) }); return;
    case "roll": { const r = roll(a.expr, ["adv", "dis"].includes(a.adv) ? a.adv : null); if (r) chat({ who, roll: r, label: clean(a.label, 60) }); return; }
    case "sheet": {
      const s = cleanSheet(a.sheet || {}), i = state.sheets.findIndex(x => x.id === s.id);
      if (i < 0) { s.owner = who; state.sheets.push(s); chat({ sys: true, text: `${who} created a character sheet.` }); }
      else { if (!dm && state.sheets[i].owner !== who) return; s.owner = state.sheets[i].owner; state.sheets[i] = s; }
      break;
    }
    case "sheetDelete": {
      const x = state.sheets.find(x => x.id === a.id);
      if (!x || (!dm && x.owner !== who)) return;
      state.sheets = state.sheets.filter(y => y !== x); state.tokens = state.tokens.filter(t => t.sheetId !== x.id); break;
    }
    case "levelUp": {
      if (!dm || !state.sheets.length) return;
      state.sheets.forEach(x => x.level = Math.min(20, x.level + 1));
      chat({ sys: true, text: `The Essence surges through the party: every hero gains a level!` }); break;
    }
    default: return;
  }
  save(); broadcast({ type: "state", state: { map: state.map, tokens: state.tokens, sheets: state.sheets } });
}

// ---------- http ----------
function sendFile(res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Content-Length": st.size, "Cache-Control": "max-age=300" });
    fs.createReadStream(file).pipe(res);
  });
}
function safeJoin(root, rel) { const p = path.resolve(root, "." + path.sep + rel); return p.startsWith(root + path.sep) ? p : null; }
function body(req, limit, cb) {
  const parts = []; let size = 0;
  req.on("data", d => { size += d.length; if (size > limit) req.destroy(); else parts.push(d); });
  req.on("end", () => cb(Buffer.concat(parts)));
}

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const p = decodeURIComponent(url.pathname);
  if (p === "/api/events") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    res.write(`data: ${JSON.stringify({ type: "hello", catalog: catalog(), state })}\n\n`);
    clients.add(res); req.on("close", () => clients.delete(res)); return;
  }
  if (p === "/api/catalog") { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(catalog())); }
  if (p === "/api/action" && req.method === "POST") return body(req, 1e5, b => {
    try { act(JSON.parse(b)); res.writeHead(204); } catch { res.writeHead(400); } res.end();
  });
  if (p === "/api/upload" && req.method === "POST") return body(req, 5e6, b => {
    const ext = (req.headers["content-type"] || "").match(/image\/(png|jpeg|webp|gif)/);
    if (!ext || !b.length) { res.writeHead(400); return res.end("PNG, JPG, WEBP or GIF up to 5 MB"); }
    const name = clean(req.headers["x-name"], 30).replace(/[^\w -]/g, "") || "token";
    const f = `${crypto.randomBytes(3).toString("hex")}-${name}.${ext[1] === "jpeg" ? "jpg" : ext[1]}`;
    fs.writeFileSync(path.join(UPLOADS, f), b);
    res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ url: "/uploads/" + encodeURIComponent(f), name }));
    broadcast({ type: "catalog", catalog: catalog() });
  });
  if (p.startsWith("/content/")) { const f = safeJoin(CONTENT, p.slice(9)); return f ? sendFile(res, f) : (res.writeHead(403), res.end()); }
  if (p.startsWith("/uploads/")) { const f = safeJoin(UPLOADS, p.slice(9)); return f ? sendFile(res, f) : (res.writeHead(403), res.end()); }
  const f = safeJoin(CLIENT, p === "/" ? "index.html" : p.slice(1));
  return f ? sendFile(res, f) : (res.writeHead(403), res.end());
}).listen(PORT, () => console.log(`${TITLE} on :${PORT} (content ${CONTENT})`));
setInterval(() => broadcast({ type: "ping" }), 25000);
