// Run from repository root: node --test app/tests/winter-bosses-reach.test.js
// The five guardians, the Mother of Winter and the Forsaken Claus of Winter Wonderland, on a running server with the pack as
// its content: each of them has something to do against a hero it can see, one, two and six squares away. Beside the hero or
// two squares off it attacks or uses a power; from six squares it attacks, uses a power or comes closer. It never stands
// still saying it cannot reach anyone. And the case that was found in play: the hero stands by the lectern of the Hall of
// Silent Bells, the guardian comes up on the other side of it, and strikes over it.
// Skipped when the pack is not in this checkout.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { server, fetchTimed: fetch, START_GAME_MS } = require("./server-test-kit.js");

const pack = path.join(__dirname, "..", "..", "campaigns", "winter-wonderland");
const skip = !fs.existsSync(path.join(pack, "content", "monster-profiles")) && "the Winter Wonderland pack is not in this checkout";
const BOSSES = ["Vaeloria, the Silent Song", "Ignarok, the Black Hearth", "Gildrath, the Hoarder", "Crysalith, the Heartless", "Astravex, the Hope Eater", "The Mother of Winter", "The Forsaken Claus"];
const settle = (ms = 120) => new Promise(r => setTimeout(r, ms));
// what a turn that did nothing says; any other answer is an attack or a power and what came of it
const STUCK = /cannot reach anyone|cannot get to anyone|no hero is standing|cannot bring itself|circles, waiting|cannot act|does not attack/, CLOSER = /moves closer/;
const acted = did => !!did && !STUCK.test(did) && !CLOSER.test(did);

// the walls of a map that stop a look, as [[x1, y1, x2, y2]] in parts of the picture
function solidWalls(mapUrl) {
  const dir = path.join(pack, "content", "map-configs");
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json"))) {
    const c = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    if (c.map === mapUrl && c.vision) return (c.vision.walls || []).filter(w => w.blocksSight !== false).map(w => [w.a.x, w.a.y, w.b.x, w.b.y]);
  }
  return [];
}
const crosses = (p, q, [x1, y1, x2, y2]) => {
  const side = (ax, ay, bx, by, cx, cy) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  return side(p.x, p.y, q.x, q.y, x1, y1) !== side(p.x, p.y, q.x, q.y, x2, y2) && side(x1, y1, x2, y2, p.x, p.y) !== side(x1, y1, x2, y2, q.x, q.y);
};

