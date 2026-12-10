// Run from repository root: node --test --test-concurrency=1 app/tests/security/*.test.js
// Upload security: what a screen may store on the server and how it is sent back. Maps are the DM's only and must be whole
// pictures of a sensible size; token pictures may come from any screen, are kept to a size and a count, and are only ever sent
// back as a picture; a saved game is imported only by the DM; no name a request gives can place a file outside its folder.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { assuranceServer, PNG } = require("../performance/assurance-kit.js");

// a whole PNG of any size: one IDAT holding (compressed) zero rows
function png(width, height, after = Buffer.alloc(0)) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4), sum = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type, "ascii"), data]); len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(td)); return Buffer.concat([len, td, sum]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 0;
  const rows = zlib.deflateSync(Buffer.alloc(Math.min(height, 64) * (width + 1)));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", rows), chunk("IEND", Buffer.alloc(0)), after]);
}
const HTML = Buffer.from("<!doctype html><html><body><script>document.title='ran'</script></body></html>");
const SVG = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");

async function setup(t, env) {
  const s = await assuranceServer(t, { env });
  const dm = await s.screen("dm", "Test DM");
  s.mapUpload = (body, name = "Upload", headers = { "x-connection": dm.id }) => fetch(s.base + "/api/map-upload", { method: "POST", headers: { ...headers, "x-map-name": name }, body });
  s.tokenUpload = (body, type = "image/png", name = "Token") => fetch(s.base + "/api/upload", { method: "POST", headers: { ...(type ? { "Content-Type": type } : {}), "X-Name": name }, body });
  s.dmScreen = dm;
  return s;
}

test("upload security: only the DM may upload a map, and only a whole picture of a sensible size", { timeout: 60000 }, async t => {
  const s = await setup(t);
  const good = png(64, 64);
  // not the DM: no connection, a player's connection, a made-up connection, the old headers with a name nobody is connected as
  const player = await s.screen("player", "Player One");
  for (const headers of [{}, { "x-connection": player.id }, { "x-connection": "not-a-connection" }, { "x-role": "dm", "x-name": "Nobody" }])
    assert.equal((await s.mapUpload(good, "Upload", headers)).status, 403, JSON.stringify(headers));
  const refused = {
    html: HTML, svg: SVG, empty: Buffer.alloc(0), "png header only": good.subarray(0, 33), "png without its end": good.subarray(0, good.length - 12),
    "png with html after its end": png(64, 64, HTML), "jpeg header only": Buffer.from([255, 216, 255, 224, 0, 16]), "gif": Buffer.from("GIF89a\u0001\u0000\u0001\u0000\u0000\u0000\u0000;"),
    "17000 px wide": png(17000, 10), "9000 x 9000 (81 megapixels)": png(9000, 9000),
  };
  for (const [what, body] of Object.entries(refused)) {
    const r = await s.mapUpload(body);
    assert.equal(r.status, 400, what + " -> " + r.status + " " + await r.text());
  }
  // over 20 MB: refused in words before it is stored
  const big = await s.mapUpload(Buffer.alloc(20e6 + 1));
  assert.equal(big.status, 413);
  // a name that tries to leave the folder or carry markup is made harmless
  const r = await s.mapUpload(good, "../../<script>alert(1)</script>\\..\\state");
  assert.equal(r.status, 200, await r.clone().text());
  const map = await r.json();
  assert.match(decodeURIComponent(map.url), /^\/map-uploads\/[0-9a-f]{24}-[\w -]+\.png$/);
  assert.doesNotMatch(decodeURIComponent(map.url), /\.\.|<|>|\\/);
  const files = fs.readdirSync(path.join(s.data, "map-uploads"));
  assert.equal(files.length, 1, "only the good map was stored: " + files);
  const served = await fetch(s.base + map.url);
  assert.equal(served.headers.get("content-type"), "image/png");
  assert.equal(served.headers.get("x-content-type-options"), "nosniff");
});

