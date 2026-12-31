"use strict";
// Diabolic VTT - spells that stay on the map, at the table (engine/spell-zones.js holds the rules, engine/spell-areas.js the
// shapes): where each one lies, whom it takes hold of and when, how it moves, what it slows, blocks and hides, and its end.
// The table's own functions are handed in (api), as for engine/play-powers.js.
// state.zones: [{ id, map, spell, name, tokenId (the caster), by (the caster's key in the concentration table), conc (the
//   concentration it lasts with, or null), foe (cast by a monster), dc, abil, dice, type, half, level, rounds, area, at { x, y
//   (picture fractions), z (feet) }, aim (degrees, for a line from the caster), floor, ac (a wall whose own words say so), hurt { section: damage }, fire [squares on fire], of (the wall whose broken pieces it is),
//   phase (another line of the rules it follows by now), layers (what stands of a Prismatic Wall), worn (damage to its outer layer),
//   bolts { left, hit [token ids] } (lightning still to be called down), glared { token id: turn },
//   bound (it ends when its caster is down), hit { token id: the turn it was last hurt in } }]
const Areas = require("./spell-areas.js");
const Zones = require("./spell-zones.js");

function create(api) {
  const S = () => api.state();
  const all = () => (Array.isArray(S().zones) ? S().zones : []);
  const on = map => all().filter(z => z.map === map && z.area);
  const rule = z => Zones.rule(z.phase || z.spell) || {};
  const tokenOf = id => S().tokens.find(t => t.id === id) || null;
  const caster = z => tokenOf(z.tokenId);
  const the = z => (/^(wall|call|spike growth|insect plague|black tentacles|spirit guardians|entangle|grease|web|sleet|gust|flaming|stinking|incendiary|blade|wind|moonbeam|fog|storm|prismatic|acid rain|lightning|hail|freezing rain|\w+ layer|sight)/i.test(z.name) ? "the " : "") + z.name;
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
    // (what has burned away of it is not there any more)
    if (area === z.area && area.kind === "cube" && (area.gone || []).length && !squares(z).some(k => inSquare(z, k, c, o))) return false;
    return Areas.caught(area, { origin: area.kind === "line" ? { ...o, z: o.z + 2.5 } : o, toward: { ...toward(z, o), z: o.z + 2.5 }, creatures: [c] }).length > 0;
  }
  // the squares of 5 feet that are left of an area that burns, and whether a creature's space overlaps one
  const squares = z => Array.from({ length: Zones.cells(z.area) }, (_, k) => k).filter(k => !(z.area.gone || []).includes(k));
  function inSquare(z, k, c, o) { const m = Zones.cell(z.area, o, k), r = 2.5 * (c.size > 0 ? Math.min(6, c.size) : 1); return Math.abs(c.x - m.x) < 2.5 + r - 1e-6 && Math.abs(c.y - m.y) < 2.5 + r - 1e-6; }
  // whether the creature is in it: covered, and no wall of the room between (unless the spell goes round corners)
  const touches = (z, t, at = t, area = z.area) => covers(z, t, at, area) && (z.area.kind === "wall" || z.area.sky || api.open(z.map, { ...place(z), level: z.floor }, { x: at.x, y: at.y }, z.area));
  const burns = (z, t, at = t) => { const r = rule(z), g = api.scale(z.map); return !!r.hot && Areas.bySide(z.area, origin(z, g), body(t, g, at), r.hot) && api.open(z.map, { x: at.x, y: at.y, level: z.floor }, nearest(z, at), z.area); };
  // the point of a wall's middle line nearest to a place, a little on that place's side
  function nearest(z, at, area = z.area) {
    const g = api.scale(z.map), p = { x: at.x * g.fx, y: at.y * g.fy }; let best = null;
    for (const line of Areas.wallLines(area, origin(z, g))) for (let i = 1; i < line.length; i++) {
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
    if (rule(z).prism) return tokens.filter(t => meant(z, t)).map(t => through(z, t)).join(" ");
    const r = rule(z), key = turnKey(z.map), list = tokens.filter(t => meant(z, t) && (why === "cast" || why === "ram" || !key || (z.hit || {})[t.id] !== key));
    if (!list.length) return "";
    for (const t of list) z.hit = { ...z.hit, [t.id]: key };
    // one that is held already is squeezed without a saving throw, or simply stays held
    const stuck = r.cond === "restrained" ? list.filter(t => fast(z, t)) : [], rest = list.filter(t => !stuck.includes(t));
    const sure = (r.sure && why !== "cast") || o.sure, parts = o.parts || damage(z, why), lines = [];
    if (r.squeeze && stuck.length) lines.push(hurt(z, stuck, parts, true, {}));
    if (rest.length) lines.push(hurt(z, rest, parts, sure, { cond: sure ? "" : r.cond, rounds: r.lasts, retch: r.retch, push: r.push, shakes: r.shakes }));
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
        if (more.cond && !api.shrugs(m, more.cond) && (more.mark || !(m.conds || []).includes(more.cond))) { bind(z, m, more.cond, more); text += ` ${upper(api.spoken(m))} is ${{ prone: "knocked off its feet", restrained: "held fast" }[more.cond] || more.cond}!`; }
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
      const caught = { name: z.name, abil: sure ? "" : z.abil, dc: z.dc, half: !sure && z.half, magic: true, dice: parts.length > 0, type: (parts[0] || {}).type, ...(more.cond ? { cond: more.cond, keep: true, rounds: more.rounds || 600, ...(more.cond === "restrained" ? { zone: z.id } : {}) } : {}), ...(more.push ? { push: more.push, from: z.tokenId } : {}), ...(more.retch ? { retch: true, type: "poison", cond: "", source: "poison" } : {}) };
      lines.push(sure ? told(heroes.map(t => api.suffer(t, caught, parts)).join(" "), z.map) : api.blast(z.map, caught, heroes.map(t => t.id), parts));
      if (more.shakes) for (const t of heroes) shake(z, t);
    }
    return lines.filter(Boolean).join(" ");
  }
  const told = (text, map) => { if (text) api.say(text, map); return text; };
  // mark: what else is kept with the condition (it outlasts the spell then)
  function bind(z, t, cond, { rounds, mark } = {}) {
    api.condition(t, cond, { rounds: rounds || 600, keep: true, abil: z.abil, dc: z.dc, ...(cond === "restrained" && !mark ? { zone: z.id } : {}) });
    if (mark) Object.assign((S().timed || []).find(x => x.tokenId === t.id && x.cond === cond) || {}, mark);
  }
  // sleet and wind in the eyes of one that concentrates: a Constitution save against the spell
  function shake(z, t) { if (api.concentrates(t) && !api.steady(t, z.dc)) api.unhold(t, `${z.name} broke it`); }

  // ----- casting it -----
  // o: { token, def, area, aim { x, y, z }, angle, dc, abil, dice, type, half, level, conc, rounds }. Answers what the table is told.
  function lay(o) {
    const r = Zones.rule(o.def.id), map = o.token.map;
    const z = { id: api.id(), map, spell: o.def.id, name: o.def.name, tokenId: o.token.id, by: o.by || null, conc: o.conc || null, foe: api.isFoe(o.token), dc: o.dc || 10, abil: o.abil || "", dice: o.dice || "", type: o.type || "", half: !!o.half, level: o.level || 0, rounds: o.rounds || 10, ...(o.bound ? { bound: true } : {}), ...(o.ac ? { ac: o.ac } : {}), ...(r.prism ? { layers: Object.keys(Zones.LAYERS) } : {}),
      area: o.area || null, at: o.aim ? { x: o.aim.x, y: o.aim.y, z: o.aim.z || 0 } : { x: o.token.x, y: o.token.y, z: api.height(o.token) }, ...(o.spare && o.spare.length ? { spare: o.spare } : {}), ...(o.angle !== undefined ? { aim: o.angle } : {}), ...(o.token.levelId || o.token.level ? { floor: { level: o.token.level, levelId: o.token.levelId } } : {}), hit: {} };
    if (z.area && z.area.kind === "wall") z.area = { ...z.area, clip: z.area.form === "ring" ? undefined : ends(z) };
    drop(all().filter(x => x.tokenId === z.tokenId && x.spell === z.spell));
    S().zones = [...all(), z].slice(-40);
    if (!z.area) return "";
    const lines = [], inIt = r.on.includes("cast") || r.solid ? api.bodies(map).filter(t => touches(z, t)) : [];
    if (r.solid) for (const t of inIt) aside(z, t);
    if (r.on.includes("cast") && inIt.length) lines.push(meet(z, inIt, "cast"));
    lines.push(catchFire(map)); blown();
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
    const t = o && S().tokens.find(k => k.id === o.tokenId && k.map === map);
    if (o && !o.extra) prisms(map, t, o, phase);
    if (!all().length) return;
    if (phase === "start") burning(map, o, t);
    if (phase === "start" && !(o && o.extra)) for (const z of all().filter(z => o && z.tokenId === o.tokenId)) {
      if (--z.rounds <= 0) { end(z, "its time is up"); continue; }
      if (rule(z).drift && t) drift(z, t);
      if ((Zones.rule(z.spell) || {}).storm) storm(z);
    }
    if (phase === "end" && !(o && o.extra)) for (const z of all().filter(z => o && z.tokenId === o.tokenId && z.bolts)) bolt(z);
    if (phase === "start") catchFire(map);
    if (!t || !alive(t)) return;
    for (const z of on(map)) {
      if (!alive(t)) return;
      if (phase === "start") glare(z, t);
      const r = rule(z), whole = r.retch ? { ...z.area, size: z.area.size - 5 } : z.area; // (that one has to be all the way in the cloud)
      if (r.on.includes(phase) && touches(z, t, t, whole)) meet(z, [t], phase);
      else if (phase === "end" && burns(z, t)) meet(z, [t], "side");
    }
  }
  // ----- Storm of Vengeance: what it does on each of the caster's turns -----
  const under = z => api.bodies(z.map).filter(t => touches(z, t)), stands = z => all().includes(z);
  function storm(z) {
    const n = Math.min(5, Zones.roundsOf({ duration: "1 minute" }) + 1 - z.rounds), part = Zones.STORM[n]; delete z.bolts;
    if (!part) return;
    if (part.bolts) { z.bolts = { left: part.bolts, hit: [] }; api.say("Six bolts of lightning gather in the storm.", z.map); return; }
    if (part.gale && !z.phase) { z.phase = "storm-gale"; api.say(`${upper(the(z))} turns to wind and freezing rain. Nobody can see or shoot in it.`, z.map); blown(); }
    const list = under(z); if (list.length) hurt({ ...z, name: part.name }, list, [{ type: part.type, amount: api.dice(part.dice, `${z.name}: ${part.type} damage`) }], true, {});
    // wind and rain in the face of whoever concentrates (the caster last: with it the storm would end)
    if (part.gale) for (const t of list.sort((a, b) => (a.id === z.tokenId) - (b.id === z.tokenId))) if (stands(z)) shake({ ...z, dc: 10 }, t);
  }
  // One bolt on a creature of the caster's choice; with none named, all that are left strike the caster's enemies, the strongest first.
  const strikable = (z, t) => !!z.bolts && z.bolts.left > 0 && !z.bolts.hit.includes(t.id) && touches(z, t);
  function bolt(z, target) {
    const part = Zones.STORM[3], list = target ? [target] : api.bodies(z.map).filter(t => !t.hidden && enemy(z, t) && strikable(z, t)).sort((a, b) => (b.hp || 0) - (a.hp || 0)).slice(0, z.bolts.left), lines = [];
    for (const t of list) {
      z.bolts = { left: z.bolts.left - 1, hit: [...z.bolts.hit, t.id] };
      lines.push(hurt({ ...z, name: part.name, abil: "dex", half: true }, [t], [{ type: part.type, amount: api.dice(part.dice, `${z.name}: ${part.type} damage`) }], false, {}));
      if (!stands(z)) break; // (the last enemy fell and the fight is over)
    }
    if (!target || z.bolts.left <= 0) delete z.bolts;
    return lines.filter(Boolean).join(" ");
  }

  // ----- a strong wind blows fog and gas away -----
  // the places a wind blows over, close enough together that no cloud slips between: { x, y } as fractions
  function gusts(w) {
    const g = api.scale(w.map), o = origin(w, g), out = [], put = (x, y) => out.push({ x: x / g.fx, y: y / g.fy });
    if (w.area.kind === "line") {
      const a = (Number(w.aim) || 0) * Math.PI / 180, shut = api.walls(w.map, w.floor, true), at = { x: o.x / g.fx, y: o.y / g.fy }, side = Math.max(0, (w.area.width || 5) / 2 - 1);
      for (let d = 2.5; d <= w.area.size; d += 2.5) { const x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d; if (shut(at, { x: x / g.fx, y: y / g.fy })) break; for (const s of [-side, 0, side]) put(x - Math.sin(a) * s, y + Math.cos(a) * s); }
    } else for (const line of Areas.wallLines(w.area, o)) for (let i = 1; i < line.length; i++) { const p = line[i - 1], q = line[i], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 2.5)); for (let k = 0; k <= n; k++) put(p.x + (q.x - p.x) * k / n, p.y + (q.y - p.y) * k / n); }
    return out;
  }
  function blown() {
    for (const w of all().filter(z => z.area && rule(z).blows)) for (const z of on(w.map).filter(z => (rule(z).gas && !z.thin) || (z.layers || [])[0] === "orange")) {
      const g = api.scale(z.map), o = origin(z, g), speck = { id: "", map: z.map, size: 0.1, fly: Math.round(o.z) + 1 };
      const met = w.area.sky ? covers(w, speck, place(z)) : gusts(w).some(p => (z.layers ? Areas.inWall({ ...z.area, width: 4 }, o, { x: p.x * g.fx, y: p.y * g.fy, z: origin(w, g).z, size: 0.1, tall: 5 }) : covers(z, speck, p) && api.open(z.map, { ...place(z), level: z.floor }, p, z.area)));
      if (!met) continue;
      if (z.layers) peel(z);
      else if (rule(z).gas === "now" || !turnKey(z.map)) end(z, "the wind blew it away");
      else { z.thin = true; z.rounds = Math.min(z.rounds, 1); api.say(`The wind tears ${the(z)} apart. It will soon be gone.`, z.map); }
    }
  }

  // ----- Prismatic Wall -----
  // its layers, one after the other, for a creature that goes through
  function through(z, t) {
    const lines = [];
    for (const color of [...z.layers]) {
      if (!alive(t)) break;
      const l = Zones.LAYERS[color], it = { ...z, name: color + " layer", abil: "dex", half: true };
      lines.push(hurt(it, [t], l.type ? [{ type: l.type, amount: api.dice("10d6", `${z.name}: ${l.type} damage`) }] : [], false, l.cond ? { cond: l.cond, mark: color === "indigo" ? { abil: "con", stone: { won: 0, lost: 0 } } : { abil: "wis", exile: z.tokenId } } : {}));
    }
    return lines.filter(Boolean).join(" ");
  }
  // the sight of it from nearby, once on a turn
  function glare(z, t, at = t) {
    const r = rule(z), key = turnKey(z.map); if (!r.glare || !meant(z, t) || (t.conds || []).includes("blinded") || (key && (z.glared || {})[t.id] === key)) return "";
    const g = api.scale(z.map), o = origin(z, g), c = body(t, g, at);
    if (Math.min(...Areas.wallLines(z.area, o).map(line => Areas.farFrom(line, c))) > r.glare || c.z >= o.z + z.area.height + r.glare || api.walls(z.map, z.floor, true)({ x: at.x, y: at.y }, nearest(z, at))) return "";
    z.glared = { ...z.glared, [t.id]: key };
    return hurt({ ...z, name: "sight of " + the(z), abil: "con" }, [t], [], false, { cond: "blinded", rounds: 10 });
  }
  // what its last two layers leave behind: one held turns to stone or gets free, one blinded is sent away or sees again
  function prisms(map, t, o, phase) {
    for (const x of (S().timed || []).filter(x => (phase === "end" ? x.stone && t && x.tokenId === t.id : x.exile && x.exile === o.tokenId && x.map === map))) {
      const m = tokenOf(x.tokenId), sh = m && api.sheetOf(m); if (!m || !api.isFoe(m) || sh || !api.standing(m)) continue;
      const save = api.save(m, x.abil), made = save.made(x.dc), name = upper(api.spoken(m));
      api.table(m, `${api.spoken(m)} rolls a ${x.abil.toUpperCase()} save: ${save.nat} on the die, ${made ? "made" : "failed"}.`);
      if (x.stone) {
        x.stone = { won: x.stone.won + (made ? 1 : 0), lost: x.stone.lost + (made ? 0 : 1) };
        if (x.stone.won >= 3) { api.lift(m, x.cond); api.say(`${name} shakes off the indigo light.`, map); }
        else if (x.stone.lost >= 3) { api.lift(m, x.cond); if (!api.shrugs(m, "petrified")) { m.conds = [...new Set([...(m.conds || []), "petrified"])]; api.say(`${name} turns to stone!`, map); } }
      } else {
        api.lift(m, x.cond);
        if (made || api.stays(m)) api.say(`${name} can see again.`, map);
        else { api.say(`${name} is swept away to another world!`, map); api.hurtMonster(m, m.hp); }
      }
    }
  }
  // Its outer layer falls. Answers what the table is told.
  function peel(z) {
    const [color, ...rest] = z.layers; z.layers = rest; delete z.worn;
    const text = `The ${color} layer of ${the(z)} is gone.`; api.say(text, z.map);
    if (!rest.length) end(z, "its last layer fell");
    return text;
  }
  // the spell that takes its outer layer down, or ""
  const undoes = z => ((z.layers && Zones.LAYERS[z.layers[0]]) || { falls: {} }).falls.spell || "";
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
    const dazzled = list.filter(z => rule(z).glare);
    if (!list.length || !alive(t) || (from.x === t.x && from.y === t.y)) { freed(t); return ""; }
    const way = track(t.map, from, path && path.length ? path : [{ x: t.x, y: t.y }]), met = [];
    for (const z of dazzled) for (const p of way.slice(1)) if (glare(z, t, p)) break;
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
      if (!alive(t) || (api.sheetOf(t) || { hp: 1 }).hp <= 0 || fast(z, t) || (rule(z).prism && (t.conds || []).includes("restrained"))) { t.x = way[i].stop.x; t.y = way[i].stop.y; break; }
    }
    freed(t);
    return lines.filter(Boolean).join(" ");
  }
  function meetSteps(z, t, n, count, sides) { return hurt(z, [t], [{ type: z.type, amount: api.dice(`${count * Math.min(n, 12)}d${sides}`, `${z.name}: ${n * 5} feet through it`) }], true, {}); }
  // out of the webs: nothing holds it any more
  function freed(t) { for (const x of (S().timed || []).filter(x => x.tokenId === t.id && x.zone)) { const z = all().find(z => z.id === x.zone); if (!z || (rule(z).inside && !touches(z, t))) api.lift(t, x.cond); } }
  // a place on the map, as a very small creature: whether the area lies over it
  const over = (z, p, t) => covers(z, { ...t, size: 0.1 }, p) && (z.area.kind === "wall" || z.area.sky || api.open(z.map, { ...place(z), level: z.floor }, p, z.area));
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
  // A piece is made a hair longer at both ends: a wall that ends in the middle of a square shuts that square, so nobody slips
  // by along the end of a wall that reaches to within half a square of the room's wall or the edge of the map.
  const HAIR = 1e-4, clamp = v => Math.max(0, Math.min(1, v));
  const longer = s => { const d = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), ux = (s.b.x - s.a.x) / d * HAIR, uy = (s.b.y - s.a.y) / d * HAIR; return { a: { x: clamp(s.a.x - ux), y: clamp(s.a.y - uy) }, b: { x: clamp(s.b.x + ux), y: clamp(s.b.y + uy) } }; };
  const lines = (z, list, solid) => { const g = api.scale(z.map); return list.map(s => ({ a: part(g, s.a), b: part(g, s.b) })).filter(s => Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y) > 1e-6).map(s => (solid ? longer(s) : s)); };
  // the walls nobody walks or shoots through, as pieces of wall of the map
  // (one that flies over the top, or stands far below, is not stopped)
  // over: for a shot or a spell, which the indigo light stops as well
  const solids = (map, t, over) => on(map).filter(z => (rule(z).solid || (over && (z.layers || []).includes("indigo"))) && !(t && t.id && (api.height(t) >= z.at.z + z.area.height || api.height(t) + api.tall(t) <= z.at.z))).flatMap(z => lines(z, Zones.faces(z.area, origin(z)), true));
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

  // ----- walls that are broken (SRD 5.1: Wall of Ice, Wall of Stone, Wall of Force) -----
  // The sections a creature can strike from where it is, the damaged and the near ones first: [{ z, k, feet, ac, left }].
  // toward: a creature behind the wall: the sections nearest to the way there come first
  function pieces(t, reach, target) {
    const g = api.scale(t.map), me = body(t, g), aim = target ? { x: (me.x + target.x * g.fx) / 2, y: (me.y + target.y * g.fy) / 2, size: 1 } : me, out = [];
    for (const z of on(t.map)) {
      const b = rule(z).breaks; if (!b || z.area.kind !== "wall") continue;
      const o = origin(z, g), high = Math.max(me.z - o.z - (z.area.height || 10), o.z - me.z - me.tall, 0), free = api.walls(z.map, z.floor, true);
      for (let k = 0; k < Areas.sections(z.area); k++) if (Areas.stands(z.area, k)) {
        const line = Areas.sectionLine(z.area, o, k), feet = Math.max(0, Areas.farFrom(line, me) - 1, high);
        if (feet <= reach && !free({ x: t.x, y: t.y }, nearest(z, t, { ...z.area, only: [k] }))) out.push({ z, k, feet, ac: z.ac || b.ac, left: b.hp - ((z.hurt || {})[k] || 0), way: Areas.farFrom(line, aim) });
      }
    }
    return out.sort((a, b) => a.way - b.way || a.left - b.left || a.feet - b.feet);
  }
  // A section is hit. Objects take nothing from poison or psychic damage. Answers what the table reads after "for N damage".
  function batter(z, k, amount, type) {
    const b = rule(z).breaks, took = /poison|psychic/i.test(type) ? 0 : (b.weak || []).includes(String(type).toLowerCase()) ? amount * 2 : amount, now = ((z.hurt || {})[k] || 0) + took;
    z.hurt = { ...z.hurt, [k]: now };
    api.note(`${z.name}, section ${k + 1}: ${Math.max(0, b.hp - now)} of ${b.hp} HP.`);
    return { took, text: now >= b.hp ? breach(z, k) : "" };
  }
  function breach(z, k) {
    const b = rule(z).breaks || {}, area = z.area;
    z.area = { ...area, gone: [...(area.gone || []), k] };
    const left = Array.from({ length: Areas.sections(z.area) }, (_, i) => i).some(i => Areas.stands(z.area, i));
    if (b.air) {
      const old = all().find(x => x.of === z.id), dice = `${5 + Math.max(0, (z.level || 6) - 6)}d6`;
      if (old) old.area = { ...old.area, only: [...old.area.only, k] };
      else { const { gone, ...rest } = area; S().zones = [...all(), { id: api.id(), of: z.id, map: z.map, spell: b.air, name: "Frigid Air", tokenId: z.tokenId, by: z.by, conc: z.conc, foe: z.foe, dc: z.dc, abil: "con", dice, type: "cold", half: true, level: z.level, rounds: z.rounds, area: { ...rest, only: [k] }, at: z.at, ...(z.floor ? { floor: z.floor } : {}), ...(z.bound ? { bound: true } : {}), hit: {} }]; }
    } else if (!left) { end(z, "it was broken"); return " The last of it falls apart!"; }
    return ` A piece of ${the(z)} breaks${b.air ? " and leaves freezing air behind" : ""}!`;
  }
  // Damage of a spell to the things in its area: every section of a wall that can be broken (things), and the outer layer of a
  // Prismatic Wall when it is weak to that. caught(bodies): as in scorch(). parts: [{ type, amount }]
  function burst(map, caught, parts, things) {
    const lines = [];
    for (const z of on(map).filter(z => z.area.kind === "wall")) {
      const b = things && rule(z).breaks, l = z.layers && Zones.LAYERS[z.layers[0]].falls, p = l && l.amount && parts.find(p => p.type === l.type); if (!b && !p) continue;
      const o = origin(z), n = Areas.sections(z.area), at = [];
      for (let k = 0; k < n; k++) if (Areas.stands(z.area, k)) { const line = Areas.sectionLine(z.area, o, k), last = line.length - 1; for (let i = 0; i <= 4; i++) { const u = (0.05 + i * 0.225) * last, j = Math.min(last - 1, Math.floor(u)), v = u - j; at.push({ id: k * 5 + i, x: line[j].x + (line[j + 1].x - line[j].x) * v, y: line[j].y + (line[j + 1].y - line[j].y) * v, z: o.z, size: 0.1, tall: z.area.height || 10 }); } }
      const hit = [...new Set([...caught(at)].map(i => Math.floor(i / 5)))]; if (!hit.length) continue;
      if (p) { z.worn = (z.worn || 0) + p.amount; if (z.worn >= l.amount) lines.push(peel(z)); continue; }
      let took = 0; const more = new Set();
      for (const k of hit) { let now = 0; for (const p of parts) if (Areas.stands(z.area, k)) { const got = batter(z, k, p.amount, p.type); now += got.took; if (got.text) more.add(got.text); } took = Math.max(took, now); }
      const text = `${upper(the(z))} takes ${took} damage${hit.length > 1 ? ` in ${hit.length} places` : ""}!${[...more].join("")}`; api.say(text, map); lines.push(text);
    }
    return lines.join(" ");
  }
  // Disintegrate: a wall of force is gone at once, and 10 feet of any other
  function unmake(z, k) { if (rule(z).force) { end(z, "it was disintegrated"); return ""; } return breach(z, k); }
  // whether a piece of it is this near, with no wall of the room in between
  const reaches = (z, t, feet) => { const g = api.scale(z.map), shut = api.walls(z.map, z.floor, true); return Array.from({ length: Areas.sections(z.area) }, (_, k) => k).some(k => { if (!Areas.stands(z.area, k)) return false; const p = nearest(z, t, { ...z.area, only: [k] }); return Math.hypot((p.x - t.x) * g.fx, (p.y - t.y) * g.fy) <= feet + 2.5 && !shut({ x: t.x, y: t.y }, p); }); };
  const unmakeable = t => on(t.map).filter(z => rule(z).force);

  // ----- webs that burn: each square of 5 feet that fire touches is on fire for a round, then it is gone -----
  const flammable = map => on(map).filter(z => rule(z).burns);
  // caught(squares): which of these small bodies ({ id, x, y, z, size, tall }, in feet) the fire touches, as a Set of ids
  function scorch(map, caught) {
    const lines = [], it = (S().init || {})[map], up = it && !it.waiting && it.order[it.turn];
    for (const z of flammable(map)) {
      const o = origin(z), lit = z.fire || [], open = squares(z).filter(k => !lit.some(f => f.k === k)), ids = caught(open.map(k => ({ id: k, ...Zones.cell(z.area, o, k), z: o.z, size: 1, tall: 5 }))), hit = open.filter(k => ids.has(k));
      if (!hit.length) continue;
      const said = `${upper(the(z))} catches fire!`; api.say(said, map); lines.push(said);
      if (!up) burnt(z, hit);
      else { z.fire = [...lit, ...hit.map(k => ({ k, by: up.id, round: it.round }))]; glow(z); }
    }
    return lines.join(" ");
  }
  const glow = z => { const { fire, ...area } = z.area; z.area = (z.fire || []).length ? { ...area, fire: z.fire.map(f => f.k) } : area; };
  function burnt(z, list) {
    z.area = { ...z.area, gone: [...(z.area.gone || []), ...list] };
    z.fire = (z.fire || []).filter(f => !list.includes(f.k)); if (!z.fire.length) delete z.fire; glow(z);
    if (!squares(z).length) { end(z, "it burned away"); return; }
    for (const t of S().tokens.filter(t => t.map === z.map)) freed(t);
  }
  // fire lit by a creature's own hand or breath on somebody who stands in the webs
  const scorchOn = t => { const g = api.scale(t.map), c = body(t, g); return scorch(t.map, list => new Set(list.filter(s => Math.max(Math.abs(s.x - c.x), Math.abs(s.y - c.y)) < 2.5 * ((c.size || 1) + 1) - 1e-6 && c.z < s.z + 20).map(s => s.id))); };
  // spells of fire that lie on the map set what they touch alight
  function catchFire(map) {
    if (!flammable(map).length) return "";
    return on(map).filter(z => rule(z).look === "fire").map(f => { const g = api.scale(map); return scorch(map, list => new Set(list.filter(s => covers(f, { id: "", map, size: 1, fly: Math.round(s.z) }, { x: s.x / g.fx, y: s.y / g.fy })).map(s => s.id))); }).filter(Boolean).join(" ");
  }
  // a turn starts: the fire harms the one whose turn it is, and what has burned for a round is gone
  function burning(map, o, t) {
    const it = (S().init || {})[map];
    for (const z of flammable(map).filter(z => z.fire)) {
      const at = origin(z), hot = z.fire.map(f => f.k);
      if (t && alive(t) && covers(z, t) && hot.some(k => inSquare(z, k, body(t, api.scale(map)), at))) hurt({ ...z, name: "burning " + z.name }, [t], [{ type: "fire", amount: api.dice(rule(z).burns, `${z.name}: fire damage`) }], true, {});
      const out = z.fire.filter(f => (o && f.by === o.id && it && it.round > f.round) || (it && it.round > f.round + 1)).map(f => f.k);
      if (out.length) burnt(z, out);
    }
  }

  // ----- the caster's later turns -----
  const heldBy = token => all().filter(z => z.tokenId === token.id && !z.of);
  // moved to a place; ram: a creature it is rolled into meets it at once, and it stops there
  function shift(z, to, ram) {
    z.at = { x: to.x, y: to.y, z: to.z || 0 };
    if (!ram) return catchFire(z.map);
    const g = api.scale(z.map), ball = { ...z.area, kind: "cube", size: 5 }, hits = api.bodies(z.map).filter(t => covers(z, t, t, ball)).slice(0, 1);
    if (!hits.length) return "";
    const said = meet(z, hits, "ram"), t = hits[0], c = caster(z) || z.at, dx = (c.x - t.x) * g.fx, dy = (c.y - t.y) * g.fy, d = Math.hypot(dx, dy) || 1, back = 2.5 * ((t.size || 1) + 1);
    z.at = { ...z.at, x: t.x + Math.round(dx / d) * back / g.fx, y: t.y + Math.round(dy / d) * back / g.fy }; // (it stops beside the one it struck)
    return [said, catchFire(z.map)].filter(Boolean).join(" ");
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
    blown();
    for (const z of all()) { const t = caster(z); if (z.bound && !(t && api.awake(t))) { end(z, "its caster is down"); continue; } if (!t && z.area && z.area.from === "self") end(z, "its caster is gone"); else if (t && t.map !== z.map && (!z.area || z.area.from === "self")) z.map = t.map; }
  }

  // ----- what a screen draws -----
  // [{ id, map, name, look, rings, hot, size }], the points as fractions of the picture. shown(z, points): whether this screen may know of it
  function view(shown) {
    return all().filter(z => z.area).flatMap(z => {
      const g = api.scale(z.map); if (!g) return [];
      const r = rule(z), o = origin(z, g), out = Zones.outlines(z.area, o, z.area.kind === "line" ? toward(z, o) : null, r), tidyRing = p => p.map(q => [Math.round(q.x / g.fx * 1e5) / 1e5, Math.round(q.y / g.fy * 1e5) / 1e5]);
      if (!out.rings.length) return []; // (broken to the last piece: only the concentration is left)
      if (!shown(z, [{ x: o.x / g.fx, y: o.y / g.fy }, ...out.rings.flat().map(p => ({ x: p.x / g.fx, y: p.y / g.fy }))], r)) return [];
      return [{ id: z.id, map: z.map, name: z.name, look: r.look || "light", rings: out.rings.map(tidyRing), ...(out.hot ? { hot: out.hot.map(tidyRing), ...(r.burns ? { burning: true } : {}) } : {}) }];
    });
  }

  return { lay, meet, turn, walked, slow, stride, shuns, solids, veils, between, heldBy, held, stuck, retched, shift, end, ended, fightOver, tidy, view, all, on, rule, the, freed, touches, pieces, batter, burst, bolt, strikable, peel, undoes, nearest, unmake, unmakeable, reaches, scorch, scorchOn, flammable };
}
module.exports = Object.freeze({ create });
