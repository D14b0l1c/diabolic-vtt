"use strict";
// Diabolic VTT - spells that stay on the map, at the table (engine/spell-zones.js holds the rules, engine/spell-areas.js the
// shapes): where each one lies, whom it takes hold of and when, how it moves, what it slows, blocks and hides, and its end.
// The table's own functions are handed in (api), as for engine/play-powers.js.
// state.zones: [{ id, map, spell, name, tokenId (the caster), by (the caster's key in the concentration table), conc (the
//   concentration it lasts with, or null), foe (cast by a monster), dc, abil, dice, type, half, level, rounds, area, at { x, y
//   (picture fractions), z (feet) }, aim (degrees, for a line from the caster), level3, hit { token id: the turn it was last hurt in } }]
const Areas = require("./spell-areas.js");
const Zones = require("./spell-zones.js");

function create(api) {
  const S = () => api.state();
  const all = () => (Array.isArray(S().zones) ? S().zones : []);
  const on = map => all().filter(z => z.map === map && z.area);
  const rule = z => Zones.rule(z.spell) || {};
  const tokenOf = id => S().tokens.find(t => t.id === id) || null;
  const caster = z => tokenOf(z.tokenId);
  const the = z => (/^(wall|call|spike growth|insect plague|black tentacles|spirit guardians|entangle|grease|web|sleet|gust|flaming|stinking|incendiary|blade|wind|moonbeam)/i.test(z.name) ? "the " : "") + z.name;
  const upper = s => api.capital(s);

  // ----- where it lies -----
  const place = z => { const t = z.area.from === "self" ? caster(z) : null; return t && t.map === z.map ? { x: t.x, y: t.y, z: api.height(t) } : z.at; };
  function origin(z, g = api.scale(z.map)) { const p = place(z); return { x: p.x * g.fx, y: p.y * g.fy, z: p.z || 0 }; }
  const toward = (z, o) => { const a = (Number(z.aim) || 0) * Math.PI / 180; return { x: o.x + Math.cos(a) * z.area.size, y: o.y + Math.sin(a) * z.area.size, z: o.z }; };
  const body = (t, g, at = t) => ({ id: "it", x: at.x * g.fx, y: at.y * g.fy, z: api.height(t), size: t.size, tall: api.tall(t) });
  // whether its shape reaches a creature that stands at `at`: walls of the room are not asked here
  function covers(z, t, at = t, area = z.area) {
    if (z.area.from === "self" && t.id === z.tokenId) return false;
    const g = api.scale(z.map), o = origin(z, g), c = body(t, g, at);
    if (rule(z).low && c.z > o.z + 5) return false;
    return Areas.caught(area, { origin: area.kind === "line" ? { ...o, z: o.z + 2.5 } : o, toward: { ...toward(z, o), z: o.z + 2.5 }, creatures: [c] }).length > 0;
  }
  // whether the creature is in it: covered, and no wall of the room between (unless the spell goes round corners)
  const touches = (z, t, at = t, area = z.area) => covers(z, t, at, area) && (z.area.kind === "wall" || api.open(z.map, { ...place(z), level: z.floor }, { x: at.x, y: at.y }, z.area));
  const burns = (z, t, at = t) => { const r = rule(z), g = api.scale(z.map); return !!r.hot && Areas.bySide(z.area, origin(z, g), body(t, g, at), r.hot) && api.open(z.map, { x: at.x, y: at.y, level: z.floor }, nearest(z, at), z.area); };
  // the point of a wall's middle line nearest to a place, a little on that place's side
  function nearest(z, at) {
    const g = api.scale(z.map), line = Areas.wallLine(z.area, origin(z, g)), p = { x: at.x * g.fx, y: at.y * g.fy }; let best = null;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))), q = { x: a.x + dx * u, y: a.y + dy * u }, d = Math.hypot(q.x - p.x, q.y - p.y);
      if (!best || d < best.d) best = { d, q };
    }
    const k = best.d > 1 ? (best.d - 1) / best.d : 0;
    return { x: (p.x + (best.q.x - p.x) * k) / g.fx, y: (p.y + (best.q.y - p.y) * k) / g.fy };
  }
  const enemy = (z, t) => api.isFoe(t) !== !!z.foe;
  const meant = (z, t) => !(z.spare || []).includes(t.id) && (!rule(z).foes || enemy(z, t)) && t.id !== (z.area.from === "self" ? z.tokenId : "");
  // the turn it is now on a map: what happens "for the first time on a turn" happens once under this name. No fight: no turns
  const turnKey = map => { const it = (S().init || {})[map], o = it && !it.waiting && it.order[it.turn]; return o ? it.round + ":" + o.id : ""; };
  const fast = (z, t) => (S().timed || []).some(x => x.tokenId === t.id && x.zone === z.id && (t.conds || []).includes(x.cond));

  // ----- whom it takes hold of -----
  function damage(z, why) {
    const r = rule(z);
    if (!z.dice || (why === "start" && r.retch)) return [];
    const type = why !== "cast" && r.later ? r.later : z.type;
    return [{ type, amount: api.dice(z.dice, `${z.name}: ${type} damage`) }];
  }
  // Everybody in the list meets it at once: one roll of damage, a saving throw for each. why: "cast", "enter", "start", "end",
  // "side" (by the burning side of a wall), "ram". Answers the lines the table was told, as one text.
  function meet(z, tokens, why, o = {}) {
    const r = rule(z), key = turnKey(z.map), list = tokens.filter(t => meant(z, t) && (why === "cast" || why === "ram" || !key || (z.hit || {})[t.id] !== key));
    if (!list.length) return "";
    for (const t of list) z.hit = { ...z.hit, [t.id]: key };
    // one that is held already is squeezed without a saving throw, or simply stays held
    const stuck = r.cond === "restrained" ? list.filter(t => fast(z, t)) : [], rest = list.filter(t => !stuck.includes(t));
    const sure = (r.sure && why !== "cast") || o.sure, parts = o.parts || damage(z, why), lines = [];
    if (r.squeeze && stuck.length) lines.push(hurt(z, stuck, parts, true, {}));
    if (rest.length) lines.push(hurt(z, rest, parts, sure, { cond: sure ? "" : r.cond, retch: r.retch, push: r.push, shakes: r.shakes }));
    return lines.filter(Boolean).join(" ");
  }
  function hurt(z, list, parts, sure, more) {
    const lines = [], foes = list.filter(api.isFoe), heroes = list.filter(t => !api.isFoe(t)), at = place(z);
    for (const m of foes) {
      if (!api.standing(m)) continue;
      api.ready(m);
      const airless = more.retch && (api.shrugs(m, "poisoned") || api.immune(m, "poison"));
      const save = sure || airless ? null : api.save(m, z.abil), made = airless || (!!save && save.made(z.dc)), secret = m.hidden;
      if (save) api.table(m, `${api.spoken(m)} rolls a ${z.abil.toUpperCase()} save: ${save.nat} on the die, ${made ? "made" : "failed"}.`);
      const took = parts.reduce((n, p) => n + api.harm(m, made ? (z.half ? Math.floor(p.amount / 2) : 0) : p.amount, p.type), 0);
      let text = took ? `${upper(the(z))} ${made ? "clips" : "catches"} ${api.spoken(m)} for ${took} damage!` + api.hurtMonster(m, took) : "";
      if (api.standing(m) && !made) {
        if (more.cond && !api.shrugs(m, more.cond) && !(m.conds || []).includes(more.cond)) { bind(z, m, more.cond); text += ` ${upper(api.spoken(m))} is ${more.cond === "prone" ? "knocked off its feet" : "held fast"}!`; }
        if (more.retch) { retched(m); text += ` ${upper(api.spoken(m))} can only cough and gasp this turn.`; }
        if (more.push) { api.push(at, m, more.push); text += ` ${upper(api.spoken(m))} is blown back.`; }
      }
      if (!text) text = parts.length && !made ? `${upper(the(z))} does nothing to ${api.spoken(m)}.` : `${upper(api.spoken(m))} gets through ${the(z)} unharmed.`;
      if (secret) api.note(text); else lines.push(text.trim());
      if (save) api.note(`${m.name} ${z.abil.toUpperCase()} save ${save.total} vs DC ${z.dc}: ${made ? "made" : "failed"}; ${m.hp} of ${m.hpMax} HP.`);
      if (more.shakes) shake(z, m);
    }
    if (lines.length) api.say(lines.map(l => l.trim()).join(" "), z.map);
    if (heroes.length) {
      api.say(`${upper(the(z))}: ${heroes.map(t => t.name).join(", ").replace(/, ([^,]*)$/, " and $1")} ${heroes.length > 1 ? "are" : "is"} in it!`, z.map);
      // (harm that comes without a saving throw leaves nothing to dodge: Evasion does not help against it)
      const caught = { name: z.name, abil: sure ? "" : z.abil, dc: z.dc, half: !sure && z.half, magic: true, dice: parts.length > 0, type: (parts[0] || {}).type, ...(more.cond ? { cond: more.cond, keep: true, rounds: 600, ...(more.cond === "restrained" ? { zone: z.id } : {}) } : {}), ...(more.push ? { push: more.push, from: z.tokenId } : {}), ...(more.retch ? { retch: true, type: "poison", cond: "", source: "poison" } : {}) };
      lines.push(sure ? told(heroes.map(t => api.suffer(t, caught, parts)).join(" "), z.map) : api.blast(z.map, caught, heroes.map(t => t.id), parts));
      if (more.shakes) for (const t of heroes) shake(z, t);
    }
    return lines.filter(Boolean).join(" ");
  }
  const told = (text, map) => { if (text) api.say(text, map); return text; };
  function bind(z, t, cond) { api.condition(t, cond, { rounds: 600, keep: true, abil: z.abil, dc: z.dc, ...(cond === "restrained" ? { zone: z.id } : {}) }); }
  // sleet and wind in the eyes of one that concentrates: a Constitution save against the spell
  function shake(z, t) { if (api.concentrates(t) && !api.steady(t, z.dc)) api.unhold(t, `${z.name} broke it`); }

  // ----- casting it -----
  // o: { token, def, area, aim { x, y, z }, angle, dc, abil, dice, type, half, level, conc, rounds }. Answers what the table is told.
  function lay(o) {
    const r = Zones.rule(o.def.id), map = o.token.map;
    const z = { id: api.id(), map, spell: o.def.id, name: o.def.name, tokenId: o.token.id, by: o.by || null, conc: o.conc || null, foe: api.isFoe(o.token), dc: o.dc || 10, abil: o.abil || "", dice: o.dice || "", type: o.type || "", half: !!o.half, level: o.level || 0, rounds: o.rounds || 10,
      area: o.area || null, at: o.aim ? { x: o.aim.x, y: o.aim.y, z: o.aim.z || 0 } : { x: o.token.x, y: o.token.y, z: api.height(o.token) }, ...(o.spare && o.spare.length ? { spare: o.spare } : {}), ...(o.angle !== undefined ? { aim: o.angle } : {}), ...(o.token.levelId || o.token.level ? { floor: { level: o.token.level, levelId: o.token.levelId } } : {}), hit: {} };
    if (z.area && z.area.kind === "wall") z.area = { ...z.area, clip: z.area.form === "ring" ? undefined : ends(z) };
    drop(all().filter(x => x.tokenId === z.tokenId && x.spell === z.spell));
    S().zones = [...all(), z].slice(-40);
    if (!z.area) return "";
    const lines = [], inIt = r.on.includes("cast") || r.solid ? api.bodies(map).filter(t => touches(z, t)) : [];
    if (r.solid) for (const t of inIt) aside(z, t);
    if (r.on.includes("cast") && inIt.length) lines.push(meet(z, inIt, "cast"));
    return lines.filter(Boolean).join(" ");
  }
  // how far a straight wall gets each way before the room ends
  function ends(z) {
    const g = api.scale(z.map), o = origin(z, g), a = (z.area.turn || 0) * Math.PI / 180, wall = api.walls(z.map, z.floor, true);
    return [-1, 1].map(way => {
      let far = 0;
      for (let d = 2.5; d <= z.area.size / 2 + 1e-6; d += 2.5) {
        const to = { x: (o.x + way * Math.cos(a) * d) / g.fx, y: (o.y + way * Math.sin(a) * d) / g.fy };
        if (to.x < 0 || to.x > 1 || to.y < 0 || to.y > 1 || wall({ x: z.at.x, y: z.at.y }, to)) break;
        far = d;
      }
      return far;
    });
  }
  // one that stands where a solid wall rises is moved to the nearest free place on its own side of it
  function aside(z, t) {
    const g = api.scale(z.map), was = { x: t.x, y: t.y }, wall = api.walls(z.map, z.floor), others = S().tokens.filter(k => k.map === t.map && k !== t && !k.hidden), spots = [];
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (i || j) { const p = { x: was.x + i * 5 / g.fx, y: was.y + j * 5 / g.fy }; if (p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1) spots.push({ ...p, far: Math.hypot(i, j) }); }
    const to = spots.sort((a, b) => a.far - b.far).find(p => !covers(z, t, p) && !wall(was, p) && !others.some(k => Math.max(Math.abs(k.x - p.x) * g.fx, Math.abs(k.y - p.y) * g.fy) < 2.5 * ((k.size || 1) + (t.size || 1)) - 1));
    if (to) { t.x = to.x; t.y = to.y; }
  }

  // ----- turns -----
  // A creature's turn starts or ends. At the start of the caster's own turn its spells first run on (a cloud drifts, time passes).
  function turn(map, o, phase) {
    if (!all().length) return;
    const t = o && S().tokens.find(k => k.id === o.tokenId && k.map === map);
    if (phase === "start" && !(o && o.extra)) for (const z of all().filter(z => o && z.tokenId === o.tokenId)) {
      if (--z.rounds <= 0) { end(z, "its time is up"); continue; }
      if (rule(z).drift && t) drift(z, t);
    }
    if (!t || !alive(t)) return;
    for (const z of on(map)) {
      if (!alive(t)) return;
      const r = rule(z), whole = r.retch ? { ...z.area, size: z.area.size - 5 } : z.area; // (that one has to be all the way in the cloud)
      if (r.on.includes(phase) && touches(z, t, t, whole)) meet(z, [t], phase);
      else if (phase === "end" && burns(z, t)) meet(z, [t], "side");
    }
  }
  // it can do nothing with its action on this turn but cough
  function retched(t) { const o = api.entry(t); if (o) { o.retch = true; o.did = { ...o.did, action: "hand" }; } }
  // the entry of what holds a creature fast: a condition a spell on the map put on it, or null
  const stuck = t => (S().timed || []).find(x => x.tokenId === t.id && x.zone && x.cond === "restrained" && (t.conds || []).includes("restrained")) || null;
  // the spell on the map that this creature concentrates on, or null
  const held = t => all().find(z => z.tokenId === t.id && z.conc) || null;
  const alive = t => { const sh = api.sheetOf(t); return sh ? !api.dead(sh) : api.standing(t); };
  function drift(z, t) {
    const g = api.scale(z.map), dx = (z.at.x - t.x) * g.fx, dy = (z.at.y - t.y) * g.fy, d = Math.hypot(dx, dy) || 1, wall = api.walls(z.map, z.floor, true), was = z.at;
    for (let k = 0; k < rule(z).drift / 5; k++) {
      const to = { ...z.at, x: z.at.x + dx / d * 5 / g.fx, y: z.at.y + dy / d * 5 / g.fy };
      if (to.x < 0 || to.x > 1 || to.y < 0 || to.y > 1 || wall({ x: z.at.x, y: z.at.y }, { x: to.x, y: to.y })) break;
      z.at = to;
    }
    if (z.at !== was) { z.at.z = api.ground(z.map, z.at, z.floor); api.say(`${upper(the(z))} rolls on.`, z.map); }
  }

  // ----- moving -----
  // the places a creature passes on its way, every half square: { x, y, feet (walked to get there), stop (the square it stands on then) }
  function track(map, from, path) {
    const g = api.scale(map), out = [{ x: from.x, y: from.y, feet: 0, stop: from }]; let feet = 0, a = from;
    for (const b of path) {
      const dx = (b.x - a.x) * g.fx, dy = (b.y - a.y) * g.fy, n = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy)) / 5)), long = Math.max(Math.abs(dx), Math.abs(dy)), at = f => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
      for (let i = 1; i <= n * 2; i++) out.push({ ...at(i / (n * 2)), feet: feet + long * i / (n * 2), stop: at(Math.ceil(i / 2) / n) });
      feet += long; a = b;
    }
    return out;
  }
  // A creature has moved from `from` to where it stands now (path: the squares between, when it did not go straight): it meets
  // every area it came into. One that is held or falls stays where that happened. Answers what the table was told.
  function walked(t, from, path) {
    const list = on(t.map).filter(z => (rule(z).on.includes("enter") || rule(z).step) && meant(z, t));
    if (!list.length || !alive(t) || (from.x === t.x && from.y === t.y)) { freed(t); return ""; }
    const way = track(t.map, from, path && path.length ? path : [{ x: t.x, y: t.y }]), met = [];
    for (const z of list) {
      const r = rule(z), inside = way.map(p => touches(z, t, p));
      const i = inside.findIndex((v, k) => k && v && !inside[k - 1]);
      if (r.step) { let feet = 0; for (let k = 1; k < way.length; k++) if (inside[k]) feet += way[k].feet - way[k - 1].feet; const n = Math.floor(feet / 5 + 0.01); if (n) met.push({ z, i: Math.max(1, inside.indexOf(true)), n }); }
      else if (i > 0) met.push({ z, i });
    }
    const lines = [];
    for (const { z, i, n } of met.sort((a, b) => a.i - b.i)) {
      const [, count, sides] = /^(\d+)d(\d+)/.exec(z.dice) || [];
      lines.push(n ? meetSteps(z, t, n, count, sides) : meet(z, [t], "enter"));
      if (!alive(t) || (api.sheetOf(t) || { hp: 1 }).hp <= 0 || fast(z, t)) { t.x = way[i].stop.x; t.y = way[i].stop.y; break; }
    }
    freed(t);
    return lines.filter(Boolean).join(" ");
  }
  function meetSteps(z, t, n, count, sides) { return hurt(z, [t], [{ type: z.type, amount: api.dice(`${count * Math.min(n, 12)}d${sides}`, `${z.name}: ${n * 5} feet through it`) }], true, {}); }
  // out of the webs: nothing holds it any more
  function freed(t) { for (const x of (S().timed || []).filter(x => x.tokenId === t.id && x.zone)) { const z = all().find(z => z.id === x.zone); if (!z || (rule(z).inside && !touches(z, t))) api.lift(t, x.cond); } }
  // a place on the map, as a very small creature: whether the area lies over it
  const over = (z, p, t) => covers(z, { ...t, size: 0.1 }, p) && (z.area.kind === "wall" || api.open(z.map, { ...place(z), level: z.floor }, p, z.area));
  // feet of movement a step takes besides its own length. rough: the map's own difficult ground is counted already (never twice)
  function slow(t, from, to, rough = 0) {
    const list = on(t.map).filter(z => (rule(z).slow || rule(z).against) && meant(z, t)); if (!list.length) return 0;
    const way = track(t.map, from, [to]); let more = 0, plain = 0;
    for (let k = 1; k < way.length; k++) {
      const feet = way[k].feet - way[k - 1].feet, mid = { x: (way[k].x + way[k - 1].x) / 2, y: (way[k].y + way[k - 1].y) / 2 };
      const n = Math.max(1, ...list.map(z => { const p = place(z), r = rule(z), g = api.scale(z.map), far = q => Math.hypot((q.x - p.x) * g.fx, (q.y - p.y) * g.fy); return (r.slow || (far(way[k]) < far(way[k - 1]) ? r.against : 1)) > 1 && over(z, mid, t) ? r.slow || r.against : 1; }));
      if (n === 2) plain += feet; else more += feet * (n - 1);
    }
    return more + Math.max(0, plain - rough);
  }
  // as much of a walk (squares) as so many squares of movement are enough for
  function stride(t, path, squares) {
    if (!path || !on(t.map).length) return path;
    let left = squares * 5, from = { x: t.x, y: t.y }; const out = [], g = api.scale(t.map);
    for (const p of path) { left -= Math.max(Math.abs(p.x - from.x) * g.fx, Math.abs(p.y - from.y) * g.fy) + slow(t, from, p); if (left < -0.5) break; out.push(p); from = p; }
    return out;
  }
  // For a monster that looks for its way: whether a step takes it into something that would harm or hold it. Null: nothing here does
  function shuns(t) {
    const list = on(t.map).filter(z => (rule(z).on.some(w => w !== "cast") || rule(z).step) && meant(z, t)); if (!list.length) return null;
    const known = new Map(), bad = p => { const k = p.x.toFixed(5) + "," + p.y.toFixed(5); if (!known.has(k)) known.set(k, list.some(z => covers(z, t, p) || (rule(z).hot && Areas.bySide(z.area, origin(z), body(t, api.scale(z.map), p), rule(z).hot)))); return known.get(k); };
    return (from, to) => (bad(to) || bad({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 })) && !bad(from);
  }

  // ----- what it blocks and hides -----
  const part = (g, p) => ({ x: Math.max(0, Math.min(1, p.x / g.fx)), y: Math.max(0, Math.min(1, p.y / g.fy)) });
  const lines = (z, list) => { const g = api.scale(z.map); return list.map(s => ({ a: part(g, s.a), b: part(g, s.b) })).filter(s => Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y) > 1e-6); };
  // the walls nobody walks or shoots through, as pieces of wall of the map
  // (one that flies over the top, or stands far below, is not stopped)
  const solids = (map, t) => on(map).filter(z => rule(z).solid && !(t && t.id && (api.height(t) >= z.at.z + z.area.height || api.height(t) + api.tall(t) <= z.at.z))).flatMap(z => lines(z, Zones.faces(z.area, origin(z))));
  // a cloud cut off at the edges of the picture, as the points of an area of the map
  function clip(ring) {
    let p = ring;
    for (const [k, edge, sign] of [["x", 0, 1], ["x", 1, -1], ["y", 0, 1], ["y", 1, -1]]) {
      const within = q => (q[k] - edge) * sign >= 0, out = [];
      p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (within(a)) out.push(a); if (within(a) !== within(b)) { const u = (edge - a[k]) / (b[k] - a[k]); out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, [k]: edge }); } });
      p = out;
    }
    p = p.filter((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(a.x - b.x, a.y - b.y) > 1e-5; });
    return p.length >= 3 ? p : null;
  }
  // what takes the sight on a map: { walls (pieces nobody sees through), clouds (areas nobody sees in) }
  function veils(map) {
    const list = on(map).filter(z => rule(z).thick || rule(z).opaque); if (!list.length) return null;
    const clouds = list.filter(z => rule(z).thick).map(z => { const g = api.scale(map); return clip(Zones.outlines(z.area, origin(z, g), null).rings[0].map(p => ({ x: p.x / g.fx, y: p.y / g.fy }))); }).filter(Boolean).map(points => ({ points, obscured: true }));
    return { walls: list.filter(z => rule(z).opaque).flatMap(z => { const height = Math.max(1, Math.min(500, Math.round(z.at.z + z.area.height - api.ground(z.map, z.at)))); return lines(z, Zones.screen(z.area, origin(z))).map(w => ({ ...w, height })); }), clouds };
  }
  // whether two creatures cannot see each other because of a cloud or a wall of flames between them (neither has the better of it
  // then). Asked along the line between their eyes, so one who flies above it looks over it.
  function between(a, b, kind) {
    const list = on(a.map).filter(z => (kind ? rule(z)[kind] : rule(z).thick || rule(z).opaque)); if (!list.length) return false;
    const g = api.scale(a.map), n = Math.max(1, Math.ceil(Math.hypot((a.x - b.x) * g.fx, (a.y - b.y) * g.fy, api.height(a) - api.height(b))));
    const hides = z => {
      const wall = z.area.kind === "wall", eye = t => api.height(t) + (wall ? api.tall(t) : Math.min(5, api.tall(t))), from = eye(a), to = eye(b), o = origin(z, g); // (a giant is in a cloud with its body, whatever its head does)
      for (let i = 0; i <= n; i++) {
        const p = { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }, up = from + (to - from) * i / n;
        if (wall ? Areas.inWall({ ...z.area, width: 2 }, o, { x: p.x * g.fx, y: p.y * g.fy, z: up, tall: 0.1 }) : covers(z, { size: 0.1, id: "", map: a.map, fly: Math.round(up) }, p)) return true;
      }
      return false;
    };
    return list.some(hides);
  }

  // ----- the caster's later turns -----
  const heldBy = token => all().filter(z => z.tokenId === token.id);
  // moved to a place; ram: a creature it is rolled into meets it at once, and it stops there
  function shift(z, to, ram) {
    z.at = { x: to.x, y: to.y, z: to.z || 0 };
    if (!ram) return "";
    const g = api.scale(z.map), ball = { ...z.area, kind: "cube", size: 5 }, hits = api.bodies(z.map).filter(t => covers(z, t, t, ball)).slice(0, 1);
    if (!hits.length) return "";
    const said = meet(z, hits, "ram"), t = hits[0], c = caster(z) || z.at, dx = (c.x - t.x) * g.fx, dy = (c.y - t.y) * g.fy, d = Math.hypot(dx, dy) || 1, back = 2.5 * ((t.size || 1) + 1);
    z.at = { ...z.at, x: t.x + Math.round(dx / d) * back / g.fx, y: t.y + Math.round(dy / d) * back / g.fy }; // (it stops beside the one it struck)
    return said;
  }

  // ----- its end -----
  function drop(gone) {
    if (!gone.length) return;
    const ids = new Set(gone.map(z => z.id));
    S().zones = all().filter(z => !ids.has(z.id)); if (!S().zones.length) delete S().zones;
    for (const x of (S().timed || []).filter(x => ids.has(x.zone))) { const t = tokenOf(x.tokenId); if (t) api.lift(t, x.cond); }
  }
  function end(z, why) { if (z.conc && z.by) api.release(z.by, z.conc, why); drop(all().filter(x => x.id === z.id)); if (z.area && !z.conc) api.say(`${upper(the(z))} is gone.`, z.map); }
  const ended = conc => drop(all().filter(z => z.conc && z.conc === conc)); // the concentration it lasted with has ended
  const fightOver = map => { for (const z of all().filter(z => z.map === map)) end(z, "the fight is over"); };
  // after every action: one whose caster has left the game goes with it, and one that lies around the caster goes along to another map
  function tidy() {
    for (const z of all()) { const t = caster(z); if (!t && z.area && z.area.from === "self") end(z, "its caster is gone"); else if (t && t.map !== z.map && (!z.area || z.area.from === "self")) z.map = t.map; }
  }

  // ----- what a screen draws -----
  // [{ id, map, name, look, rings, hot, size }], the points as fractions of the picture. shown(z, points): whether this screen may know of it
  function view(shown) {
    return all().filter(z => z.area).flatMap(z => {
      const g = api.scale(z.map); if (!g) return [];
      const r = rule(z), o = origin(z, g), out = Zones.outlines(z.area, o, z.area.kind === "line" ? toward(z, o) : null, r), tidyRing = p => p.map(q => [Math.round(q.x / g.fx * 1e5) / 1e5, Math.round(q.y / g.fy * 1e5) / 1e5]);
      if (!shown(z, [{ x: o.x / g.fx, y: o.y / g.fy }, ...out.rings.flat().map(p => ({ x: p.x / g.fx, y: p.y / g.fy }))], r)) return [];
      return [{ id: z.id, map: z.map, name: z.name, look: r.look || "light", rings: out.rings.map(tidyRing), ...(out.hot ? { hot: out.hot.map(tidyRing) } : {}) }];
    });
  }

  return { lay, meet, turn, walked, slow, stride, shuns, solids, veils, between, heldBy, held, stuck, retched, shift, end, ended, fightOver, tidy, view, all, on, rule, the, freed, touches };
}
module.exports = Object.freeze({ create });