test("every guardian and both final foes act against a hero one, two and six squares away", { skip, timeout: 900000 }, async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vtt-reach-")), data = path.join(root, "data"); fs.mkdirSync(data);
  const s = server(t, { root, data, content: pack, lifeMs: 600000 }); // seven fights: a server may live longer on a busy machine
  await s.start();
  const [campaign] = await (await fetch(s.base + "/api/library/campaigns")).json();
  const made = await fetch(s.base + "/api/games", { timeoutMs: START_GAME_MS, method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign: campaign.ref, name: "Reach" }) });
  assert.equal(made.status, 201, await made.clone().text());
  const key = "&gamekey=" + encodeURIComponent((await made.json()).dmKey);
  const dm = await s.connect(s.base + "/api/events?role=dm&name=DM" + key, (res, done) => {
    const sc = { messages: [] }; let rest = ""; res.setEncoding("utf8");
    res.on("data", chunk => {
      rest += chunk;
      for (let i; (i = rest.indexOf("\n\n")) >= 0; rest = rest.slice(i + 2)) {
        const line = rest.slice(0, i); if (!line.startsWith("data: ")) continue;
        const m = JSON.parse(line.slice(6)); if (m.type === "ping") continue;
        sc.messages.push(m); if (m.type === "hello") { sc.hello = m; sc.id = m.you.connection; done(sc); }
      }
    });
    sc.state = () => sc.messages.filter(m => m.type === "state" || m.type === "hello").at(-1).state;
  });
  const act = async a => {
    const r = await fetch(s.base + "/api/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": dm.id }, body: JSON.stringify({ who: "DM", role: "dm", connection: dm.id, ...a }) });
    const text = await r.text();
    assert.ok(r.status === 200 || r.status === 204, `${a.type}: ${r.status} ${text}`);
    try { return JSON.parse(text); } catch { return {}; }
  };
  const token = id => dm.state().tokens.find(k => k.id === id), hero = () => dm.state().tokens.find(k => k.sheetId === "hero-reach");
  await act({ type: "sheet", owner: "Player One", sheet: { id: "hero-reach", name: "Reach Hero", cls: "Fighter", level: 1, hp: 5000, hpMax: 5000, ac: 10, speed: 30, abil: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 } } });
  await settle(300);
  // the boss's turn in a fresh fight with the hero put at (x, y); more: that many further turns of it; answers what it did each time
  const turns = async (boss, x, y, more = 0) => {
    const map = boss.map;
    await act({ type: "initEnd", map });
    await act({ type: "move", id: boss.id, x: boss.x, y: boss.y });
    await act({ type: "move", id: hero().id, x, y });
    await act({ type: "initRoll", map });
    await settle();
    const did = [];
    for (let n = 0; n <= more; n++) {
      for (let i = 0; i < 12; i++) { const it = dm.state().init[map]; if (it.order[it.turn].tokenId === boss.id) break; await act({ type: "initNext", map }); await settle(60); }
      did.push(String((await act({ type: "monsterGo", map })).message || ""));
      await settle();
      if (n < more) { await act({ type: "initNext", map }); await settle(60); }
    }
    await act({ type: "initEnd", map });
    return did;
  };
  const first = new Map(BOSSES.map(name => [name, { ...dm.state().tokens.find(k => k.name === name) }])); // where each stands when the game starts
  for (const name of BOSSES) {
    const boss = first.get(name);
    assert.ok(boss.id, name + " is on its map at the start of a game");
    const map = dm.hello.catalog.maps.find(m => m.url === boss.map), cols = dm.state().grid[boss.map] || map.cols, rows = Math.max(1, Math.round(cols * map.height / map.width));
    await act({ type: "room", id: "hero-reach", url: boss.map });
    await settle(250);
    if (token(boss.id).hidden) await act({ type: "update", id: boss.id, hidden: false });
    const walls = solidWalls(boss.map), half = (boss.size || 1) / 2 - 0.5, odd = half % 1; // a creature two squares wide stands on a corner of the grid
    for (const d of [1, 2, 6]) {
      let tried = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (tried >= 2) break;
        const x = boss.x + (dx * (d + half) + (dx ? 0 : odd)) / cols, y = boss.y + (dy * (d + half) + (dy ? 0 : odd)) / rows;
        if (x <= 0 || x >= 1 || y <= 0 || y >= 1 || walls.some(w => crosses(boss, { x, y }, w))) continue; // off the map, or behind a wall it cannot see through
        tried++;
        const [did] = await turns(boss, x, y);
        assert.doesNotMatch(did, STUCK, `${name}, hero ${d} squares away (${dx}, ${dy})`);
        assert.ok(acted(did) || (d === 6 && CLOSER.test(did)), `${name}, hero ${d} squares away (${dx}, ${dy}): it attacks or uses a power, not "${did}"`);
      }
      assert.ok(tried >= 2, `${name}: two open sides at ${d} squares`);
    }
  }
  // the lectern stands just south of the guardian of the Hall: it stops a walk, not a look, and not a swing over it
  const vaeloria = first.get(BOSSES[0]), cols = dm.state().grid[vaeloria.map] || dm.hello.catalog.maps.find(m => m.url === vaeloria.map).cols;
  await act({ type: "room", id: "hero-reach", url: vaeloria.map });
  await settle(250);
  for (const [col, row] of [[12, 14], [11, 13]]) {
    const did = await turns(vaeloria, (col + 0.5) / cols, (row + 0.5) / cols, 2);
    for (const line of did) assert.doesNotMatch(line, STUCK, `the hero by the lectern (${col}, ${row}): ${did.join(" / ")}`);
    assert.ok(did.filter(acted).length >= 2, `the hero by the lectern (${col}, ${row}) is attacked: ${did.join(" / ")}`);
  }
});
