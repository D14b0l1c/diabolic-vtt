"use strict";
// Diabolic VTT - improvised actions at the table (engine/improvised-actions.js holds the rules of a ruling): what a hero can try
// here and now, the words a player sends to the DM, the DM's answer, and what happens when the player goes through with it.
// The table's own functions are handed in (api), as for engine/play-powers.js; an action is paid for, rolled and carried out
// with the same ones every other choice of a hero uses, so no second version of any of them exists.
//   Kept in the saved game, state.improv: { settings, actions: [ruling], things: { url: [thing | { id, gone }] },
//     now: { url: { thingId: words } }, used: { key: 1 }, asks: [ask], log: [what was ruled and what came of it] }
//   The campaign's own come from content/improvised-actions.json; what the game keeps counts before them.
//   improvLook { targetId?, said? }            a player: what can be tried, and which of it the words mean
//   improvAsk { said, targetId?, thingId?, key? }  a player: the DM is asked for a ruling
//   improvDo { key | askId, targetId? }        a player: a ruling is carried out (the DM: askId, for the hero who asked)
//   improvDrop { id }                          a player takes the question back
//   improvRule { id, answer, ruling?, note?, keep? }  the DM: yes (with the ruling as it stands on the form) or no
//   improvSet { settings? | map, thing? | map, removeThing? | map, restoreThing? | action? | removeAction? | reset? }  the DM: how it is played here
const Rules = require("./improvised-actions.js");
const ASKS = 24, LOG = 200, REACH = 5, DRAWN_FEET = 60; // (what is only drawn is offered from no farther than this)

