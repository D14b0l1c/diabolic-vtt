"use strict";
// Diabolic VTT - playing without a DM: what a hero's class, people and feats do in play, the lasting help and harm they
// leave behind ("boons" on heroes, timed conditions), saving throws, rests and the monsters' special moves. server.js
// gives it the game through `api`; it keeps everything it must remember in api.state(). A DM who is there can still change
// any of it with the ordinary tools.
const Save = require("./save-rules.js");
const Beasts = require("./beast-forms.js");
const Spells = require("./spell-outcomes.js");
const Moves = require("./monster-moves.js");
const Granted = require("./essence-powers.js");
const Play = require("./encounter-play.js");
const Options = require("./hero-options.js");

const UNDEAD = /zombie|skeleton|ghost|ghoul|wraith|wight|vampire|spirit|specter|banshee|reaper|undead|mummy|horseman/i;
const UNHOLY = /zombie|skeleton|ghost|ghoul|wraith|wight|vampire|spirit|specter|banshee|reaper|undead|mummy|demon|devil|fiend/i;
const WILD = /cat|wolf|bear|dog|bat|rat|beast|spider|plant|vine|pumpkin|tree/i;
// conditions that do not outlast a fight
const PASSING = ["prone", "frightened", "grappled", "restrained", "stunned", "incapacitated", "blinded", "deafened", "paralyzed", "charmed", "invisible", "poisoned"];
const SLOT_COST = { 1: 2, 2: 3, 3: 5, 4: 6, 5: 7 };
const DRAGON = { black: "acid", blue: "lightning", brass: "fire", bronze: "lightning", copper: "acid", gold: "fire", green: "poison", red: "fire", silver: "cold", white: "cold" };