test("upload security: a token picture is kept to its size and count and is only ever sent back as a picture", { timeout: 60000 }, async t => {
  const s = await setup(t, { UPLOAD_COUNT_LIMIT: "5" });
  for (const [type, body] of [[null, PNG], ["text/html", HTML], ["image/svg+xml", SVG], ["application/octet-stream", PNG], ["image/png", Buffer.alloc(0)]]) {
    const r = await s.tokenUpload(body, type);
    assert.equal(r.status, 400, type + " -> " + r.status);
  }
  assert.equal((await s.tokenUpload(Buffer.alloc(5e6 + 1))).status, 413);
  // the name cannot leave the folder or carry markup
  const r = await s.tokenUpload(PNG, "image/png", "../../<img src=x onerror=alert(1)>\\..\\state");
  assert.equal(r.status, 200);
  const made = await r.json();
  assert.match(decodeURIComponent(made.url), /^\/uploads\/[0-9a-f]{6}-[\w -]+\.png$/);
  assert.doesNotMatch(decodeURIComponent(made.url) + made.name, /\.\.|<|>|\\/);
  // a picture is sent back as the picture type its name was given from the allowed list, never as a page or a script
  for (const type of ["image/png", "image/jpeg", "image/webp", "image/gif"]) {
    const up = await (await s.tokenUpload(PNG, type, "Kind")).json();
    const back = await fetch(s.base + up.url);
    assert.match(back.headers.get("content-type"), /^image\/(png|jpeg|webp|gif)$/);
  }
  // the count limit (5 here) holds, and nothing refused was stored
  const full = await s.tokenUpload(PNG);
  assert.equal(full.status, 507);
  assert.equal(fs.readdirSync(path.join(s.data, "uploads")).length, 5);
});

// Finding S1 (docs/system-acceptance-plan.md): a token picture is taken on its Content-Type alone (and that is matched
// anywhere in the header: "text/plain; image/png" passes). Any bytes, a page among
// them, are stored and sent back from the game's own address as image/png, without X-Content-Type-Options: nosniff (which the
// map pictures have). Browsers today do not run a page sent as image/png, so this is a hardening item, not a hole; this test
// passes once the server checks the bytes or sends nosniff.
test("upload security: a token picture must really be a picture, or be sent with nosniff", { todo: "finding S1: token pictures are not checked and are sent without nosniff" }, async t => {
  const s = await setup(t);
  const r = await s.tokenUpload(HTML, "image/png", "Page");
  if (r.status === 400) return; // checked: refused
  const back = await fetch(s.base + (await r.json()).url);
  assert.equal(back.headers.get("x-content-type-options"), "nosniff");
});

test("upload security: only the DM may list, import, download or restore a saved game, and an import is checked", { timeout: 60000 }, async t => {
  const s = await setup(t);
  const player = await s.screen("player", "Player One");
  for (const headers of [{}, { "x-connection": player.id }]) {
    assert.equal((await fetch(s.base + "/api/v1/game/backups", { headers })).status, 403);
    assert.equal((await fetch(s.base + "/api/v1/game/backups", { method: "POST", headers })).status, 403);
    assert.equal((await fetch(s.base + "/api/v1/game/backups/import", { method: "POST", headers, body: "{}" })).status, 403);
    assert.equal((await fetch(s.base + "/api/v1/game/backups/game-x/restore", { method: "POST", headers })).status, 403);
    assert.equal((await fetch(s.base + "/api/v1/game/state", { headers })).status, 403);
  }
  const dm = { "x-connection": s.dmScreen.id };
  const imp = body => fetch(s.base + "/api/v1/game/backups/import", { method: "POST", headers: dm, body });
  for (const body of ["", "not json", "[]", "null", "{\"__proto__\":{\"dm\":true}}", JSON.stringify({ sheets: "x", tokens: 5 })]) {
    const r = await imp(body);
    assert.ok([400, 201].includes(r.status), JSON.stringify(body) + " -> " + r.status);
    if (r.status === 201) assert.equal(({}).dm, undefined, "nothing reached Object.prototype");
  }
  // refused from its Content-Length before it is read: the answer is 413, or the connection is closed while the file is still being sent
  const tooBig = await imp(Buffer.alloc(10e6 + 1, 32)).then(r => r.status, e => e.cause && e.cause.code);
  assert.ok([413, "ECONNRESET", "EPIPE"].includes(tooBig), String(tooBig));
  // a backup id that tries to leave the folder
  for (const id of ["..%2fstate", "..%2f..%2fsecret", "game-..", ".hidden", "%2e%2e"]) {
    const r = await fetch(s.base + "/api/v1/game/backups/" + id, { headers: dm });
    assert.ok([400, 404].includes(r.status), id + " -> " + r.status);
  }
  assert.ok(s.alive(), s.output);
});