function create(api) {
  const S = () => api.state(), clone = v => JSON.parse(JSON.stringify(v)), id = () => api.id();
  const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);
  const own = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined); // a thing may be called "constructor"
  // ----- what the campaign and the game say -----
  let cache = { root: null, at: 0, data: Rules.readFile(null).data };
  function campaign() {
    const root = api.root(), now = Date.now();
    if (cache.root === root && now - cache.at < 3000) return cache.data;
    let data = Rules.readFile(null).data;
    try { const raw = api.read("content/improvised-actions.json"); if (raw) { const r = Rules.readFile(JSON.parse(raw)); data = r.data; if (cache.said !== root + raw) for (const e of r.errors) api.warn("content/improvised-actions.json: " + e); cache.said = root + raw; } }
    catch (e) { if (cache.root !== root) api.warn("content/improvised-actions.json was not used: " + e.message); }
    cache = { root, at: now, data, said: cache.said }; return data;
  }
  function game() {
    const g = isObject(S().improv) ? S().improv : {};
    for (const [k, v] of Object.entries({ settings: {}, actions: [], things: {}, now: {}, used: {}, asks: [], log: [] })) if (Array.isArray(v) ? !Array.isArray(g[k]) : !isObject(g[k])) g[k] = v;
    return (S().improv = g);
  }
  const looked = () => (isObject(S().improv) ? S().improv : {}); // to read only: a game where nobody improvised keeps no trace of it
  const settings = () => Rules.settingsOf(campaign().settings, looked().settings);
  // the things of one map: what is drawn in it, changed or taken away by the campaign's, and both by the game's
  function thingsOn(url) {
    const mine = ((looked().things || {})[url] || []).filter(isObject), theirs = own(campaign().things, api.mapName(url)) || [], all = new Map();
    for (const t of [...drawnOn(url), ...theirs, ...mine]) if (t.gone) all.delete(t.id); else all.set(t.id, t);
    return [...all.values()];
  }
  const drawnOn = url => (settings().drawn ? api.drawn(url).map(Rules.drawnThing).filter(Boolean) : []);
  // of ten barrels a hero is offered the nearest one
  const nearest = (k, list) => { const best = new Map(); for (const t of list) { const key = t.drawn ? "drawn " + t.name.toLowerCase() : t.id, far = api.feet(k.token, t, k.grid), had = best.get(key); if (t.drawn && (far > DRAWN_FEET || nowOf(k.token.map, t))) continue; if (!had || far < had.far) best.set(key, { t, far }); } return [...best.values()].map(b => b.t); };
  const nowOf = (url, thing) => own((looked().now || {})[url], thing.id) || "";
  function rulings() {
    const s = settings(), own = new Map([...api.homebrew().filter(a => !s.without.includes(a.id)), ...campaign().actions, ...(looked().actions || [])].map(a => [a.id, { ...a, key: "own:" + a.id }]));
    return [...Rules.BUILT.filter(a => !own.has(a.id) && !s.without.includes(a.id)), ...own.values()];
  }
  const usable = (a, s) => !a.dmOnly && !(a.kind === "none" && !s.autoSuccess) && !(a.guarded && s.classProtection);

  // ----- one ruling, for this hero, here and now -----
  // k: the hero's own moves (server.js fightChoices hands them over): how things are paid for, rolled and reached
  function heroDc(k, a) { return 8 + k.prof + k.mod(a.ability || (a.save === "wis" || a.save === "cha" || a.save === "int" ? "cha" : "dex")); }
  // where a swing or a leap ends: where the DM put the end, beside the creature that is kicked, or straight on
  function landing(k, a, thing) {
    if (thing && thing.to) return thing.to;
    if (k.target !== k.token) return api.beside(k.token, k.target);
    if (!thing) return null;
    return api.beyond(k.token, thing, a.jump ? a.jump + 5 : thing.feet || 10);
  }
  const moves = a => a.success.some(e => e.do === "move");
  // a leap: SRD 5.1 p. 85. Within the hero's jump there is nothing to roll; farther than that is an Athletics check that gets
  // harder by one for each foot (this table's own number: the rules leave it to the GM)
  function leap(k, a, s) {
    if (!a.jump) return null;
    const strength = Number((k.sh.abil || {}).str) || 10, sheet = k.derived && k.sh.build && k.derived.abilities && k.derived.abilities.str ? k.derived.abilities.str.score : null;
    const can = Rules.jumpFeet(sheet || strength, !k.it || k.moved() >= 10), over = a.jump - can;
    return { can, sure: over <= 0, dc: Rules.dcOf(a, s) + Math.max(0, over), wide: over > 20 };
  }
  const used = (k, a) => (a.repeat === "once" ? !!((looked().used || {})[a.key]) : a.repeat === "encounter" ? !!(k.it && (k.it.improv || []).includes(useKey(k, a))) : false);
  const useKey = (k, a) => (a.thingId ? a.key : a.key + "|" + k.sh.id); // a thing by itself, a trick by each hero
  const hurts = a => a.kind === "contest" || a.kind === "save" || a.kind === "attack" || [...a.success, ...a.failure].some(e => e.do === "damage" && e.to !== "self");
  const caught = (k, a, thing) => (a.area ? api.near(k.token.map, thing || k.target, a.area).filter(t => t !== k.token) : []);
  // why it cannot be done now, in words; "" when it can
  function why(k, a, thing, s) {
    const foe = k.target !== k.token, feet = (p, q) => api.feet(p, q, k.grid);
    if (thing && nowOf(k.token.map, thing) && s.reuse !== "free") return `The ${thing.name.replace(/^the /i, "")} is ${nowOf(k.token.map, thing)}.`;
    if (used(k, a)) return a.repeat === "once" ? "That has been done already." : "That works only once in a fight.";
    const blocked = k.blockedBy(a.cost === "movement" ? "free" : a.cost === "attack" ? "action" : a.cost, a.cost === "attack"); if (blocked) return blocked;
    if (k.it && a.cost === "movement" && !k.up) return "Wait for your turn.";
    if (thing) {
      const far = feet(k.token, thing), at = a.target === "object" || a.target === "terrain" ? Math.max(REACH, a.range) : REACH;
      if (a.near !== undefined ? feet(k.target, thing) > a.near : far > at) return a.near !== undefined ? `It has to stand next to the ${thing.name.replace(/^the /i, "")} first.` : `Move ${Math.max(5, Math.ceil((far - at) / 5 - 1e-6) * 5)} ft closer to the ${thing.name.replace(/^the /i, "")} first.`;
    }
    if (a.target === "creature") {
      if (!foe) return "Choose who first.";
      if (!api.standing(k.target)) return "It is down already.";
      if (k.dist > a.range || k.walled) return k.tooFar(a.range);
      if (a.bigger !== undefined && api.size(k.target) > api.size(k.token) + a.bigger) return "It is too big for that.";
    }
    if (!k.it && a.success.every(e => e.do === "shaky" || e.do === "opening")) return "That helps once a fight has begun.";
    if (moves(a) || a.feet) {
      if (api.stuck(k.token)) return "You cannot move right now.";
      const to = moves(a) ? landing(k, a, thing) : null, jump = leap(k, a, s), need = a.cost === "movement" || !to ? a.feet || 0 : (a.feet || 0) + Math.round(feet(k.token, to) / 5) * 5;
      if (jump && jump.wide) return `That is too wide to jump: ${a.jump} feet, and your best leap is ${jump.can}.`;
      if (moves(a) && !to) return "There is nowhere to land.";
      if (to && api.wall(k.token, to)) return "A wall is in the way.";
      if (k.it && k.moveLeft() < need) return `That takes ${need} feet of movement. You have ${Math.floor(k.moveLeft())} left.`;
    }
    return "";
  }
  // who a hostile thing is done to when there is no fight yet: they join it, and it is done on the hero's own turn
  function begins(k, a, thing) {
    if (k.it || !hurts(a) || !k.starts()) return "";
    const foes = [...new Set([...(k.target !== k.token && api.isFoe(k.target) ? [k.target] : []), ...caught(k, a, thing).filter(t => api.isFoe(t) && api.standing(t))])];
    if (!foes.length) return "";
    if (k.target !== k.token && api.isFoe(k.target)) return k.declare();
    api.startFight(k.token.map, foes, `${k.sh.name} is trying something. The heroes are rolling initiative.`);
    return "Roll initiative! Then do it on your turn.";
  }

  // ----- doing it -----
  function run(k, a, thing, s, ask) {
    const off = why(k, a, thing, s); if (off) return { message: off };
    const war = begins(k, a, thing); if (war) return { message: war };
    const { sh, token, target } = k, map = token.map, foe = target !== token, jump = leap(k, a, s), dc = jump ? jump.dc : Rules.dcOf(a, s, heroDc(k, a)), to = moves(a) ? landing(k, a, thing) : null;
    // the cost is paid whatever comes of it
    if (a.cost === "attack") k.swing(); else if (a.cost !== "movement") k.spend(a.cost, "improvised");
    if (k.it && a.feet) k.walk(a.feet);
    const g = game();
    const effects = [...a.success, ...a.failure], marks = effects.some(e => e.do === "spot"); // a thing that is used up says so itself
    if (a.repeat === "once" && !marks && !(ask && a.key.startsWith("ask:"))) g.used[a.key] = 1;
    if (a.repeat === "encounter" && k.it) k.it.improv = [...(k.it.improv || []), useKey(k, a)].slice(-200);
    const rec = { id: id(), at: Date.now(), map, hero: sh.name, name: a.name, ...(ask && ask.said ? { said: ask.said } : {}), by: ask ? "DM" : a.source || (a.key || "").split(":")[0], ruling: jump && jump.sure ? `${a.jump} feet, within a leap of ${jump.can}` : Rules.rollWords({ ...a, dc }, s, dc) };
    let won = true, missed = 0, text = "";
    if (foe && api.isFoe(target)) api.ready(target);
    const label = `${sh.name}: ${a.name}`, asked = a.mode === "normal" ? null : a.mode;
    if (a.kind === "check" && !(jump && jump.sure)) {
      const r = k.check(a.skill, a.ability, asked); won = r.total >= dc; missed = dc - r.total; rec.roll = r.total;
      api.chat({ who: k.who, roll: r, label: `${label} (${a.skill || Rules.ABILITIES[a.ability]}, DC ${dc})` });
    } else if (a.kind === "contest") {
      // SRD 5.1 p. 77: the higher total wins, and a tie leaves things as they were
      const r = k.check(a.skill, a.ability, asked), vs = api.best(target, a.vs), theirs = api.rollFor(target, vs); won = r.total > theirs.total; missed = theirs.total - r.total + 1; rec.roll = r.total; rec.against = theirs.total;
      api.chat({ who: k.who, roll: r, label: `${label} (${a.skill || Rules.ABILITIES[a.ability]} against ${vs.skill})` });
      api.told(target, `${api.spoken(target)} resists with ${vs.skill}: ${theirs.total}.`);
    } else if (a.kind === "save") {
      const r = api.save(target, a.save, dc); won = !r.made; rec.roll = r.total; missed = 0;
    } else if (a.kind === "attack") {
      const dmg = a.success.find(e => e.do === "damage" && e.to === "target"), bonus = k.mod(a.ability) + (a.trained ? k.prof : 0), more = k.mod(a.ability);
      const expr = dmg ? Rules.dangerDice(dmg.dice, k.level) + (more ? (more > 0 ? "+" : "") + more : "") : "0", close = k.dist <= 5 && a.range <= 10; let hit = false;
      text = k.strike({ name: a.name.toLowerCase(), bonus, expr, type: dmg ? dmg.type : "bludgeoning", melee: close, finesse: false, asked, quiet: !dmg, shot: close ? null : { long: k.dist > 20 }, landed: () => { hit = true; } });
      won = hit;
    }
    const near = !won && s.nearMiss && a.partial && missed > 0 && missed <= a.partial.within && (a.kind === "check" || a.kind === "contest");
    const list = won ? a.success.filter(e => !(a.kind === "attack" && e.do === "damage" && e.to === "target")) : near ? a.partial.effects : a.failure;
    const lines = list.map(e => effect(k, a, thing, e, { to, s, dc })).filter(Boolean);
    const head = a.kind === "attack" ? "" : won ? (jump ? `${sh.name} clears the ${a.jump} feet!` : `${sh.name}: ${a.name}. It works!`) : near ? `${sh.name}: ${a.name}. It half works.` : `${sh.name}: ${a.name}. It does not work.`;
    // what happened is one sentence for the table: the roll, then what came of it
    const whole = [head, ...lines].filter(Boolean).join(" ");
    if (whole) api.say(whole, map);
    rec.outcome = [text, whole].filter(Boolean).join(" ").slice(0, 400); rec.won = won; if (near) rec.half = true;
    g.log = [...g.log, rec].slice(-LOG);
    return { message: rec.outcome || "Done.", won, half: !!near };
  }
  // one thing a ruling does. Answers what the table is told of it.
  function effect(k, a, thing, e, x) {
    const { sh, token, target } = k, on = e.to === "self" ? token : target, map = token.map;
    if (e.do === "tell") return e.text;
    if (e.do === "spot") { if (thing) { const g = game(); (g.now[map] = g.now[map] || {})[thing.id] = e.now || "used"; if (e.stays) delete g.now[map][thing.id]; } return ""; }
    if (e.do === "move") { if (!x.to) return ""; const feet = Math.round(api.feet(token, x.to, k.grid) / 5) * 5; if (k.it && a.cost !== "movement" && feet) k.walk(feet); return api.place(token, x.to); }
    if (e.do === "push") return target === token ? "" : api.push(target, token, e.feet);
    if (e.do === "fall") { if (on === token && thing && a.jump) api.set(token, thing); else if (on !== token && thing) api.set(on, thing.to || thing); return api.fall(on, e.feet) || ""; }
    if (e.do === "shaky") { const o = k.targetEntry(); if (o) o.shaken = true; return o ? `${api.capital(api.spoken(target))} is thrown off: its next attack is shaky.` : ""; }
    if (e.do === "opening") { const o = k.targetEntry(); if (o) o.helped = "improvised"; return o ? `The next attack on ${api.spoken(target)} has advantage.` : ""; }
    if (e.do !== "damage" && e.do !== "condition") return "";
    if (e.to === "area") {
      const all = caught(k, a, thing), amount = e.do === "damage" ? api.roll(Rules.dangerDice(e.dice, k.level)).total : 0;
      if (!all.length) return "Nobody stands there.";
      return all.map(t => { const r = api.save(t, a.areaSave, a.areaDc); if (e.do === "condition") return r.made ? "" : api.condition(t, e.cond, e.rounds, sh); const n = r.made ? (e.half ? Math.floor(amount / 2) : 0) : amount; return n ? api.hurt(t, n, e.type) : `${api.capital(api.spoken(t))} gets out of the way.`; }).filter(Boolean).join(" ");
    }
    if (e.do === "damage") return api.hurt(on, api.roll(Rules.dangerDice(e.dice, k.level)).total, e.type);
    return api.condition(on, e.cond, e.rounds, sh);
  }

  // ----- what a player's screen is told -----
  const openAsk = heroId => (looked().asks || []).filter(x => x.heroId === heroId);
  const thingOf = (url, a) => (a.thingId ? thingsOn(url).find(t => t.id === a.thingId) || null : null);
  // what would hurt a hero or an ally on purpose is not a player's to pick: only a DM's own ruling does that. (A push is, and so
  // is a fire that catches whoever stands near it: the guide says both.)
  const harmsFriend = (k, a) => k.target !== k.token && !api.isFoe(k.target) && a.target === "creature" && (a.kind === "attack" || [...a.success, ...a.failure, ...((a.partial || {}).effects || [])].some(e => (e.do === "damage" || e.do === "fall") && e.to !== "self" && e.to !== "area"));
  const offered = k => { const s = settings(), here = nearest(k, thingsOn(k.token.map).filter(t => !t.hidden && api.sees(k.token, t))); return { s, here, list: [...rulings().filter(a => !a.thing || here.some(t => t.kind === a.thing)), ...(s.suggestions ? here.flatMap(t => Rules.actionsOfThing(t, s)) : [])].filter(a => usable(a, s) && !harmsFriend(k, a)) }; };
  function row(k, a, s, thing) {
    const d = Rules.describe({ ...a, ...(a.jump ? { dc: leap(k, a, s).dc } : {}) }, s, { level: k.level, heroDc: heroDc(k, a) }), jump = leap(k, a, s), hit = caught(k, a, thing).filter(t => !t.hidden).map(t => t.name);
    if (jump && jump.sure) d.roll = `No roll: you can leap ${jump.can} feet`;
    const off = why(k, a, thing, s);
    return { key: a.key, name: a.name, ...(a.say ? { say: a.say } : {}), ...d, target: a.target, ...(thing ? { thing: thing.name } : {}), ...(hit.length ? { hits: hit.slice(0, 8) } : {}), ...(off ? { off } : {}) };
  }
  function look(k, said) {
    const { s, here, list } = offered(k), there = !api.noDM(), words = String(said || "").slice(0, 300);
    if (!s.on) return { on: false, note: "The DM has switched this off for this game." };
    if (!there && s.dmless === "off") return { on: true, note: "The DM has to be here for this.", choices: [], asks: openAsk(k.sh.id).map(shownAsk(k, s)) };
    const m = words ? Rules.match(words, list, here).map(x => x.key) : [], power = words && s.classProtection ? Rules.wordsOfPower(words) : null;
    const rows = list.filter(a => a.target !== "creature" || k.target !== k.token).map(a => row(k, a, s, thingOf(k.token.map, a)));
    rows.sort((a, b) => (m.includes(b.key) - m.includes(a.key)) || (m.indexOf(a.key) - m.indexOf(b.key)) || (!!a.off - !!b.off) || (!!b.thing - !!a.thing));
    return { on: true, dm: there, freeText: s.freeText, approval: s.approval, choices: rows.slice(0, 24), ...(words ? { said: words, matched: m.slice(0, 6) } : {}), ...(power ? { note: powerNote(power) } : {}), asks: openAsk(k.sh.id).map(shownAsk(k, s)),
      things: here.map(t => ({ id: t.id, name: t.name, kind: t.kind, feet: Math.round(api.feet(k.token, t, k.grid)), x: t.x, y: t.y, ...(nowOf(k.token.map, t) ? { now: nowOf(k.token.map, t) } : {}) })) };
  }
  const powerNote = p => (p.of ? `That sounds like ${p.power}, which is what ${p.of} can do. If your hero can do it, it is among your moves.` : `No rule allows ${p.power}. Try to describe what your hero does instead.`);
  const shownAsk = (k, s) => x => {
    const out = { id: x.id, said: x.said, status: x.status, ...(x.note ? { note: x.note } : {}) };
    if (x.status !== "ruled") return out;
    const kk = api.with(k, x.targetId), a = askRuling(x), thing = thingFor(kk || k, x, a);
    if (!kk || (!thing && (x.thingId || a.thingId))) return { ...out, ruling: Rules.describe(a, s, { level: k.level }), off: "It is not here any more." };
    return { ...out, ruling: { ...row(kk, a, s, thing), key: undefined }, ...(why(kk, a, thing, s) ? { off: why(kk, a, thing, s) } : {}) };
  };
  const askRuling = x => ({ ...x.ruling, key: x.ruling.key || "ask:" + x.id });
  const thingFor = (k, x, a) => { const t = x.thingId || a.thingId; return t ? thingsOn(k.token.map).find(q => q.id === t) || null : null; };

  // ----- the player's part -----
  function ask(k, input) {
    const { s, list } = offered(k), said = String(input.said || "").replace(/\s+/g, " ").trim().slice(0, 300), sh = k.sh;
    const known = input.key ? list.find(a => a.key === input.key) : null;
    if (!s.on) return { message: "The DM has switched this off for this game." };
    if (!known && !s.freeText) return { message: "Choose one of the ideas on the list." };
    if (!known && said.length < 3) return { message: "Say what your hero does first." };
    const g = game(), thing = known ? thingOf(k.token.map, known) : thingsOn(k.token.map).find(t => t.id === input.thingId && !t.hidden) || null, power = s.classProtection ? Rules.wordsOfPower(said) : null;
    // one question at a time from each hero: a new one takes the place of the last
    g.asks = [...g.asks.filter(x => x.heroId !== sh.id), { id: id(), at: Date.now(), map: k.token.map, heroId: sh.id, hero: sh.name, said: said || known.name, status: "open", ...(k.target !== k.token ? { targetId: k.target.id, target: k.target.name } : {}), ...(thing ? { thingId: thing.id, thing: thing.name } : {}),
      ...(known ? { ruling: clone({ ...known }) } : {}), ...(power ? { warn: `This sounds like ${power.power}${power.of ? `, which is ${power.of}'s own` : ""}.` } : {}) }].slice(-ASKS);
    api.note(`${sh.name} wants to try something cool: ${said || known.name}`);
    return { message: api.noDM() ? "No DM is at the table to rule on that. Pick one of the ideas below, or say it in other words." : "The DM has been asked." };
  }
  // the ruling a press means, carried out or put to the DM first
  function perform(k, input) {
    const { s, list } = offered(k), a = list.find(x => x.key === input.key);
    if (!s.on) return { message: "The DM has switched this off for this game." };
    if (!a) return { message: "You cannot do that now." };
    const thing = thingOf(k.token.map, a), there = !api.noDM();
    if (!there && s.dmless === "off") return { message: "The DM has to be here for this." };
    const off = why(k, a, thing, s); if (off) return { message: off };
    if (there && s.approval === "always") return ask(k, { key: a.key, said: input.said });
    return run(k, a, thing, s, null);
  }
  function performAsked(k, x) {
    if (x.status !== "ruled") return { message: x.status === "no" ? "The DM said no to that." : "The DM has not answered yet." };
    const s = settings(), a = askRuling(x), kk = api.with(k, x.targetId);
    if (!kk) return { message: "It is not here any more." };
    const thing = thingFor(kk, x, a); if (!thing && (x.thingId || a.thingId)) return { message: "It is not here any more." }; // the thing was taken away, or the hero has left its map
    const before = kk.it, r = run(kk, a, thing, s, x);
    // done: a ruling is for one try, unless the DM said it may be done again. (Rolling initiative first is not a try.)
    if (r.won !== undefined && a.repeat !== "repeat") { const g = game(); g.asks = g.asks.filter(q => q.id !== x.id); }
    return { ...r, fight: !before };
  }

  // ----- the DM's part -----
  const dmAsk = x => ({ ...x, propose: x.ruling || { ...Rules.propose(x.said, x.targetId ? "creature" : x.thingId ? "object" : "self") } });
  function rule(input) {
    const g = game(), x = g.asks.find(q => q.id === input.id); if (!x) throw new Error("That question is not open any more.");
    const note = String(input.note || "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (input.answer === "no") { x.status = "no"; delete x.ruling; if (note) x.note = note; else delete x.note; g.log = [...g.log, { id: id(), at: Date.now(), map: x.map, hero: x.hero, name: x.said, by: "DM", ruling: "Not allowed", outcome: note || "The DM said no.", won: false }].slice(-LOG); api.say(`The DM says no to ${x.hero}: ${x.said}.${note ? " " + note : ""}`, x.map); return {}; }
    // what the DM sends is a ruling like any other; a DM may allow one without a roll, whatever the setting
    const r = Rules.readAction({ ...(input.ruling || dmAsk(x).propose), name: (input.ruling && input.ruling.name) || x.said }, { ...settings(), autoSuccess: true });
    if (!r.action) throw new Error(r.errors.join(" "));
    x.ruling = { ...(x.ruling && x.ruling.key && input.ruling === undefined ? x.ruling : r.action), ...(x.ruling && x.ruling.key ? { key: x.ruling.key, ...(x.ruling.thingId ? { thingId: x.ruling.thingId } : {}), ...(x.ruling.jump ? { jump: x.ruling.jump } : {}) } : {}) };
    x.status = "ruled"; if (note) x.note = note; else delete x.note;
    let kept = "";
    if (input.keep === true && !x.ruling.key) { const a = { ...clone(r.action), id: Rules.idOf(r.action.name) || "ruling", source: "table" }; delete a.guarded; g.actions = [...g.actions.filter(q => q.id !== a.id), a].slice(-100); kept = " Every hero can try it from now on."; }
    const d = Rules.describe(x.ruling, settings());
    api.say(`The DM's ruling for ${x.hero}: ${x.ruling.name}. ${d.roll}, ${d.cost}.${kept}`, x.map);
    return x.ruling.guarded ? { message: x.ruling.guarded + " You allowed it: your word counts." } : {};
  }
  function set(input) {
    const g = game(), s = settings();
    if (input.settings !== undefined) g.settings = input.settings === null ? {} : { ...g.settings, ...Rules.readSettings(input.settings) };
    if (input.action !== undefined) { const r = Rules.readAction(input.action, { ...s, autoSuccess: true }); if (!r.action) throw new Error(r.errors.join(" ")); g.actions = [...g.actions.filter(a => a.id !== r.action.id && a.id !== input.replaces), r.action].slice(-100); return { action: r.action, ...(r.action.guarded ? { message: r.action.guarded + (s.classProtection ? " Players are not offered it while class features are protected." : "") } : {}) }; }
    if (input.removeAction !== undefined) { g.actions = g.actions.filter(a => a.id !== input.removeAction); return {}; }
    if (input.map !== undefined) {
      if (!api.validMap(input.map)) throw new Error("There is no such map.");
      const url = input.map, mine = () => (g.things[url] = (g.things[url] || []).filter(isObject));
      if (input.thing !== undefined) {
        const r = Rules.readThing(input.thing, { ...s, autoSuccess: true }); if (!r.thing) throw new Error(r.errors.join(" "));
        const taken = new Set(thingsOn(url).map(t => t.id)); let tid = r.thing.id; if (!tid) { const base = Rules.idOf(r.thing.name) || "thing"; tid = base; for (let n = 2; taken.has(tid) || mine().some(t => t.id === tid); n++) tid = `${base.slice(0, 55)}-${n}`; }
        if (mine().length >= 60) throw new Error("There are 60 things on this map already.");
        g.things[url] = [...mine().filter(t => t.id !== tid), { ...r.thing, id: tid }]; return { thing: { ...r.thing, id: tid } };
      }
      if (input.removeThing !== undefined) { const tid = String(input.removeThing), theirs = [...drawnOn(url), ...(own(campaign().things, api.mapName(url)) || [])].some(t => t.id === tid); g.things[url] = [...mine().filter(t => t.id !== tid), ...(theirs ? [{ id: tid, gone: true }] : [])]; if (g.now[url]) delete g.now[url][tid]; return {}; }
      if (input.restoreThing !== undefined) { // what was taken away is there again, as the drawing or the campaign has it
        const tid = String(input.restoreThing), rest = mine().filter(t => !(t.id === tid && t.gone)); g.things[url] = rest;
        if (!thingsOn(url).some(t => t.id === tid)) { const u = drawnOn(url).find(t => t.id === tid); if (u) { const { drawn, ...t } = u; g.things[url] = [...rest, t]; } } return {};
      }
      if (input.reset !== undefined) { // as it was: the brazier stands again
        if (input.reset === "all") { delete g.now[url]; for (const t of thingsOn(url)) for (const a of Rules.actionsOfThing(t)) delete g.used[a.key]; }
        else { if (g.now[url]) delete g.now[url][input.reset]; for (const key of Object.keys(g.used)) if (key.startsWith(`thing:${input.reset}:`)) delete g.used[key]; }
      }
    } else if (input.reset === "all") g.used = {};
    return {};
  }
  function drop(heroId, askId) { const g = game(); g.asks = g.asks.filter(x => !(x.id === askId && (heroId === null || x.heroId === heroId))); }
  // what the strength of a ruling is measured with (engine/improvised-simulate.js): the hero's own attack, and what the creature resists with
  const yard = (heroId, targetId) => ({ hero: api.yardHero(heroId), foe: targetId ? api.yardFoe(targetId) : null });
  // everything the DM's panel shows; layers apart, so that it can say what comes from the campaign
  function dmView(url) {
    const c = campaign(), g = looked(), theirs = [...drawnOn(url), ...(own(c.things, api.mapName(url)) || [])], mine = ((g.things || {})[url] || []);
    return { settings: settings(), own: { game: Rules.readSettings(g.settings), campaign: c.settings }, map: url, mapName: api.mapName(url), things: thingsOn(url).map(t => ({ ...t, from: mine.some(q => q.id === t.id) ? "game" : t.drawn ? "room" : "campaign", ...(nowOf(url, t) ? { now: nowOf(url, t) } : {}) })), taken: [...mine, ...(own(c.things, api.mapName(url)) || [])].filter(t => t.gone).map(t => theirs.find(q => q.id === t.id && !q.gone)).filter(Boolean).map(t => ({ id: t.id, name: t.name })),
      actions: rulings().map(a => ({ ...a, from: a.key.startsWith("built:") ? "rules" : (g.actions || []).some(q => q.id === a.id) ? "game" : c.actions.some(q => q.id === a.id) ? "campaign" : "homebrew" })), yard: api.yards(url), asks: (g.asks || []).map(dmAsk), log: (g.log || []).slice(-50).reverse() };
  }
  // what goes with every update: a player only whether it is on and what became of their question, the DM who is asking
  function shown(c, heroId) {
    const s = settings(), asks = looked().asks || [];
    if (c.dm) return { on: s.on, ...(asks.length ? { asks: asks.map(x => ({ ...dmAsk(x), ...(x.status === "open" ? { yard: yard(x.heroId, x.targetId) } : {}) })) } : {}) };
    const mine = asks.filter(x => x.heroId === heroId); return { on: s.on, ...(mine.length ? { asks: mine.map(x => ({ id: x.id, status: x.status })) } : {}) };
  }
  // a campaign's file made of the campaign's own and what this game added (the Campaign Creator and "Send to the campaign")
  function together(nameOf) {
    const c = clone(campaign()), g = looked(), out = { version: Rules.VERSION, settings: { ...c.settings, ...Rules.readSettings(g.settings) }, actions: [...c.actions.filter(a => !(g.actions || []).some(q => q.id === a.id)), ...clone(g.actions || [])], things: c.things };
    for (const url of Object.keys(g.things || {})) { const name = nameOf(url); if (!name) continue; const drawn = new Set(drawnOn(url).map(t => t.id)), before = own(c.things, name) || [], mine = (g.things[url] || []).filter(isObject), over = new Set(mine.map(t => t.id)), list = clone([...before.filter(t => !over.has(t.id)), ...mine].filter(t => !t.gone || drawn.has(t.id))); if (list.length) // (what is drawn is in the room already: only what was changed of it goes along)
      out.things[name] = list; else delete out.things[name]; }
    return out;
  }
  // what "together" put into the campaign is not kept twice; a map without a name of its own could not go there, and stays
  function moved(nameOf) { const g = S().improv; if (isObject(g)) Object.assign(g, { settings: {}, actions: [], things: Object.fromEntries(Object.entries(g.things || {}).filter(([url]) => !nameOf(url))) }); }
  return { moved, look, ask, perform, performAsked, rule, set, drop, dmView, shown, together, settings, thingsOn, campaign, find: x => (looked().asks || []).find(q => q.id === x) || null, forget: () => { cache.at = 0; cache.root = null; } };
}
module.exports = Object.freeze({ create });