function create(api) {
  const S = () => api.state();
  const roll = (expr, mode) => api.roll(expr, mode);
  const dice = expr => roll(expr).total;
  // the helps given in play, and after them the lasting ones a campaign's own powers give this hero (api.lasting: an absorbed
  // Essence's advantage, resistance and the like; never stored, so nothing here ends them)
  const list = sheetId => [...((S().boons || {})[sheetId] || []).filter(b => !b.conc || api.holds(b.conc.by, b.conc.name)), ...(api.lasting ? api.lasting(sheetId) : [])];
  const boons = sh => (sh ? list(sh.id) : []);
  const sum = (sh, key) => boons(sh).reduce((n, b) => n + (Number(b[key]) || 0), 0);
  const first = (sh, key) => boons(sh).find(b => b[key] !== undefined && b[key] !== false);
  // what a monster takes of damage a power deals by itself: the villain's own rules, then what the monster resists or shrugs off
  const dealt = (m, n, type) => api.harm(api.taken ? api.taken(m, n, type) : n, type, api.numbers(m).defenses).amount;
  const all = (sh, key) => boons(sh).flatMap(b => b[key] || []);
  function give(sh, boon) {
    drop(sh, boon.name); // the same help again does not stack
    const map = (S().boons = S().boons || {});
    map[sh.id] = [...(map[sh.id] || []), boon].slice(-30);
    if (boon.maxHp) { sh.hpMax += boon.maxHp; sh.hp += boon.maxHp; sh.rev = (sh.rev || 0) + 1; }
    if (boon.temp) { const t = /d/.test(String(boon.temp)) ? dice(String(boon.temp)) : Number(boon.temp); sh.temp = Math.max(sh.temp || 0, t); sh.rev = (sh.rev || 0) + 1; }
  }
  function drop(sh, name) {
    const map = S().boons;
    if (!map || !map[sh.id]) return;
    const gone = map[sh.id].find(b => b.name === name);
    if (gone && gone.maxHp) { sh.hpMax -= gone.maxHp; sh.hp = Math.min(sh.hp, sh.hpMax); sh.rev = (sh.rev || 0) + 1; }
    map[sh.id] = map[sh.id].filter(b => b.name !== name);
  }
  const shapeOf = sh => (sh && (S().shapes || {})[sh.id]) || null;
  const beastOf = sh => { const s = shapeOf(sh); return s ? Beasts.BEASTS.find(b => b.id === s.beast) : null; };
  const tokensOn = map => S().tokens.filter(t => t.map === map);
  const heroesNear = (token, feet) => tokensOn(token.map).filter(t => !t.hidden && api.heroSheetOf(t) && api.feet(token, t, api.grid(token.map)) <= feet);
  const foesNear = (token, feet) => tokensOn(token.map).filter(t => api.isFoe(t) && !t.hidden && api.standing(t) && api.feet(token, t, api.grid(token.map)) <= feet);
  const feats = sh => api.featsOf(sh);
  // a helping number: "d4" is rolled, "1" is added as it is
  const die = v => (/d/.test(String(v)) ? dice(String(v).startsWith("d") ? "1" + v : String(v)) : Number(v) || 0);
  const score = (sh, a) => Math.floor((Number((sh.abil || {})[a] ?? 10) - 10) / 2);

  // ----- numbers boons change -----
  function stat(token, name, value) {
    const sh = token && api.heroSheetOf(token);
    if (!sh) return value;
    const beast = beastOf(sh);
    if (name === "ac") {
      let v = beast ? beast.ac : value;
      const base = first(sh, "acBase");
      if (!beast && base) v = Math.max(v, base.acBase + score(sh, "dex"));
      const min = first(sh, "acMin"); if (min) v = Math.max(v, min.acMin);
      return v + sum(sh, "ac");
    }
    if (name === "speed") {
      let v = beast ? beast.speed : value;
      const known = feats(sh); // a feat read from a hand-filled sheet's text: the speed typed there already holds it
      v += sum(sh, "speed") + (known.has("mobile") && !(known.typed && known.typed.has("mobile")) ? 10 : 0);
      const fly = first(sh, "fly"); if (fly) v = Math.max(v, fly.fly);
      return v;
    }
    return value;
  }
  // "adv" when a lasting help gives advantage on this check (any check, or the ones it names), else null
  // a raging hero has it on every Strength check: the shove, the grab, breaking free
  const ragingNow = sh => { const t = api.sheetToken(sh), it = t && (S().init || {})[t.map], o = it && it.order.find(x => x.tokenId === t.id); return !!(o && o.raging); };
  const checkMode = (sh, ability, skill) => (first(sh, "checkAdv") || Granted.checkAdv(boons(sh), ability, skill) || (ability === "str" && ragingNow(sh)) ? "adv" : null);
  // advantage on the roll for who goes first
  const initAdv = token => { const sh = token && api.heroSheetOf(token); return !!sh && (!!Save.has(api.derived(sh), "feral-instinct") || !!first(sh, "initAdv")); };

  // ----- saving throws -----
  function auraFor(sh, token) {
    let aura = 0, courage = false, devotion = false;
    for (const t of token ? heroesNear(token, 10) : []) {
      const p = api.heroSheetOf(t); if (!p || !(p.hp > 0)) continue;
      const d = api.derived(p), lv = Save.level(d, "paladin");
      // the sheet's own number already holds the paladin's own aura
      if (lv >= 6 && p !== sh) aura = Math.max(aura, Math.max(1, score(p, "cha")));
      if (lv >= 10) courage = true;
      if (Save.has(d, "aura-of-devotion")) devotion = true;
    }
    return { aura, courage, devotion };
  }
  function contextOf(sh, token) {
    const it = token && S().init[token.map], o = it && it.order.find(x => x.tokenId === token.id);
    return { raging: !!(o && o.raging), conds: (token && token.conds) || [], boons: all(sh, "immune"), saveAdv: all(sh, "saveAdv"), saveAdvCond: all(sh, "saveAdvCond"), resist: all(sh, "resist"), ...auraFor(sh, token) };
  }
  // a hand-filled hero's traits from its people line and features text count as a built hero's features do
  const shrugs = (m, cond) => !!api.shrugs && api.shrugs(m, cond); // a condition this monster can never have
  const traited = sh => { const d = api.derived(sh), more = Options.traits(sh).filter(id => !Save.has(d, id)); return more.length ? { ...(d || {}), features: [...((d && d.features) || []), ...more.map(id => ({ id }))] } : d; };
  // one saving throw of a hero. move: { abil, dc, cond, magic, type, source }. Uses up "help on the next one" boons.
  function save(sh, token, move) {
    const ctx = contextOf(sh, token), derived = traited(sh);
    if (move.cond && !move.dice && Save.immune(derived, move.cond, { ...ctx, source: move.source })) return { made: true, immune: true, total: 0 };
    const why = Save.advantages(derived, move, ctx);
    let add = api.saveBonus(sh, move.abil) + Save.bonus(derived, move, ctx);
    for (const b of boons(sh).filter(b => b.save !== undefined)) { add += die(b.save); if (b.once) drop(sh, b.name); }
    const rules = token ? api.conditionRoll("save", move.abil, token, null, why.length ? "adv" : null) : { mode: why.length ? "adv" : null, autoFail: null, bonus: 0 };
    const r = roll(api.d20Plus(add + (rules.bonus || 0)), rules.mode);
    // indomitable might: a barbarian's Strength is never below its score
    const floor = move.abil === "str" && Save.has(derived, "indomitable-might") ? Number((sh.abil || {}).str) || 0 : 0;
    const total = Math.max(r.total, floor);
    // two dice, and why: the trait, feature or help that gives them
    const two = rules.mode === "adv" && why.length ? ` with two dice (${why.join(", ")})` : "";
    api.say(`${sh.name} rolls a ${String(move.abil).toUpperCase()} save${two}: ${r.nat} on the die, ${total} in all.`, token && token.map);
    return { made: !rules.autoFail && total >= move.dc, total, nat: r.nat };
  }
  // what a hero may spend to roll a failed save again
  function rerolls(sh) {
    const derived = api.derived(sh), out = [];
    const offer = (key, id, max, label, sub) => { if (Save.has(derived, id) && api.uses(sh, derived, id, max).left > 0) out.push({ key, id, max, label, sub }); };
    offer("indomitable", "indomitable", 1, "Never give up!", "Indomitable: roll that again");
    if (Save.has(derived, "diamond-soul") && api.uses(sh, derived, "ki", Save.level(derived, "monk")).left > 0) out.push({ key: "diamond", id: "ki", max: Save.level(derived, "monk"), label: "Diamond Soul", sub: "Spend 1 ki and roll again" });
    offer("ownluck", "dark-ones-own-luck", 1, "Dark One's luck", "Add a d10 to it");
    if (feats(sh).has("lucky") && api.uses(sh, derived, "lucky", 3).left > 0) out.push({ key: "lucky", id: "lucky", max: 3, label: "Use your luck", sub: "Roll that again" });
    return out;
  }
  // a reroll the hero chose: the result now
  function reroll(sh, token, move, result, key) {
    const r = rerolls(sh).find(x => x.key === key);
    if (!r) return result;
    api.uses(sh, api.derived(sh), r.id, r.max).spend();
    if (key === "ownluck") { const total = result.total + dice("1d10"); return { ...result, total, made: total >= move.dc }; }
    return save(sh, token, move);
  }
  // the save has been rolled: damage and condition are applied. Answers the sentence for the table.
  // amount: a number of the move's own type, or the parts of it: [{ type, amount }]
  function suffer(sh, token, move, result, amount) {
    if (result.immune) return `${sh.name} is not bothered at all.`;
    const derived = api.derived(sh), ctx = contextOf(sh, token), parts = Array.isArray(amount) ? amount : [{ type: move.type, amount: amount || 0 }];
    amount = parts.reduce((n, p) => n + p.amount, 0);
    const took = parts.reduce((n, p) => n + Save.taken(derived, p.type, Save.left(derived, move, result.made, p.amount), ctx), 0);
    // nothing to dodge: a fear that does not take hold is said as that, any other such power as shaken off
    const calm = result.made && !amount && move.cond ? (move.cond === "frightened" ? `${sh.name} is not afraid` : `${sh.name} shakes it off`) : "";
    let text = calm || (result.made ? `${sh.name} gets out of the way` : `${sh.name} is caught`);
    if (took) text += ` and takes ${took} damage`;
    else if (result.made && amount) text += " and takes nothing";
    text += "." + (took ? api.hurt(sh, took) : "");
    if (!result.made && move.cond && token && !Save.immune(derived, move.cond, { ...ctx, source: move.source })) {
      condition(token, move.cond, { rounds: move.rounds || 2, abil: move.abil, dc: move.dc, conc: move.conc, keep: move.keep, zone: move.zone });
      text += ` ${sh.name} is ${move.cond}.`;
    }
    // a cloud that takes the breath away: the action of this turn is gone
    if (!result.made && move.retch && token && !Save.immune(derived, "poisoned", { ...ctx, source: "poison" })) { api.retch(token); text += ` ${sh.name} can only cough and gasp this turn.`; }
    return text;
  }

  // ----- heroes and other people caught in an area (a friend's Fireball, a monster's) -----
  // Each makes its own save against damage that was rolled once for everybody. A player who can roll a failed save again is
  // asked first; what is still to come waits in that question (S().pendingHit). safe: the ids whose save is made anyway.
  function blast(map, move, ids, parts, safe = []) {
    const lines = [], queue = [...ids];
    while (queue.length) {
      const id = queue.shift(), token = tokensOn(map).find(t => t.id === id), sh = token && S().sheets.find(s => s.id === token.sheetId);
      if (!sh || ((sh.death || {}).f || 0) >= 3) continue;
      const result = safe.includes(token.id) ? { made: true, total: move.dc } : save(sh, token, move);
      if (!result.made && sh.hp > 0 && api.screenOf(sh.id) && !S().pendingHit) {
        const options = rerolls(sh);
        if (options.length) {
          api.prompt({ kind: "blast", map, sheetId: sh.id, tokenId: token.id, result, move, parts, safe, queue, text: `${move.name}: your save missed.`, options: [...options.map(({ key, label, sub }) => ({ key, label, sub })), { key: "take", label: "Keep it", sub: "" }] });
          break;
        }
      }
      lines.push(blasted(sh, token, move, result, parts));
    }
    if (lines.length) api.say(lines.join(" "), map);
    return lines.join(" ");
  }
  function blasted(sh, token, move, result, parts) {
    const text = suffer(sh, token, move, result, parts), from = !result.made && move.push && S().tokens.find(t => t.id === move.from);
    if (from) api.push(from, token, move.push);
    return text;
  }
  function blastAnswer(p, key) {
    delete S().pendingHit;
    const token = tokensOn(p.map).find(t => t.id === p.tokenId), sh = S().sheets.find(s => s.id === p.sheetId);
    let text = "";
    if (sh && token) { text = blasted(sh, token, p.move, key === "take" ? p.result : reroll(sh, token, p.move, p.result, key), p.parts); api.say(text, p.map); }
    return { message: [text, blast(p.map, p.move, p.queue, p.parts, p.safe)].filter(Boolean).join(" ") };
  }

  // ----- conditions that end by themselves -----
  function condition(token, cond, opt = {}) {
    token.conds = [...new Set([...(token.conds || []), cond])];
    S().timed = (S().timed || []).filter(x => !(x.tokenId === token.id && x.cond === cond));
    S().timed.push({ tokenId: token.id, map: token.map, cond, rounds: opt.rounds || 2, ...(opt.abil ? { abil: opt.abil, dc: opt.dc } : {}), ...(opt.keep ? { keep: true } : {}), ...(opt.zone ? { zone: opt.zone } : {}), ...(opt.conc ? { conc: opt.conc } : {}) });
    if (S().timed.length > 200) S().timed.shift();
  }
  function lift(token, cond) {
    token.conds = (token.conds || []).filter(c => c !== cond);
    if (S().timed) S().timed = S().timed.filter(x => !(x.tokenId === token.id && x.cond === cond));
  }
  // a creature's turn is over: it shakes off what it can
  function turnEnd(map, o) {
    const token = o && S().tokens.find(t => t.id === o.tokenId && t.map === map);
    if (!token) return;
    const sh = api.heroSheetOf(token);
    for (const x of (S().timed || []).filter(x => x.tokenId === token.id)) {
      x.rounds--;
      let over = x.rounds <= 0 || (x.conc && !api.holds(x.conc.by, x.conc.name));
      // a hero who is down or dead rolls nothing here
      if (!over && x.abil && !x.keep && !(sh && !(sh.hp > 0))) over = sh ? save(sh, token, { abil: x.abil, dc: x.dc, cond: x.cond }).made : api.monsterSave(token, x.abil) >= x.dc;
      if (over) { lift(token, x.cond); api.say(`${api.capital(api.spoken(token))} is no longer ${x.cond}.`, map); }
    }
    for (const k of ["shaky", "slow"]) if (token[k] && --token[k] <= 0) delete token[k];
  }
  function turnStart(map, o) {
    const token = o && S().tokens.find(t => t.id === o.tokenId && t.map === map), sh = token && api.heroSheetOf(token);
    if (!sh) return;
    const derived = api.derived(sh);
    // a rage lasts a minute: ten rounds after it began it is over
    if (o.raging) {
      const round = (S().init[map] || {}).round || 0;
      if (o.rageFrom === undefined) o.rageFrom = round;
      else if (round - o.rageFrom >= 10) { delete o.raging; delete o.frenzy; delete o.rageFrom; api.say(`${sh.name}'s rage ends: it lasts ten rounds.`, map); }
    }
    // a champion's second breath, and healing that goes on by itself
    let heal = 0;
    if (Save.has(derived, "survivor") && sh.hp > 0 && sh.hp <= sh.hpMax / 2) heal += 5 + Math.max(0, score(sh, "con"));
    // a number each turn, or dice ("1d4"); one with turns ends after that many
    if (sh.hp > 0) for (const b of boons(sh).filter(b => b.regen)) { heal += die(b.regen); if (b.turns && --b.turns <= 0) drop(sh, b.name); }
    if (heal) { const got = api.heal(sh, heal); if (got) api.say(`${sh.name} gets ${got} health back.`, map); }
    // the blazing light round a paladin
    const light = sh.hp > 0 && first(sh, "nimbus");
    if (light) for (const m of foesNear(token, 30)) { api.ready(m); const n = dealt(m, light.nimbus, "radiant"); if (n) api.say(`Holy light burns ${api.spoken(m)}.` + api.hurtMonster(m, n), map); }
  }
  function fightStart(map) {
    for (const t of tokensOn(map)) {
      delete t.usedMoves; delete t.turned; delete t.talked;
      const sh = api.heroSheetOf(t); if (!sh) continue;
      const derived = api.derived(sh);
      // a bard's and a monk's last reserves
      if (Save.has(derived, "superior-inspiration") && api.uses(sh, derived, "bardic-inspiration", 1).left <= 0) api.uses(sh, derived, "bardic-inspiration", 1).spend(-1);
      if (Save.has(derived, "perfect-self") && api.uses(sh, derived, "ki", 20).left <= 0) api.uses(sh, derived, "ki", 20).spend(-4);
    }
    delete S().moveRound;
  }
  function fightEnd(map) {
    const order = (S().init[map] || {}).order || [];
    for (const t of tokensOn(map)) {
      // a monster that was talked into peace leaves the fight for good: it counts as beaten (never one of the story's own foes)
      if (t.calmed && api.isFoe(t) && api.standing(t) && !(api.tooSet && api.tooSet(t))) { delete t.calmed; t.hp = 0; lift(t, "charmed"); api.say(`${api.capital(api.spoken(t))} wanders off in peace.`, map); }
      const sh = api.heroSheetOf(t), o = order.find(x => x.tokenId === t.id);
      if (sh && o && o.raging) { delete o.raging; delete o.frenzy; api.say(`${sh.name}'s rage ends with the fight.`, map); }
      if (sh) for (const b of boons(sh)) if (!b.until || b.until === "fight") drop(sh, b.name);
      // the weapons a hero threw: half of them are found again
      const found = sh && sh.hp > 0 && api.pickUp ? api.pickUp(sh) : "";
      if (found) api.say(found, map);
      for (const x of (S().timed || []).filter(x => x.tokenId === t.id)) if (PASSING.includes(x.cond)) lift(t, x.cond);
      if (sh) t.conds = (t.conds || []).filter(c => !["prone", "grappled", "restrained", "frightened"].includes(c));
    }
  }

  // ----- damage -----
  // Before a hero's health changes: a beast shape takes it first. Answers { amount, text }.
  function soak(sh, amount) {
    const shape = shapeOf(sh);
    if (!shape || amount <= 0) return { amount, text: "" };
    if (amount < shape.hp) { shape.hp -= amount; return { amount: 0, text: ` The ${shape.name} takes it.` }; }
    const over = amount - shape.hp; delete S().shapes[sh.id];
    return { amount: over, text: ` ${sh.name} turns back from the ${shape.name}.` };
  }
  // A hero has just dropped to 0: what keeps them up. Answers a sentence, or "".
  function dropped(sh) {
    const ward = first(sh, "deathWard");
    if (ward) { drop(sh, ward.name); sh.hp = 1; return ` A protecting spell keeps ${sh.name} up!`; }
    const derived = api.derived(sh), token = api.sheetToken(sh), it = token && S().init[token.map], o = it && it.order.find(x => x.tokenId === token.id);
    if (o && o.raging && Save.has(derived, "relentless-rage")) {
      const dc = 10 + 5 * (o.relentless || 0), r = save(sh, token, { abil: "con", dc });
      o.relentless = (o.relentless || 0) + 1;
      if (r.made) { sh.hp = 1; return ` ${sh.name} is too angry to fall!`; }
    }
    return "";
  }

  // ----- resting -----
  const quiet = map => !S().init[map] && !tokensOn(map).some(t => api.isFoe(t) && !t.hidden && api.standing(t));
  // The hit dice of a hero, the largest first: what its sheet says ("2d10 + 2d6"; "d12" alone is one for every level, or for
  // every level of the class that has that die), else the die of each class by its level (a built hero's classes, or the
  // class words of a hand-filled sheet's class line), else a d8 for each level.
  const CLASS_DIE = { barbarian: 12, fighter: 10, paladin: 10, ranger: 10, bard: 8, cleric: 8, druid: 8, monk: 8, rogue: 8, warlock: 8, sorcerer: 6, wizard: 6 };
  function hitDicePool(sh, derived) {
    const pool = [], level = Math.min(20, Math.max(1, Number(sh.level) || 1)), bare = [];
    const own = Object.entries(CLASS_DIE).map(([id, die]) => [die, Play.classLevel(sh, id)]).filter(x => x[1] > 0);
    const push = (die, n) => { for (let k = 0; k < n && pool.length < 20; k++) pool.push(die); };
    for (const m of String(sh.hitDice ?? "").matchAll(/(\d{1,2})?\s*d\s*(4|6|8|10|12)\b/gi)) { if (m[1]) push(Number(m[2]), Number(m[1])); else bare.push(Number(m[2])); }
    // a die written without a count: the levels of the classes that roll it, else the levels not yet counted
    for (const die of bare) push(die, bare.length > 1 ? own.filter(x => x[0] === die).reduce((t, x) => t + x[1], 0) || 1 : Math.max(1, level - pool.length));
    if (!pool.length) for (const c of (derived && derived.classes) || []) push(Number(String(c.hitDie || 8).replace(/\D/g, "")) || 8, Number(c.level) || 0);
    if (!pool.length && !sh.build) for (const [die, n] of own) push(die, n);
    pool.sort((a, b) => b - a);
    if (!String(sh.hitDice ?? "").trim() || bare.length) pool.length = Math.min(pool.length, level); // never more dice than levels when the sheet gave no counts
    while (pool.length < level) pool.push(pool.length ? Math.min(...pool) : 8);
    return pool.sort((a, b) => b - a);
  }
  // the level in a class: the builder's, else as the class line of a hand-filled sheet tells it
  const classLevel = (sh, derived, cls) => Save.level(derived, cls) || Play.classLevel(sh, cls);
  function shortRest(sh) {
    const derived = api.derived(sh), token = api.sheetToken(sh), lines = [];
    const back = api.restPlay(sh, "short") || [], hurt = sh.hp < sh.hpMax;
    // each class's own hit die, the largest first, spent one at a time while health is missing
    const pool = hitDicePool(sh, derived), used = ((S().hitDice = S().hitDice || {})[sh.id]) || 0, con = score(sh, "con"), rolled = {};
    let spent = 0, got = 0;
    while (sh.hp < sh.hpMax && used + spent < pool.length) { const die = pool[used + spent]; got += api.heal(sh, Math.max(1, dice("1d" + die) + con)); rolled[die] = (rolled[die] || 0) + 1; spent++; }
    S().hitDice[sh.id] = used + spent;
    const bard = token && derived ? Math.max(0, ...heroesNear(token, 1000).map(api.heroSheetOf).map(p => Save.level(api.derived(p), "bard"))) : 0;
    if (bard >= 2 && spent && sh.hp < sh.hpMax) got += api.heal(sh, dice("1d" + (bard >= 17 ? 12 : bard >= 13 ? 10 : bard >= 9 ? 8 : 6)));
    if (got) lines.push(`${got} health back (hit dice: ${Object.entries(rolled).sort((a, b) => b[0] - a[0]).map(([die, n]) => n + "d" + die).join(" + ")})`);
    else if (hurt && !spent) lines.push("no hit dice left to heal with until a night's sleep");
    if (back.length) lines.push(`ready again: ${back.join(", ")}`);
    // slots that come back from study or from the land, the biggest first, once a day: the builder's feature, or the one a
    // hand-filled sheet has by its class (a wizard) or names in its features text
    const written = name => !derived && Options.named(sh, name);
    for (const [id, cls, name, byClass] of [["arcane-recovery", "wizard", "Arcane Recovery", true], ["natural-recovery", "druid", "Natural Recovery", false]]) {
      const level = classLevel(sh, derived, cls);
      if (!(Save.has(derived, id) || (!sh.build && level && (written(name) || (byClass && !derived)))) || !(api.uses(sh, derived, id, 1).left > 0)) continue;
      let room = Math.ceil(level / 2), back = 0; const which = [];
      for (let n = Math.min(5, room); n >= 1; n--) while (room >= n && api.restoreSlot(sh, n)) { room -= n; back++; which.push(n); }
      if (back) { api.uses(sh, derived, id, 1).spend(); lines.push(`${name}: ${back} spell slot${back > 1 ? "s" : ""} back (level ${which.join(", ")})`); }
    }
    if (derived && Save.has(derived, "sorcerous-restoration")) api.giveBack(sh, derived, "font-of-magic", 4);
    sh.rev = (sh.rev || 0) + 1;
    // what came back, in words; a rest that had nothing to give says so
    return `${sh.name} takes a short rest${lines.length ? ": " + lines.join(", ") + "." : ". Nothing to get back."}`;
  }
  // a night's sleep, after the sheet itself was rested
  function longRest(sh) {
    for (const b of boons(sh)) drop(sh, b.name);
    for (const k of ["shapes", "hitDice", "boons"]) if (S()[k]) delete S()[k][sh.id];
    const token = api.sheetToken(sh);
    if (token) for (const c of [...(token.conds || [])]) lift(token, c);
    const derived = api.derived(sh);
    if (Save.has(derived, "tranquility")) give(sh, { name: "Tranquility", ward: "wis", until: "rest" });
    if (Save.has(derived, "fiendish-resilience")) give(sh, { name: "Fiendish Resilience", resist: [((S().picked || {})[sh.id] || {}).resilience || "fire"], until: "rest" });
  }

  // ----- what a monster's attack must get past -----
  // A ward: the monster has to make a save to attack this hero at all.
  function warded(m, sh) {
    const derived = api.derived(sh), wards = boons(sh).filter(b => b.ward).map(b => b.ward);
    if (Save.has(derived, "natures-sanctuary") && WILD.test(m.name)) wards.push("wis");
    if (!wards.length) return false;
    const monk = Save.level(derived, "monk"), dc = monk ? 8 + ((derived || {}).proficiencyBonus || 2) + score(sh, "wis") : 13;
    return api.monsterSave(m, wards[0]) < dc;
  }
  // Attacks against this hero have disadvantage.
  function hardToHit(m, sh) {
    if (boons(sh).some(b => b.foeDis)) return true;
    return !!Save.has(api.derived(sh), "purity-of-spirit") && UNHOLY.test(m.name);
  }
  // Attacks against this hero never have advantage.
  const elusive = sh => !!Save.has(api.derived(sh), "elusive");
  // damage from a swing, after what lowers it
  function lessen(sh, amount, type) {
    const derived = api.derived(sh), token = api.sheetToken(sh), ctx = contextOf(sh, token);
    let n = Save.taken(derived, type, amount, ctx);
    if (feats(sh).has("heavy-armor-master") && /bludgeoning|piercing|slashing/i.test(type)) n = Math.max(0, n - 3);
    return n;
  }
  function thorns(m, sh) {
    const b = first(sh, "thorns"); if (!b) return "";
    const n = dealt(m, dice(b.thorns), "fire");
    return n ? ` ${sh.name}'s flames burn it for ${n}!` + api.hurtMonster(m, n) : "";
  }

  // ----- the monster's special moves -----
  function movesOf(t) {
    const L = api.monsterL(), pack = api.packStats(t), out = [];
    if (pack) {
      // what the profile limits stays limited here: a power's uses and cost, a spell's points and the damage cap
      const walls = pack.spells ? [] : api.wallMoves ? api.wallMoves(t, pack) : []; out.push(...walls);
      for (const w of pack.powers || []) { const m = walls.some(x => x.own && x.own === w.name) ? null : Moves.fromPower(w); if (m) out.push({ ...m, power: w.name }); }
      if (pack.spells) for (const s of pack.spells.list || []) { const m = api.spellMove(s.name, pack.spells.dc); if (m) out.push({ ...m, cast: s.name, ...(pack.spells.cap !== undefined ? { cap: pack.spells.cap } : {}) }); }
    } else {
      if (api.villainMoves) out.push(...api.villainMoves(t)); // a villain: what the Essences of his summoning give him
      const data = api.profile(t.name);
      if (data) {
        const dc = api.scalingDC(data);
        for (const a of data.abilities || []) { const m = Moves.fromDescription(a, L, dc); if (m) out.push(m); }
        for (const s of (data.spellcasting && data.spellcasting.spells) || []) if (!s.level || s.level <= L) { const m = api.spellMove(s.name, dc); if (m) out.push(m); }
      }
    }
    return api.fitMoves ? api.fitMoves(t, out) : out;
  }
  // The move this monster makes now instead of attacking, with the heroes it catches, or null.
  function pickMove(t, it) {
    if ((t.conds || []).includes("silenced")) return null;
    const grid = api.grid(t.map);
    const heroes = tokensOn(t.map).filter(k => !k.hidden && api.heroSheetOf(k) && api.heroSheetOf(k).hp > 0 && api.clear(t, k)).sort((a, b) => api.feet(t, a, grid) - api.feet(t, b, grid));
    const reached = m => {
      if (m.wall) { const at = api.walled(t, m); return { move: at ? { ...m, shape: at.area } : m, targets: at ? at.heroes : [], foes: [], whole: true, aim: at ? at.aim : null }; }
      // a shape of its own: where it is put decides who is in it; else everybody within its range
      const at = m.shape && api.placed ? api.placed(t, m.shape, m.range) : null;
      if (m.shape && api.placed && !at) return { move: m, targets: [] };
      const list = at ? at.heroes : heroes.filter(k => api.feet(t, k, grid) <= Math.max(5, m.range));
      return { move: m, targets: list.filter(k => !(m.cond && !m.dice && (k.conds || []).includes(m.cond))), foes: at ? at.foes : [], whole: !!at, aim: at ? at.aim : null };
    };
    const used = t.usedMoves || [], round = (S().moveRound = S().moveRound || {});
    const usable = movesOf(t).filter(m => m.dc && (m.dice || m.cond || m.wall) && !(m.zone && api.holding(t)) && !(m.once && !m.power && used.includes(m.name)) && round[m.name] !== it.round && (!(m.power || m.cast) || api.pay(t, m, true) !== null))
      .map(reached).filter(x => x.targets.length);
    // a limited move is used when it can be; the others every other round, so ordinary attacks still happen
    const pick = usable.find(x => x.move.once) || (it.round % 2 === 0 ? usable[0] : null);
    if (!pick) return null;
    return { move: pick.move, aim: pick.aim, foes: pick.foes, targets: pick.whole ? pick.targets : pick.targets.slice(0, pick.move.area ? pick.move.targets || pick.targets.length : 1) };
  }
  function monsterSpecial(map, it, t) {
    const entry = it.order[it.turn];
    if (entry && entry.powered) return null; // its power of this turn is used: now its attacks
    const found = pickMove(t, it);
    if (!found) return null;
    const { move, targets, foes = [], aim } = found, eased = expr => (api.ease || ((m, n) => n))(t, Math.min(dice(expr), move.cap ?? Infinity));
    if (move.once && !move.power) t.usedMoves = [...(t.usedMoves || []), move.name];
    if (move.power || move.cast) api.pay(t, move);
    S().moveRound[move.name] = it.round;
    if (api.moveUsed) api.moveUsed(t, move);
    const then = !!(api.packStats(t) || {}).powersWithAttacks || !!(api.alsoAttacks && api.alsoAttacks(t)); // this creature still attacks after its power
    S().monsterMove = { map, tokenId: t.id, move, then, ...(move.zone ? { aim: { x: aim.x, y: aim.y, z: aim.z } } : {}), ...(!move.zone && /fire/i.test([move.type, ...(move.parts || []).map(p => p.type)].join()) ? (aim ? { spot: { x: aim.x, y: aim.y, z: aim.z, tall: aim.tall } } : { burnt: targets.map(k => k.sheetId) }) : {}), queue: move.zone ? [] : targets.map(k => k.sheetId), foes: move.zone ? [] : foes.map(k => k.id), amount: move.parts ? move.parts.map(p => ({ type: p.type, amount: eased(p.dice) })) : move.dice ? eased(move.dice) : 0, lines: [], counter: !!move.spell };
    api.say(`${api.capital(api.spoken(t))} uses ${move.name}!`, map);
    return runMove();
  }
  const countering = sh => api.spellReady(sh, "counterspell");
  function runMove() {
    const turn = S().monsterMove, it = turn && S().init[turn.map], o = it && it.order[it.turn], t = turn && S().tokens.find(x => x.id === turn.tokenId);
    if (!t || !o || o.tokenId !== t.id) { delete S().monsterMove; delete S().pendingHit; return {}; }
    if (turn.counter) {
      turn.counter = false;
      const who = tokensOn(turn.map).map(k => ({ k, sh: api.heroSheetOf(k) })).find(x => x.sh && x.sh.hp > 0 && api.feet(x.k, t, api.grid(turn.map)) <= 60 && api.canReact(it.order.find(e => e.tokenId === x.k.id)) && countering(x.sh) && api.screenOf(x.sh.id));
      if (who) return api.prompt({ kind: "counter", map: turn.map, sheetId: who.sh.id, text: `${api.capital(api.spoken(t))} is casting ${turn.move.name}!`, options: [{ key: "counter", label: "Counterspell!", sub: "Stop the spell" }, { key: "take", label: "Let it happen", sub: "" }] });
    }
    // a spell that stays on the map lies there now, and does what it does (engine/zone-play.js)
    if (turn.move.zone && turn.aim) { const { aim } = turn; delete turn.aim; api.zone(t, turn.move, aim); if (!api.standing(t) || it.order[it.turn] !== o) { delete S().monsterMove; return {}; } }
    // its own side caught in it: the same save, the same harm
    for (const m of (turn.foes || []).splice(0).map(id => S().tokens.find(x => x.id === id)).filter(m => m && api.standing(m))) {
      api.ready(m);
      const made = api.monsterSave(m, turn.move.abil, { magic: !!turn.move.magic }) >= turn.move.dc, parts = Array.isArray(turn.amount) ? turn.amount : [{ type: turn.move.type, amount: turn.amount }];
      const got = parts.reduce((n, p) => n + api.harm(made ? (turn.move.half ? Math.floor(p.amount / 2) : 0) : p.amount, p.type, api.numbers(m).defenses).amount, 0);
      if (got) turn.lines.push(`${api.capital(api.spoken(m))} is caught too: ${got} damage!` + api.hurtMonster(m, got));
      if (!made && turn.move.cond && api.standing(m) && !shrugs(m, turn.move.cond)) condition(m, turn.move.cond, { rounds: turn.move.rounds || 2, abil: turn.move.abil, dc: turn.move.dc });
    }
    while (turn.queue.length) {
      const sheetId = turn.queue.shift(), sh = S().sheets.find(s => s.id === sheetId), token = sh && tokensOn(turn.map).find(k => k.sheetId === sheetId);
      if (!token || !(sh.hp > 0)) continue;
      const result = save(sh, token, turn.move);
      if (!result.made && api.screenOf(sh.id)) {
        const options = rerolls(sh);
        if (options.length) return api.prompt({ kind: "save", map: turn.map, sheetId, result, text: `${turn.move.name}: your save missed.`, options: [...options.map(({ key, label, sub }) => ({ key, label, sub })), { key: "take", label: "Keep it", sub: "" }] });
      }
      turn.lines.push(suffer(sh, token, turn.move, result, turn.amount));
    }
    if (!turn.move.zone && /fire/i.test([turn.move.type, ...(turn.move.parts || []).map(p => p.type)].join())) api.scorch(t, turn.move, turn.spot, (turn.burnt || []).map(id => S().tokens.find(x => x.sheetId === id && x.map === turn.map)).filter(Boolean)); // (webs it touches catch fire)
    delete S().monsterMove;
    if (!turn.then) return api.monsterDone(turn.map, it, o, turn.lines.join(" "));
    if (turn.lines.length) api.say(turn.lines.join(" "), turn.map);
    o.powered = true;
    return api.monsterGo({ map: turn.map });
  }
  // a hero's answer to a question a monster's move asked
  function answer(p, key) {
    if (p.kind === "blast") return blastAnswer(p, key);
    const turn = S().monsterMove;
    delete S().pendingHit;
    if (!turn) return { message: "That moment has passed." };
    const sh = S().sheets.find(s => s.id === p.sheetId), token = sh && tokensOn(p.map).find(k => k.sheetId === sh.id);
    const it = S().init[p.map];
    if (p.kind === "counter" && key === "counter" && sh && countering(sh)) {
      api.spendSpell(sh, "counterspell");
      const e = it && it.order.find(x => x.tokenId === token.id), o = it && it.order[it.turn];
      if (e) e.did = { ...e.did, reaction: "spell" };
      delete S().monsterMove;
      return api.monsterDone(p.map, it, o, `${sh.name} snuffs out the spell: nothing happens!`);
    }
    if (p.kind === "save" && sh && token) {
      const result = key === "take" ? p.result : reroll(sh, token, turn.move, p.result, key);
      turn.lines.push(suffer(sh, token, turn.move, result, turn.amount));
    }
    return runMove();
  }

  // ----- what the hero's card offers -----
  function choices(c) {
    const { sh, token, target, map, it, entry, derived, add, power, said, self, friend, foe, dist, walled, mod, prof, lv, feature } = c;
    const enemyAt = reach => (dist > reach || walled ? "Too far away. Move closer first." : "");
    const uses = (id, max) => api.uses(sh, derived, id, max);
    const outOfFight = !it && quiet(map);
    const standing = foe && api.standing(target);
    const dcOf = a => 8 + prof + mod(a);
    // the monster tries a save; answers whether it failed
    const fails = (m, abil, dc) => api.monsterSave(m, abil) < dc;
    const boost = (key, label, hint, cost, u, boon, line, group = "extra") => power(key, label, hint, cost, u, boons(sh).some(b => b.name === label) ? "You already have it." : "", () => { give(sh, { name: label, ...boon }); return said(line); }, group);
    const hurtOne = (m, expr, type) => { api.ready(m); const n = dice(expr), got = api.harm(api.taken ? api.taken(m, n, type) : n, type, api.numbers(m).defenses); return ` (${got.amount} damage)` + api.hurtMonster(m, got.amount); };

    // --- resting ---
    if (self && outOfFight && sh.hp > 0) {
      add({ key: "rest:short", group: "extra", label: "Short rest", sub: "Catch your breath: get some health back", off: api.restOff ? api.restOff(sh, "short") : "", run: () => said(shortRest(sh)) });
      add({ key: "rest:long", group: "extra", label: "Sleep (long rest)", sub: "A whole night: everything comes back", off: api.restOff ? api.restOff(sh, "long") : "", run: () => { api.longRest(sh); if (api.rested) api.rested(sh, "long"); return said(`${sh.name} sleeps and wakes up fresh.`); } });
    }
    // --- getting free ---
    const held = self && (token.conds || []).find(x => x === "grappled" || x === "restrained");
    if (held) {
      const best = [["Athletics", "str"], ["Acrobatics", "dex"]].map(([s, a]) => [s, api.checkBonus(sh, a, s)]).sort((a, b) => b[1] - a[1])[0];
      const dc = ((S().timed || []).find(x => x.tokenId === token.id && x.cond === held) || {}).dc || 12;
      power("break-free", "Break free", `${best[0]} to get loose`, "action", null, "", () => {
        const r = roll(api.d20Plus(best[1]), checkMode(sh, best[0] === "Athletics" ? "str" : "dex", best[0]));
        if (r.total < dc) return said(`${sh.name} struggles but is still ${held}.`);
        lift(token, held); return said(`${sh.name} wriggles free!`);
      }, "power");
    }
    // --- changing weapons ---
    if (self && sh.build) for (const w of api.spareWeapons(sh)) add({ key: "gear:" + w.id, group: "extra", label: "Take out " + w.name, sub: "Put the other weapon away", off: c.blockedBy("free"), run: () => { api.draw(sh, w.id); return said(`${sh.name} takes out the ${w.name}.`); } });

    // --- barbarian ---
    if (standing && feature("intimidating-presence")) power("intimidate", "Terrifying shout", "It may be too scared to fight well", "action", null, enemyAt(30), () => {
      if (!fails(target, "wis", dcOf("cha"))) return said(`${api.spoken(target)} is not scared.`);
      condition(target, "frightened", { rounds: 2 }); return said(`${api.spoken(target)} shrinks back in fear!`);
    });
    // --- bard ---
    if (self && feature("countercharm") && it) power("countercharm", "Countercharm song", "Friends shake off fear and charm", "action", null, "", () => {
      for (const t of heroesNear(token, 30)) { const p = api.heroSheetOf(t); lift(t, "frightened"); lift(t, "charmed"); give(p, { name: "Countercharm", immune: ["frightened", "charmed"] }); }
      return said(`${sh.name} sings a brave song!`);
    }, "extra");
    if (self && feature("peerless-skill")) boost("peerless", "Inspire yourself", "Add your die to your next check", "free", uses("bardic-inspiration", Math.max(1, mod("cha"))), { check: lv("bard") >= 15 ? "d12" : "d10", once: true }, `${sh.name} hums a confident tune.`);
    // --- holy powers ---
    const channel = () => uses("channel-divinity", lv("cleric") >= 18 ? 3 : lv("cleric") >= 6 ? 2 : 1);
    const turning = (key, label, kinds, dc, destroyHp, u) => power(key, label, "Sends the spooky ones running", "action", u, !foesNear(token, 30).some(m => kinds.test(m.name)) ? "Move closer to something spooky and undead first." : "", () => {
      const lines = [];
      for (const m of foesNear(token, 30).filter(m => kinds.test(m.name))) {
        api.ready(m);
        if (!fails(m, "wis", dc)) continue;
        if (destroyHp && m.hpMax <= destroyHp) { lines.push(`${api.capital(api.spoken(m))} turns to dust!` + api.hurtMonster(m, m.hp)); continue; }
        condition(m, "frightened", { rounds: 10, keep: true }); m.turned = true; lines.push(`${api.capital(api.spoken(m))} flees from the light.`);
      }
      return said(lines.length ? lines.join(" ") : "They stand their ground.");
    });
    const cl = lv("cleric"), destroy = feature("destroy-undead") ? (cl >= 17 ? 90 : cl >= 14 ? 75 : cl >= 11 ? 60 : cl >= 8 ? 40 : 22) : 0;
    if ((self || foe) && cl >= 2) turning("turn-undead", "Turn Undead", UNDEAD, dcOf("wis"), destroy, channel());
    if (self && it && feature("turn-the-unholy")) turning("turn-unholy", "Turn the Unholy", UNHOLY, dcOf("cha"), 0, uses("channel-divinity", 1));
    if (self && feature("divine-intervention")) power("intervention", "Call for a miracle", "Ask your god for help (you might be heard)", "action", uses("divine-intervention", 1), "", () => {
      const r = cl >= 20 ? 1 : dice("1d100");
      if (r > cl) return said(`${sh.name} prays. No answer this time.`);
      for (const t of heroesNear(token, 1000)) { const p = api.heroSheetOf(t); api.heal(p, p.hpMax); for (const k of [...(t.conds || [])]) lift(t, k); }
      return said("A miracle! Every hero is healed.");
    }, "extra");
    if (self && feature("sacred-weapon")) boost("sacred", "Sacred Weapon", "Your weapon glows: better at hitting", "action", uses("channel-divinity", 1), { hitPlus: Math.max(1, mod("cha")) }, `${sh.name}'s weapon shines with holy light!`, "power");
    if (self && feature("cleansing-touch")) power("cleanse", "Cleansing Touch", "Wipe a spell off yourself", "action", uses("cleansing-touch", Math.max(1, mod("cha"))), (token.conds || []).length ? "" : "Nothing is wrong.", () => { for (const k of [...token.conds]) lift(token, k); return said(`${sh.name} brushes the magic away.`); }, "extra");
    if (self && feature("holy-nimbus")) boost("nimbus", "Holy Nimbus", "Blazing light: monsters near you burn", "action", uses("holy-nimbus", 1), { nimbus: 10 }, `${sh.name} blazes with holy light!`, "power");
    // --- druid ---
    // a druid whose circle gives stronger forms (Circle Forms) takes beasts up to challenge 1, from level 6 a third of the
    // level, and changes as a bonus action (Combat Wild Shape); flying forms wait for level 8 like any druid's. A sheet
    // filled in by hand tells its circle in its class line or its features text.
    const shape = shapeOf(sh), druid = lv("druid");
    const moon = !!feature("circle-forms") || (!sh.build && (Options.subclassWord(sh, "moon", ["druid", "circle"]) || /\b(circle of the moon|combat wild shape|circle forms)\b/i.test(String(sh.features ?? ""))));
    const notYet = why => (why ? "Not yet. " + why : ""); // a reason the card always shows (server.js TEACHES)
    // in a beast's shape: the way back is on every card, and a Moon druid may mend the shape with a spell slot
    if (shape && (self || standing)) add({ key: "power:unshape", group: "power", label: "Change back", sub: `Stop being the ${shape.name}`, off: notYet(c.blockedBy("bonus")),
      run() { c.spend("bonus", "hand"); delete S().shapes[sh.id]; return said(`${sh.name} changes back from the ${shape.name}.`); } });
    if (shape && self && moon && c.slotsFrom) {
      const most = (beastOf(sh) || {}).hp || shape.hp, slot = c.slotsFrom(1)[0];
      add({ key: "power:beast-heal", group: "power", label: "Mend your beast shape", sub: slot ? `A level ${slot.level} slot: ${slot.level}d8 beast health back` : "Costs a spell slot",
        off: notYet(c.blockedBy("bonus")) || (!slot ? "None left until you rest." : shape.hp >= most ? "Not yet. The beast is not hurt." : ""),
        run() { slot.spend(); c.spend("bonus", "hand"); const got = Math.min(most - shape.hp, dice(slot.level + "d8")); shape.hp += got; sh.rev = (sh.rev || 0) + 1; return said(`${sh.name} mends the ${shape.name}: ${got} beast health back (${shape.hp} of ${most}).`); } });
    }
    if (self && druid >= 2 && !shape) {
      for (const b of moon ? Beasts.BEASTS.filter(b => b.cr <= Math.max(1, Math.floor(druid / 3)) && (!b.flies || druid >= 8)) : Beasts.forLevel(druid))
        power("shape:" + b.id, "Turn into a " + b.name, `${b.hp} beast health, ${b.speed} feet${b.flies ? ", flies" : ""}`, moon || feature("combat-wild-shape") ? "bonus" : "action", druid >= 20 ? null : uses("wild-shape", 2), "", () => {
        (S().shapes = S().shapes || {})[sh.id] = { beast: b.id, name: b.name, hp: b.hp };
        return said(`${sh.name} turns into a ${b.name}!`);
      }, b.id === "wolf" ? "power" : "extra");
    }
    if (self && outOfFight && feature("druidic")) add({ key: "power:druidic", group: "extra", label: "Read secret druid signs", sub: "Look for marks other druids left", off: "", run: () => said(`${sh.name} finds druid marks: the way is safe if you stay together.`) });
    // --- monk ---
    if (self && feature("stillness-of-mind")) power("stillness", "Still your mind", "Stop being scared or charmed", "action", null, (token.conds || []).some(x => x === "charmed" || x === "frightened") ? "" : "Nothing is wrong.", () => { lift(token, "charmed"); lift(token, "frightened"); return said(`${sh.name} is calm again.`); }, "power");
    if (self && feature("empty-body") && it) power("empty-body", "Empty Body", "Turn invisible and tough (4 ki)", "action", null, uses("ki", lv("monk")).left < 4 ? "Not enough ki." : "", () => {
      uses("ki", lv("monk")).spend(4); give(sh, { name: "Empty Body", resist: ["bludgeoning", "piercing", "slashing", "cold", "fire", "lightning", "poison", "psychic"] }); condition(token, "invisible", { rounds: 10, keep: true });
      return said(`${sh.name} fades from sight!`);
    }, "extra");
    if (self && feature("wholeness-of-body")) power("wholeness", "Wholeness of Body", "Heal yourself", "action", uses("wholeness-of-body", 1), sh.hp >= sh.hpMax ? "You are at full health." : "", () => said(`${sh.name} breathes deeply: ${api.heal(sh, lv("monk") * 3)} health back!`));
    if (standing && it && feature("open-hand-technique")) {
      const u = uses("ki", lv("monk"));
      const sweep = (key, label, hint, abil, run) => power("openhand:" + key, label, hint + " (1 ki)", "bonus", u, u.left <= 0 ? "No ki left." : enemyAt(5), () => {
        const kick = () => c.strike({ name: "a flurry", melee: true, shot: null, bonus: mod("dex") + prof, expr: c.fistExpr, type: "bludgeoning", finesse: true });
        const lines = [kick()];
        if (api.standing(target)) lines.push(kick());
        if (api.standing(target) && (!abil || fails(target, abil, dcOf("wis")))) lines.push(run());
        return lines.join(" ");
      }, "extra");
      sweep("trip", "Flurry and trip", "Two kicks that may knock it down", "dex", () => { condition(target, "prone", { rounds: 1 }); return "It falls over!"; });
      sweep("push", "Flurry and push", "Two kicks that may push it away", "str", () => { api.push(token, target, 15); return "It is pushed back!"; });
      sweep("stop", "Flurry and dazzle", "It cannot hit back", null, () => { const e = c.targetEntry(); if (e) e.did = { ...e.did, reaction: "attack" }; return "It is too dazzled to react."; });
    }
    if (standing && feature("quivering-palm") && it) {
      if (target.quiver === sh.id) power("quiver-end", "Release the palm", "The hidden blow lands now", "action", null, "", () => {
        delete target.quiver; api.ready(target);
        return said(fails(target, "con", dcOf("wis")) ? `${api.spoken(target)} collapses!` + api.hurtMonster(target, target.hp) : `${api.spoken(target)} holds on but is shaken.` + hurtOne(target, "10d10", "necrotic"));
      }, "power");
      else power("quiver", "Quivering Palm", "Set a hidden blow (3 ki)", "action", null, uses("ki", lv("monk")).left < 3 ? "Not enough ki." : enemyAt(5), () => { uses("ki", lv("monk")).spend(3); target.quiver = sh.id; return said(`${sh.name} taps ${api.spoken(target)} with a strange rhythm.`); }, "extra");
    }
    // --- ranger ---
    if (self && feature("primeval-awareness")) power("primeval", "Sense the woods", "Feel what kinds of creature are about", "action", null, "", () => {
      const found = tokensOn(map).filter(m => api.isFoe(m) && api.standing(m));
      return said(found.length ? `${sh.name} senses ${found.length} creature${found.length > 1 ? "s" : ""} nearby.` : `${sh.name} senses nothing dangerous.`);
    }, "extra");
    if (self && feature("hide-in-plain-sight")) boost("camouflage", "Camouflage", "Very sneaky while you keep still", "free", null, { stealth: 10 }, `${sh.name} blends into the surroundings.`);
    if (self && it && feature("vanish")) power("vanish", "Vanish", "Hide as a quick extra", "bonus", null, entry && entry.unseen ? "You are already hidden." : "", () => { entry.unseen = true; return said(`${sh.name} vanishes!`); }, "extra");
    if (self && it && c.up && c.bestMelee && Save.chosen(derived, "multiattack", "whirlwind")) power("whirlwind", "Whirlwind", "Hit every monster next to you", "action", null, foesNear(token, 5).length ? "" : "Move next to a monster first.", () => said(foesNear(token, 5).map(m => c.strikeAt(m, c.bestMelee)).join(" ")), "power");
    if (standing && it && c.bestShot && Save.chosen(derived, "multiattack", "volley")) power("volley", "Volley", "Arrows rain around it", "action", null, "", () => said(foesNear(target, 10).map(m => c.strikeAt(m, c.bestShot)).join(" ")), "power");
    if (standing && it && c.bestMelee && Save.chosen(derived, "hunters-prey", "horde-breaker")) {
      const other = foesNear(target, 5).find(m => m !== target && api.feet(token, m, api.grid(map)) <= 5);
      power("horde", "Horde Breaker", "Also hit a second monster beside it", "free", null, entry && entry.horde ? "Once a turn." : !c.did.action ? "Attack first." : !other ? "No second monster is close." : "", () => { entry.horde = true; return said(c.strikeAt(other, c.bestMelee)); }, "power");
    }
    // --- rogue ---
    if (self && feature("stroke-of-luck")) boost("luck", "Stroke of Luck", "Your next miss becomes a hit", "free", uses("stroke-of-luck", 1), { sureHit: true, once: true }, `${sh.name} feels very lucky.`);
    // --- sorcerer ---
    if (self && lv("sorcerer") >= 2) {
      const points = () => uses("font-of-magic", lv("sorcerer"));
      for (const n of [1, 2, 3, 4, 5]) if (SLOT_COST[n] <= lv("sorcerer") && api.slotSpent(sh, n)) power("points:slot" + n, `Make a level ${n} slot`, `${SLOT_COST[n]} sorcery points (${points().left} left)`, "bonus", null, points().left < SLOT_COST[n] ? "Not enough points." : "", () => { points().spend(SLOT_COST[n]); api.restoreSlot(sh, n); return said(`${sh.name} shapes magic into a spell slot.`); }, "extra");
      if (points().left < lv("sorcerer")) for (const s of c.slotCounters()) add({ key: "points:from" + s.level, group: "extra", label: `Turn a level ${s.level} slot into points`, sub: `${s.level} sorcery points`, off: c.blockedBy("bonus"), run: () => { s.spend(); api.giveBack(sh, derived, "font-of-magic", s.level); c.spend("bonus", "hand"); return said(`${sh.name} draws power from a slot.`); } });
    }
    if (self && feature("dragon-wings")) boost("wings", "Dragon wings", "Fly", "bonus", null, { fly: Number(sh.speed) || 30, until: "rest" }, `${sh.name} unfolds dragon wings!`, "extra");
    if (self && feature("draconic-presence") && it) power("presence", "Dragon presence", "Frighten the monsters near you (5 points)", "action", null, uses("font-of-magic", lv("sorcerer")).left < 5 ? "Not enough points." : "", () => {
      uses("font-of-magic", lv("sorcerer")).spend(5);
      const hit = foesNear(token, 60).filter(m => fails(m, "wis", dcOf("cha"))); hit.forEach(m => condition(m, "frightened", { rounds: 3, abil: "wis", dc: dcOf("cha") }));
      return said(hit.length ? `The monsters cower before ${sh.name}!` : "The monsters stand their ground.");
    }, "extra");
    const ancestor = ((feature("dragon-ancestor") || {}).choices || [])[0], element = ancestor && DRAGON[String(ancestor.id || ancestor)];
    if (self && feature("elemental-affinity") && element) boost("affinity", `Ward against ${element}`, "1 sorcery point", "free", uses("font-of-magic", lv("sorcerer")), { resist: [element], until: "rest" }, `${sh.name} is warded against ${element}.`);
    // --- warlock ---
    const inv = JSON.stringify((feature("eldritch-invocations") || {}).choices || []);
    const atWill = (id, spell, label, hint, own) => { if (self && inv.includes(id)) add({ key: "inv:" + id, group: "extra", label, sub: hint, off: c.blockedBy("action"), run: () => { c.spend("action", "spell"); return outcome(c, { id: spell, name: label, range: "Self" }, own || Spells.outcome(spell)); } }); };
    atWill("armor-of-shadows", "mage-armor", "Armor of Shadows", "Mage armour, as often as you like");
    atWill("eldritch-sight", "detect-magic", "Eldritch Sight", "See magic, as often as you like");
    atWill("fiendish-vigor", "false-life", "Fiendish Vigor", "Extra health, as often as you like");
    atWill("mask-of-many-faces", "disguise-self", "Many faces", "Look like somebody else");
    atWill("misty-visions", "silent-image", "Misty Visions", "Make a pretend picture", { on: "self", line: "{who} makes a pretend picture appear." });
    atWill("beast-speech", "speak-with-animals", "Beast Speech", "Talk with animals");
    atWill("otherworldly-leap", "jump", "Otherworldly Leap", "Jump far", { on: "self", buff: { speed: 10 }, line: "{who} leaps far." });
    atWill("ascendant-step", "levitate", "Ascendant Step", "Float", { on: "self", buff: { fly: 10 }, line: "{who} floats up." });
    atWill("master-of-myriad-forms", "alter-self", "Myriad forms", "Change your shape");
    atWill("visions-of-distant-realms", "arcane-eye", "Distant visions", "Look far away");
    atWill("whispers-of-the-grave", "speak-with-dead", "Grave whispers", "Ask a spirit");
    atWill("gaze-of-two-minds", "gaze", "Gaze of two minds", "See through a friend's eyes", { on: "self", reveal: 60, line: "{who} sees what a friend sees." });
    atWill("eyes-of-the-rune-keeper", "runes", "Read any writing", "All writing makes sense", { on: "self", line: "{who} reads the strange writing with ease." });
    atWill("voice-of-the-chain-master", "voice", "Speak through your familiar", "Your helper passes a message", { on: "self", reveal: 60, line: "{who}'s little helper reports what it sees." });
    atWill("book-of-ancient-secrets", "book", "Read your secret book", "Look something up", { on: "self", line: "{who} finds a helpful old secret." });
    if (self && inv.includes("one-with-shadows")) power("shadows", "One with Shadows", "Vanish while you keep still", "action", null, "", () => { condition(token, "invisible", { rounds: 10, keep: true }); return said(`${sh.name} melts into the shadows.`); }, "extra");
    const pact = JSON.stringify((feature("pact-boon") || {}).choices || []);
    if (self && pact.includes("chain")) power("familiar", "Call your familiar", "A little helper that fights with you", "action", null, first(sh, "helper") ? "Your helper is here." : "", () => { give(sh, { name: "familiar", helper: { name: "familiar", dice: "1d4+1", type: "piercing" }, until: "rest" }); return said(`${sh.name}'s familiar appears!`); }, "extra");
    if (self && pact.includes("blade")) boost("blade", "Conjure your pact blade", "A magic weapon appears in your hand", "action", null, { pact: true, until: "rest" }, `${sh.name} draws a blade from nowhere!`, "power");
    if (standing && first(sh, "pact")) power("pact-strike", "Strike with your pact blade", "Up close", "action", null, enemyAt(5), () => {
      if (c.starts()) return c.declare();
      const swing = () => c.strike({ name: "the pact blade", melee: true, shot: null, bonus: mod("cha") + prof, expr: "1d8+" + Math.max(0, mod("cha")), type: "slashing", finesse: false, pact: true });
      const first = swing(); return inv.includes("thirsting-blade") && api.standing(target) ? first + " " + swing() : first;
    }, "attack");
    if (self && feature("eldritch-master") && outOfFight) power("master", "Ask your patron", "Get your pact slots back", "free", uses("eldritch-master", 1), "", () => { api.restoreSlot(sh, "pact"); return said(`${sh.name}'s magic returns.`); }, "extra");
    if (self && feature("dark-ones-own-luck")) boost("ownluck", "Dark One's luck", "Add a d10 to your next check", "free", uses("dark-ones-own-luck", 1), { check: "d10", once: true }, `${sh.name} feels a strange luck.`);
    if (self && outOfFight && feature("fiendish-resilience")) for (const t of ["fire", "cold", "poison", "necrotic", "lightning"]) add({ key: "resil:" + t, group: "extra", label: `Toughen against ${t}`, sub: "Until you sleep or choose again", off: "", run: () => { (S().picked = S().picked || {})[sh.id] = { resilience: t }; give(sh, { name: "Fiendish Resilience", resist: [t], until: "rest" }); return said(`${sh.name} toughens against ${t}.`); } });
    if (standing && it && feature("hurl-through-hell")) boost("hurl", "Hurl Through Hell", "Your next hit sends it on a horrible trip", "free", uses("hurl-through-hell", 1), { hurl: true, once: true }, `${sh.name}'s eyes glow red.`, "power");
    // --- what a campaign's own powers let the hero choose (api.granted: the button of an absorbed Essence) ---
    for (const b of api.granted ? api.granted(sh) : []) {
      // max: how often in a day (1 when not said; 0: as often as wanted, with no counter); off: the button's own reason to wait
      const u = b.max === 0 ? { left: 1, spend() {} } : uses(b.key, b.max || 1), armed = boons(sh).some(x => x.from === b.key);
      const often = b.max === 0 ? "" : b.max > 1 ? ` (${Math.max(0, u.left)} of ${b.max} left today)` : " (once a day)";
      // hostile: outside a fight it starts one first, and nothing is used up
      const offer = (off, run, group = "power", hostile = false) => add({ key: "power:" + b.key, group, label: b.label, sub: b.hint + often, off: c.blockedBy(b.cost) || b.off || (u.left <= 0 ? "Used today. Sleep to get it back." : off || ""),
        run() { if (hostile && c.starts()) return c.declare(); u.spend(); c.spend(b.cost, "hand"); return run(); } });
      const ready = boon => () => { give(sh, { name: b.label, from: b.key, once: true, until: "rest", ...boon }); return said(`${sh.name} draws on the ${b.source}.`); };
      // made ready and not used yet: the same button puts it away again, and the day's use comes back
      const away = () => add({ key: "power:" + b.key, group: "extra", label: b.label + " (ready: put it away)", sub: "Not used yet: press to keep it for later", off: c.blockedBy("free"),
        run() { for (const x of boons(sh).filter(x => x.from === b.key)) drop(sh, x.name); u.spend(-1); return said(`${sh.name} lets the ${b.source} rest.`); } });
      if (b.kind === "reroll" && (self || standing)) { if (armed) away(); else offer("", ready({ rerollMiss: true }), "extra"); }
      if (b.kind === "damage" && (self || standing)) { if (armed) away(); else offer("", ready({ strikeOnce: { dice: b.dice, type: b.type } }), "extra"); }
      // a campaign's own kinds: advantage on the hero's next check, a power the table applies by hand (its words are said to
      // everybody and its use is counted), and an attack that is cast
      if (b.kind === "edge" && self) { if (armed) away(); else offer("", ready({ checkAdv: true }), "extra"); }
      if (b.kind === "note" && self) offer("", () => said(`${sh.name} uses ${b.name}. ${b.say}`), "extra");
      if (b.kind === "strike" && standing) offer(enemyAt(b.feet), () => c.strike({ name: b.name, melee: false, shot: { long: false }, bonus: b.bonus, expr: b.dice, type: b.type, finesse: false, spell: true }), "attack", true);
      if (b.kind === "regen" && self && it) offer(armed ? "It is already working." : "", () => { give(sh, { name: b.label, from: b.key, regen: b.dice, turns: b.rounds }); return said(`${sh.name}'s wounds begin to close.`); });
      if (b.kind === "stabilize" && friend && !self) {
        const p = api.heroSheetOf(target), dyingNow = p && !(p.hp > 0) && !((p.death || {}).s >= 3) && !((p.death || {}).f >= 3);
        if (dyingNow) offer(dist > b.feet ? "Too far away. Move closer first." : "", () => { p.death = { s: 3, f: 0 }; p.rev = (p.rev || 0) + 1; return said(`${sh.name} reaches out: ${p.name} is safe for now.`); });
      }
      if (b.kind === "condition" && standing) {
        const never = (((api.numbers(target) || {}).defenses || {}).conditionImmunities || []).some(x => String(x).toLowerCase().includes(b.cond));
        offer(never ? `It cannot be ${b.cond}.` : (target.conds || []).includes(b.cond) ? `It is already ${b.cond}.` : enemyAt(b.feet), () => { api.ready(target); condition(target, b.cond, { rounds: b.rounds, keep: true }); return said(`${api.capital(api.spoken(target))} is ${b.cond} of ${sh.name}!`); }, "power", true);
      }
      if (b.kind === "spell") {
        const o = Spells.outcome(b.spell), hostile = !!o && (o.on === "foe" || o.on === "area");
        const fits = !o ? false : o.on === "foe" ? standing : o.on === "area" ? self || standing : o.on === "self" ? self : o.on === "fallen" ? !!friend && !self && !(api.heroSheetOf(target).hp > 0) : self || !!friend;
        if (fits) offer(!self && !hostile && dist > 5 ? "Move next to them first." : hostile && foe ? enemyAt(60) : "", () => {
          // a spell that needs concentration is held like any other casting: it ends when the concentration does
          if (b.concentration && api.concentrate) api.concentrate(sh, token, b.name);
          return outcome(c, { id: b.spell, name: b.name, range: "Self", concentration: !!b.concentration }, o);
        }, "power", hostile);
      }
    }
    // --- helpers called by spells ---
    const helper = first(sh, "helper");
    if (standing && helper && helper.helper.dice) power("helper", `Your ${helper.helper.name} attacks`, "A quick extra", "bonus", null, enemyAt(60), () => (c.starts() ? c.declare() : said(`The ${helper.helper.name} attacks ${api.spoken(target)}!` + hurtOne(target, helper.helper.dice, helper.helper.type))), "attack");
    const berries = first(sh, "berries");
    if (berries && (self || friend)) power("berry", self ? "Eat a magic berry" : "Give them a magic berry", `${berries.berries} left`, "action", null, !self && dist > 5 ? "Move next to them first." : "", () => { berries.berries--; if (berries.berries <= 0) drop(sh, berries.name); api.heal(api.heroSheetOf(target), 1); return said(`${target.name} eats a berry: 1 health back.`); }, "extra");
    // --- feats ---
    if (standing && it && c.has.has("shield-master")) power("shield-bash", "Shield bash", "A quick shove that knocks it down", "bonus", null, !c.did.action ? "Attack first." : enemyAt(5), () => { api.ready(target); const n = api.numbers(target); if (roll(api.d20Plus(api.checkBonus(sh, "str", "Athletics")), checkMode(sh, "str", "Athletics")).total <= dice(api.d20Plus(Number(n.saves.str) || 0))) return said(`${api.spoken(target)} stays up.`); condition(target, "prone", { rounds: 1 }); return said(`${sh.name} knocks ${api.spoken(target)} down!`); }, "extra");
    // --- people ---
    if (self && outOfFight && feature("stonecunning")) add({ key: "people:stone", group: "extra", label: "Study the stonework", sub: "Dwarves know stone", off: "", run: () => { const r = roll(api.d20Plus(mod("int") + prof * 2)); return said(r.total >= 12 ? `${sh.name} spots a hidden crack in the stone and knows who built it.` : `${sh.name} sees only plain old stone.`); } });
    if (self && outOfFight && feature("tinker")) add({ key: "people:tinker", group: "extra", label: "Tinker a little toy", sub: "A clockwork trinket", off: "", run: () => said(`${sh.name} builds a tiny clockwork mouse that squeaks and runs about.`) });
    if (self && outOfFight && feature("shelter-of-the-faithful")) add({ key: "people:shelter", group: "extra", label: "Ask at a temple for shelter", sub: "Friends of your faith help", off: "", run: () => said(`Kind temple folk give ${sh.name} and friends a warm meal and a safe bed.`) });
  }

  // the heroes a spell for the party reaches: those the player picked, else the one tapped, the caster and the nearest
  function partyOf(c, o, steps) {
    const near = heroesNear(c.token, o.reach || 60).filter(t => t === c.token || api.clear(c.token, t)), most = o.max ? o.max + steps : near.length, grid = api.grid(c.token.map);
    const picked = Array.isArray(c.picks) ? near.filter(t => c.picks.includes(t.id)) : [];
    const rank = t => (t === c.target ? 0 : t === c.token ? 1 : 2);
    return (picked.length ? picked : near.sort((a, b) => rank(a) - rank(b) || api.feet(c.token, a, grid) - api.feet(c.token, b, grid))).slice(0, most);
  }
  // ----- spells without an ordinary roll -----
  // Applies an outcome. c: the card's context; s: the spell; o: its entry. Answers the sentence for the table.
  function outcome(c, s, o) {
    const { sh, token, target, said, self } = c;
    const spell = s.concentration ? { by: sh.id, name: s.name } : null, dc = (s.save && s.save.dc) || c.saveDc;
    const lines = [api.capital(Spells.say(o.line, sh.name, self ? sh.name : api.heroSheetOf(target) ? target.name : api.spoken(target)))];
    const within = c.caught ? c.caught.filter(t => !((c.spared || {}).sculpt || []).includes(t)) : null, steps = Math.max(0, c.steps || 0);
    const foes = within ? within.filter(api.isFoe) : o.on === "area" ? foesNear(api.isFoe(target) ? target : token, o.radius || 15).slice(0, o.max || 20) : api.isFoe(target) ? [target] : [];
    const heroes = o.on === "party" ? partyOf(c, o, steps).map(t => ({ t, p: api.heroSheetOf(t) })) : self || o.on === "self" ? [{ t: token, p: sh }] : api.heroSheetOf(target) ? [{ t: target, p: api.heroSheetOf(target) }] : [];
    if (o.on === "foe" || o.on === "area") {
      let caught = 0;
      for (const m of foes) {
        if (!api.standing(m)) continue;
        api.ready(m);
        if (o.pool) continue;
        const abil = o.save || (s.save && s.save.abil);
        if (o.cond && !o.dice && shrugs(m, o.cond)) { lines.push(`${api.capital(api.spoken(m))} is not bothered by it.`); continue; }
        if (o.maxHp && m.hp > o.maxHp) { lines.push(`${api.capital(api.spoken(m))} is too strong for it.`); continue; }
        if (abil && !o.auto && api.monsterSave(m, abil, { magic: true, disadvantage: c.heightened }) >= dc) { lines.push(o.dice ? spellHurt(m, o, true) : `${api.capital(api.spoken(m))} resists.`); continue; }
        caught++;
        if (o.kill) { lines.push(m.hp <= o.kill ? api.capital(api.spoken(m)) + " is gone!" + api.hurtMonster(m, m.hp) : `${api.capital(api.spoken(m))} is too strong for it.`); continue; }
        if (o.dice) lines.push(spellHurt(m, o, false));
        if (!api.standing(m)) continue;
        const opt = { rounds: o.rounds || 10, abil: o.endSave || abil, dc, keep: o.keep, conc: spell };
        if (o.cond && !shrugs(m, o.cond)) condition(m, o.cond, opt);
        if (o.also && !shrugs(m, o.also)) condition(m, o.also, opt);
        if (o.shaken || o.curse) m.shaky = o.rounds || 10;
        if (o.slow) m.slow = 10;
        if (o.distract || o.confuse) condition(m, "incapacitated", { rounds: 1 });
        if (o.glow) condition(m, "outlined", { rounds: 10, conc: spell });
        if (o.silence) condition(m, "silenced", { rounds: 10, conc: spell });
      }
      // friends in the area: the same save, the same trouble
      if (within && !o.pool) for (const t of within.filter(t => !api.isFoe(t))) {
        const p = S().sheets.find(x => x.id === t.sheetId), abil = o.save || (s.save && s.save.abil);
        if (!p || !(p.hp > 0)) continue;
        const move = { name: s.name, abil, dc, cond: o.cond, magic: true };
        if (o.cond && Save.immune(api.derived(p), o.cond, contextOf(p, t))) { lines.push(`${p.name} is not bothered at all.`); continue; }
        if (abil && ((c.spared || {}).careful || []).includes(t)) { lines.push(`${p.name} is safe.`); continue; }
        if (abil && save(p, t, move).made) { lines.push(`${p.name} shakes it off.`); continue; }
        const opt = { rounds: o.rounds || 10, abil, dc, conc: spell };
        for (const k of [o.cond, o.also, o.glow && "outlined", (o.distract || o.confuse) && "incapacitated"].filter(Boolean)) condition(t, k, k === "incapacitated" && !o.cond ? { rounds: 1 } : opt);
        if (o.shaken || o.curse) t.shaky = o.rounds || 10;
        if (o.slow) t.slow = 10;
        lines.push(`${p.name} is caught in it${o.cond ? ` and is ${o.cond}` : ""}!`);
      }
      if (o.pool) {
        // so many hit points of creatures, the weakest first, friends too; the spell passes over those it cannot touch
        const cond = o.sleep ? "unconscious" : o.cond, d = /^(\d+)d(\d+)$/.exec(o.pool), sheetOf = t => S().sheets.find(x => x.id === t.sheetId);
        const hp = t => (api.isFoe(t) ? t.hp : (sheetOf(t) || {}).hp), list = (within || foes).filter(t => (api.isFoe(t) ? api.standing(t) : hp(t) > 0) && !(t.conds || []).includes("unconscious"));
        const safe = t => (api.isFoe(t) ? shrugs(t, cond) || (o.sleep && (UNDEAD.test(t.name) || shrugs(t, "charmed"))) : o.sleep && !!Save.has(traited(sheetOf(t)), "fey-ancestry"));
        let pool = dice(Number(d[1]) + steps * (o.poolUp || 0) + "d" + d[2]), some = 0;
        for (const t of list) if (api.isFoe(t)) api.ready(t);
        for (const t of list.filter(t => !safe(t)).sort((a, b) => hp(a) - hp(b))) {
          if (hp(t) > pool) break;
          pool -= hp(t); some++; condition(t, cond, { rounds: o.rounds || 10, keep: true });
          lines.push(o.sleep ? `${api.capital(api.spoken(t))} falls fast asleep.` : `${api.capital(api.spoken(t))} is ${cond}.`);
        }
        if (!some) lines.push(o.sleep ? "Nobody dozes off." : "Nobody is dazzled.");
      } else if (caught && o.cond) lines.push(`${caught === 1 ? "One monster is" : caught + " monsters are"} ${o.cond === "incapacitated" ? "helpless" : o.cond}.`);
    }
    let shared = o.shared ? Number(o.heal) : null; // one amount for all of them, the worst hurt first
    if (o.shared) heroes.sort((a, b) => (a.p.hp > 0) - (b.p.hp > 0) || a.p.hp / a.p.hpMax - b.p.hp / b.p.hpMax);
    for (const { t, p } of heroes) {
      if (o.buff) {
        give(p, { name: s.name, ...o.buff, until: o.until || "fight", ...(spell ? { conc: spell } : {}) });
        if (o.buff.invisible) condition(t, "invisible", { rounds: 100, keep: true, conc: spell });
        if (o.buff.extraTurn && c.entry && c.entry.did) delete c.entry.did.action;
      }
      if (o.boon) give(p, { name: s.name, ...o.boon, until: "fight" });
      for (const k of o.clear || []) lift(t, k);
      if (o.heal) { const n = shared !== null ? shared : /d/.test(String(o.heal)) ? dice(String(o.heal)) : o.heal; const got = api.heal(p, n); if (shared !== null) shared -= got; if (got) lines.push(`${p.name} gets ${got} health back.`); }
      if (o.restore) api.restPlay(p, "long");
    }
    if (o.helper) give(sh, { name: s.name, helper: o.helper, until: o.helper.dice ? "rest" : "fight", ...(spell ? { conc: spell } : {}) });
    if (o.berries) give(sh, { name: s.name, berries: o.berries, until: "rest" });
    if ((o.on === "fallen") && api.heroSheetOf(target)) {
      const p = api.heroSheetOf(target);
      if (o.stabilize) p.death = { s: 3, f: 0 };
      else { p.death = { s: 0, f: 0 }; p.hp = o.revive === "full" ? p.hpMax : 1; }
      p.rev = (p.rev || 0) + 1;
    }
    if (o.dispel) {
      if (!api.heroSheetOf(target)) api.endConcentration(target);
      for (const k of [...(target.conds || [])]) lift(target, k);
    }
    if (o.light) api.light(sh);
    if (o.safe) { lines.push("It is safe to rest here."); if (!c.it) for (const t of heroesNear(token, 1000)) lines.push(shortRest(api.heroSheetOf(t))); }
    if (o.blink) give(sh, { name: "blink", blink: o.blink, walls: !!o.walls });
    if (o.reveal) lines.push(api.reveal(token, o.reveal, o));
    if (o.open) lines.push(api.openNear(sh, token, o.open));
    return said(lines.filter(Boolean).join(" "));
  }
  function spellHurt(m, o, made) {
    const n = dice(o.dice), got = api.harm(made ? (o.half ? Math.floor(n / 2) : 0) : n, o.type, api.numbers(m).defenses);
    return got.amount ? `${api.capital(api.spoken(m))} takes ${got.amount} damage!` + api.hurtMonster(m, got.amount) : `${api.capital(api.spoken(m))} is not hurt.`;
  }

  return { die, boons, sum, first, all, give, drop, shapeOf, beastOf, hitDicePool, stat, initAdv, save, rerolls, suffer, condition, lift, turnEnd, turnStart, fightStart, fightEnd, soak, dropped,
    blast, shortRest, longRest, quiet, warded, hardToHit, elusive, lessen, thorns, monsterSpecial, movesOf, answer, choices, outcome, checkMode };
}
module.exports = Object.freeze({ create, UNDEAD, UNHOLY, SLOT_COST, DRAGON });
