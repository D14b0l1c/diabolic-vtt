// Diabolic VTT - what a player with one or more heroes needs to be told: whose turn it is in every room, which hero is down,
// who may roll a death save, and how the hero chooser is ordered. Also the rule for which monster tokens count as defeated.
// Shared by the browser and the tests; pure, no DOM.
(function (root) {
  const isHero = s => !!s && s.role !== "npc" && s.role !== "monster";
  // the heroes a player answers for: the ones they own, plus the one they chose to play (the honour system lets them pick any)
  const mine = (sheets, name, playingId) => (sheets || []).filter(s => isHero(s) && ((!!name && s.owner === name) || (!!playingId && s.id === playingId)));
  const owned = (sheets, name) => mine(sheets, name, null);
  // a room by the name its screen is shown: title where the server gives one (a player's Devil's Die lair, without its number)
  const roomName = (maps, url, otherwise) => { const m = (maps || []).find(m => m.url === url) || {}; return m.title || m.name || otherwise || "another room"; };

  // whose turn it is in every room that has an initiative order
  function turns(state) {
    const out = [];
    for (const [map, it] of Object.entries((state && state.init) || {})) {
      const act = it && !it.waiting && Array.isArray(it.order) ? it.order[it.turn] : null; // while rolls are awaited nobody is up
      if (!act || !act.tokenId) continue;
      const token = (state.tokens || []).find(t => t.id === act.tokenId);
      out.push({ map, round: it.round, turn: it.turn, tokenId: act.tokenId, sheetId: token ? token.sheetId || null : null });
    }
    return out;
  }
  // the turns that belong to this player's heroes, in any room. key changes with every new turn, so a dismissed cue comes back
  // the next time that hero is up.
  function turnCues(state, name, playingId) {
    const heroes = mine(state && state.sheets, name, playingId), cues = [];
    for (const t of turns(state)) {
      const hero = t.sheetId && heroes.find(h => h.id === t.sheetId);
      if (hero) cues.push({ hero, map: t.map, round: t.round, turn: t.turn, key: [t.map, t.round, t.turn, hero.id].join("|") });
    }
    return cues;
  }
  // The words on a cue. here: the cue is for the hero being played, in the room on screen. rolled: this turn's death save has been rolled.
  function cueText(cue, here, room, rolled) {
    const h = cue.hero, d = h.death || {};
    if (!here) return `It is ${h.name}'s turn in ${room}.`;
    if (!(h.hp <= 0)) return `Your turn, ${h.name}! Move, then do one thing.`;
    if (d.f >= 3) return `${h.name} has died. There is nothing to do this turn.`;
    if (d.s >= 3) return `Your turn, but ${h.name} is knocked out (stable). There is nothing to roll.`;
    return `Your turn, but ${h.name} is down. ${rolled ? "You have rolled: press End my turn." : "Roll a death save."}`;
  }

  // a death save is rolled only by a character at 0 health who is neither stable nor dead
  const canDeathSave = s => !!s && Number.isFinite(s.hp) && s.hp <= 0 && !((s.death || {}).f >= 3) && !((s.death || {}).s >= 3);
  // Why this hero rolls no death save at this moment, or "". In a fight it is one roll on each of the hero's own turns, whichever
  // button rolls it. rolled: the keys (as in turnCues) of the turns whose save this screen has rolled.
  function noDeathSave(state, s, rolled) {
    if (!canDeathSave(s)) return "Death saves are only rolled at 0 health.";
    const token = ((state && state.tokens) || []).find(t => t.sheetId === s.id), it = token && ((state && state.init) || {})[token.map];
    if (!it || !Array.isArray(it.order) || !it.order.some(o => o.tokenId === token.id)) return "";
    const act = it.waiting ? null : it.order[it.turn];
    if (!act || act.tokenId !== token.id) return `Wait for ${s.name}'s turn: a death save is rolled once on each turn.`;
    return act.deathRolled || (rolled && rolled.has([token.map, it.round, it.turn, s.id].join("|"))) ? "You have rolled for this turn. Press End my turn." : "";
  }
  // a token shows as down at 0 health: a sheet's health for a sheet token, the token's own for a monster. Players are not sent a
  // monster's numbers, only a "down" flag.
  // A monster sheet the DM built reaches the players in part: with a "down" flag in place of its numbers.
  const isDown = (t, sheet) => sheet ? sheet.down === true || (Number.isFinite(sheet.hp) && sheet.hp <= 0)
    : !!t && (t.down === true || (Number.isFinite(t.hp) && Number.isFinite(t.hpMax) && t.hp <= 0));
  // campaign monster tokens at 0 health in one room: what "Remove defeated monsters" takes away. Never a token with a sheet
  // (hero, NPC, companion), never an NPC token.
  const defeated = (tokens, map) => (tokens || []).filter(t => t.map === map && !t.sheetId && (t.kind === "monster" || t.kind === "villain") && Number.isFinite(t.hp) && t.hp <= 0);

  // the hero chooser: the player's own heroes first, then everybody else's. A hero the DM keeps is not offered.
  function chooser(sheets, name, dmNames) {
    const all = (sheets || []).filter(s => isHero(s) && !(dmNames && dmNames.has(s.owner)));
    return { mine: all.filter(s => s.owner === name), others: all.filter(s => s.owner !== name) };
  }
  // the short status line under a hero's name: room, health, whose it is
  function heroLine(s, maps, name) {
    return [roomName(maps, s.room, "No room yet"), `Health ${s.hp}/${s.hpMax}`, s.owner === name ? "Yours" : s.owner ? `Player: ${s.owner}` : "No player"];
  }

  // ----- the numbers of a sheet made with the guided builder -----
  // Such a sheet carries the bonus of every d20 roll, worked out from its build each time it is saved (sheet.rolls, see
  // rollBonuses in engine/derive-sheet.js). This is the one place they are read, for the sheet, the hero panel and the
  // initiative tracker. kind: "abil" (a plain ability check), "save", "skill", "init" or "spell"; arg: the ability or skill.
  // null: a hand-filled sheet, or a number the sheet does not carry; the caller then uses the sheet's own sum, as before.
  function derivedBonus(sheet, kind, arg) {
    const r = sheet && sheet.build && sheet.rolls;
    if (!r || typeof r !== "object") return null;
    const part = { abil: r.checks, save: r.saves, skill: r.skills }[kind];
    const v = kind === "init" ? r.init : kind === "spell" ? r.spell : part && typeof part === "object" && Object.hasOwn(part, arg) ? part[arg] : null;
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  }

  // The modifier of a check or save a hero is asked to roll (the DM's "Ask a hero to roll", a hazard's save, an area event's
  // check): the derived number where the sheet carries one, so items, auras and half proficiency count; otherwise the ability
  // modifier and the proficiency the sheet has ticked. kind: "save" or "check"; skill: a skill's name, or "" for the ability alone.
  // A skill asked with another ability than its own (a Strength (Intimidation) check) swaps the ability modifier.
  const SKILL_ABILITY = { Acrobatics: "dex", "Animal Handling": "wis", Arcana: "int", Athletics: "str", Deception: "cha", History: "int", Insight: "wis", Intimidation: "cha", Investigation: "int",
    Medicine: "wis", Nature: "int", Perception: "wis", Performance: "cha", Persuasion: "cha", Religion: "int", "Sleight of Hand": "dex", Stealth: "dex", Survival: "wis" };
  function checkBonus(sheet, kind, ability, skill) {
    const s = sheet || {}, mod = k => { const n = Number((s.abil || {})[k] ?? 10); return Math.floor(((Number.isFinite(n) ? n : 10) - 10) / 2); };
    const level = Number.isInteger(s.level) ? Math.min(20, Math.max(1, s.level)) : 1, pb = 2 + Math.floor((level - 1) / 4);
    if (kind === "save") return derivedBonus(s, "save", ability) ?? mod(ability) + pb * Number(!!(s.saves || {})[ability]);
    if (!skill) return derivedBonus(s, "abil", ability) ?? mod(ability);
    const own = SKILL_ABILITY[skill], derived = derivedBonus(s, "skill", skill);
    if (derived !== null) return derived + (own && own !== ability ? mod(ability) - mod(own) : 0);
    return mod(ability) + Math.floor(pb * Math.max(0, Math.min(2, Number((s.skills || {})[skill]) || 0)));
  }

  // ----- attack rows -----
  // What one row of a sheet's attack list rolls. A row whose spell makes the target roll a saving throw has save { dc, abil }
  // and no attack roll. expr: the damage dice ("2d8+3"), "" when there are none; type: the words after the dice ("radiant").
  // A hand-typed row may start with the DC ("DC 15 DEX 2d8 radiant"): its dice are read past it, and typed tells what was read.
  // level: the hero's whole level, given for a sheet filled in by hand. A damage cantrip's row then rolls the dice of that level
  // (one die, two from level 5, three from 11, four from 17; never the level in one class), also when the row was typed with
  // another level's dice; leveled tells that the dice differ from the typed ones. The fight card rolls the same
  // (engine/hand-spells.js castRoll). Eldritch Blast gains beams instead, so its row keeps one die.
  const ABIL_SHORT = { str: "Str", dex: "Dex", con: "Con", int: "Int", wis: "Wis", cha: "Cha" };
  const CANTRIP_DIE = { "acid splash": 6, "chill touch": 8, "eldritch blast": 10, "fire bolt": 10, "poison spray": 12, "produce flame": 8, "ray of frost": 8, "sacred flame": 8, "shocking grasp": 8, "vicious mockery": 4 };
  const cantripTier = level => (level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);
  function cantripExpr(name, expr, level) {
    const key = String(name ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase(), die = Object.hasOwn(CANTRIP_DIE, key) ? CANTRIP_DIE[key] : 0;
    const m = die && Number.isFinite(Number(level)) && new RegExp("^([1-4])d" + die + "([+-]\\d+)?$").exec(String(expr));
    return m ? (key === "eldritch blast" ? 1 : cantripTier(Number(level))) + "d" + die + (m[2] || "") : String(expr);
  }
  function attackInfo(row, level) {
    const a = row || {}, text = String(a.dmg || "");
    const m = /^\s*DC\s*(\d+)(?:\s+(str|dex|con|int|wis|cha)[a-z]*)?(?:\s+sav(?:e|ing throw))?[\s,:;]*/i.exec(text);
    const rest = m ? text.slice(m[0].length) : text, dice = (rest.match(/^[\dd+\-\s]+/i) || [""])[0];
    const dc = a.save && typeof a.save === "object" ? Number(a.save.dc) : NaN;
    const save = Number.isInteger(dc) && dc > 0 && Object.hasOwn(ABIL_SHORT, a.save.abil) ? { dc, abil: a.save.abil } : null;
    // a spell that never misses has no attack roll either
    const sure = /magic missile|always hits/i.test(String(a.name || ""));
    const typedExpr = dice.replace(/\s/g, "").replace(/[+-]$/, ""), expr = level === undefined || level === null ? typedExpr : cantripExpr(a.name, typedExpr, level);
    return { ...(sure ? { sure } : {}), ...(expr !== typedExpr ? { leveled: true } : {}), save, expr, type: rest.slice(dice.length).trim(),
      typed: m ? { dc: Number(m[1]), abil: m[2] ? m[2].toLowerCase() : "" } : null };
  }
  // "Dex save, DC 15"
  const saveText = save => `${ABIL_SHORT[save.abil]} save, DC ${save.dc}`;

  // ----- feats written on a sheet filled in by hand -----
  // Whether a text names this feat as an entry of its own: a line, list item or sentence that begins with the name and
  // goes no further than a bracket, a colon or the end ("Alert", "- Alert: +5 initiative", "Dual Wielder. Alert (+5
  // initiative)."), an item of a comma list, an item of a list that begins with "Feat" ("Feats: Lucky, Alert"), or the name
  // with the word feat ("Alert feat"). The word inside a sentence ("Stay Alert. Watch the door.") is not it. A name of one
  // word is matched with its capital letter; strict: only the forms that say "feat" (a name another trait shares).
  // A name of ONE word (Alert, Brave, Lucky, Mobile) is also an everyday word, so it counts only: alone on its own line or
  // bullet; after "Feat:" or "Feats:", on that line or the lines under such a heading; with the word feat; or as an item
  // of a list that also holds a feature or feat everybody knows ("Sneak Attack 9d6, Dual Wielder, Alert"). A list of plain
  // words ("Curious, Alert, Kind", "Quiet. Alert. Loyal.") is a person's nature, not a feat.
  const KNOWN = /\b(sneak attack|second wind|action surge|cunning action|extra attack|fighting style|reckless attack|unarmored defense|danger sense|wild shape|lay on hands|divine smite|divine sense|channel divinity|bardic inspiration|jack of all trades|martial arts|uncanny dodge|arcane recovery|font of magic|pact magic|eldritch invocations|favored enemy|natural explorer|thieves[’']? cant|fey ancestry|gnome cunning|dwarven resilience|reliable talent|dual wielder|great weapon master|polearm master|crossbow expert|shield master|heavy armor master|defensive duelist|war caster|savage attacker|tavern brawler|mage slayer|darkvision|spellcasting|expertise|evasion|rage|ki|cannot be surprised)\b/i;
  // the items of a line: cut at commas, semicolons and full stops that are not inside brackets
  function items(line) {
    const out = []; let depth = 0, from = 0;
    for (let k = 0; k < line.length; k++) {
      const c = line[k];
      if (c === "(") depth++; else if (c === ")") depth = Math.max(0, depth - 1);
      else if (!depth && (c === "," || c === ";" || (c === "." && !/\d/.test(line[k + 1] || "")))) { out.push(line.slice(from, k)); from = k + 1; }
    }
    out.push(line.slice(from));
    return out.flatMap(x => x.split(/\s+and\s+(?![^(]*\))/)).map(x => x.trim()).filter(Boolean);
  }
  function featEntry(text, name) {
    const t = String(text ?? ""), words = String(name).trim().split(/\s+/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), n = words.join("[ \\t-]+"), one = words.length === 1;
    if (new RegExp("\\b" + n + "[ \\t]*(?:feat\\b|\\(feat\\))", one ? "" : "i").test(t)) return true;
    const item = new RegExp("^(?:[-*•][ \\t]*)?(?:and[ \\t]+)?" + n + "[ \\t]*(?:[:(–—-].*)?$", one ? "" : "i");
    let under = false; // the lines under a "Feats:" heading
    for (const line of t.split("\n")) {
      if (!line.trim()) { under = false; continue; }
      const feats = /^[ \t]*(?:[-*•][ \t]*)?Feats?\b[ \t]*[:–—-]?(.*)$/i.exec(line), parts = items(feats ? feats[1] : line);
      if (parts.some(x => item.test(x)) && (feats || under || !one || parts.length === 1 || parts.some(x => !item.test(x) && KNOWN.test(x)))) return true;
      if (feats) under = true;
    }
    return false;
  }

  // ----- advantage on a skill that the sheet's own words give -----
  // An item or trait written on the sheet as giving advantage on a named skill ("Cloak of the Quiet Wood: advantage on Stealth
  // checks"). Only a reminder with a switch beside that skill: the player presses it when it applies, the game never does.
  // [{ skill, from }], from being the words the line begins with.
  const EDGE_SKILLS = ["Acrobatics", "Animal Handling", "Arcana", "Athletics", "Deception", "History", "Insight", "Intimidation", "Investigation", "Medicine", "Nature", "Perception", "Performance", "Persuasion", "Religion", "Sleight of Hand", "Stealth", "Survival"];
  function skillEdges(sheet) {
    const s = sheet || {}, out = [];
    const lines = [s.inventory, s.treasure, s.features, s.features2, s.notes].flatMap(x => String(x ?? "").split(/\n|;|\.(?=\s|$)/));
    for (const line of lines) {
      const m = /(?<!dis)advantage on ([^\n]*)/i.exec(line);
      if (!m) continue;
      const from = line.slice(0, m.index).replace(/^[\s*•-]+/, "").replace(/\b(gives?|grants?|has|have|with|you have|you gain|wearer has)\s*$/i, "").replace(/[\s:(,–-]+$/, "").trim().slice(0, 40);
      for (const skill of EDGE_SKILLS) if (new RegExp("\\b" + skill + "\\b", "i").test(m[1]) && !out.some(e => e.skill === skill)) out.push({ skill, from: from || "Your sheet" });
    }
    return out;
  }

  // ----- initiative -----
  // A sheet's initiative modifier: the derived one on a sheet made with the guided builder (half proficiency, feats and items
  // included), otherwise the Dexterity modifier. The one place it is worked out, for the server's tracker and the player's own roll.
  // A sheet filled in by hand: the initiative its own text gives ("Initiative: +9"), else the Dexterity modifier and what the
  // sheet is known to add: the Alert feat (+5), a bard's Jack of All Trades (half the proficiency bonus, from level 2) and a
  // Champion's Remarkable Athlete (half, rounded up, from fighter level 7). initParts: [[words, number]], for the sheet to show.
  function initParts(sheet) {
    const s = sheet || {}, dex = Math.floor((Number((s.abil || {}).dex ?? 10) - 10) / 2), parts = [["Dexterity", dex]];
    if (s.build || s.role) return parts;
    const text = [s.features, s.notes].map(x => String(x ?? "")).join("\n"), written = /^[ \t*•-]*initiative\b[ \t]*(?:bonus|modifier)?[ \t]*[:=]?[ \t]*([+-][ \t]*\d{1,2})\b(?![ \t]*(?:from|with|for|to)\b)/im.exec(text);
    if (written) return [["Written on the sheet", Number(written[1].replace(/\s/g, ""))]];
    const growth = s.growth && typeof s.growth === "object" ? s.growth : {}, level = Math.min(20, Math.max(1, Number(s.level) || 1)), prof = 2 + Math.floor((level - 1) / 4);
    // the level in a class: from the class list, or read beside the class word in the class line ("Fighter 3 / Bard 1" is a
    // bard of level 1; a line that names one class and no number is that class at the hero's whole level)
    const classLevel = id => {
      const c = (Array.isArray(s.classes) ? s.classes : []).find(c => c && c.classId === id); if (c) return Number(c.level) || 0;
      if (Array.isArray(s.classes) && s.classes.length) return 0;
      const line = String(s.cls ?? ""), beside = new RegExp("\\b" + id + "\\b[^/,;&+\\d]*(\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)?[- ]*(?:level)?[ ]*\\b" + id + "\\b", "i").exec(line);
      if (beside) return Number(beside[1] || beside[2]) || 0;
      return new RegExp("\\b" + id + "\\b", "i").test(line) && !/[\/,;&+]/.test(line) ? level : 0;
    };
    const feat = (Array.isArray(growth.feats) ? growth.feats : []).some(f => /^(?:.*:)?alert$/i.test(String(typeof f === "string" ? f : (f && (f.id || f.name)) ?? "").trim()));
    // the Alert feat as an entry of the sheet (featEntry below), or its +5 named with it. The word inside a sentence
    // ("Stay Alert. Watch the door.") is not it.
    const traits = [s.features, s.features2].map(x => String(x ?? "")).join("\n"); // a feat is read from the features boxes only
    const entry = featEntry(traits, "Alert") || /\+[ \t]*5\b[^\n.]*\bAlert\b/.test(traits) || /\bAlert\b[^\n.]*\+[ \t]*5\b/.test(traits);
    if (feat || entry) parts.push(["Alert", 5]);
    if (classLevel("bard") >= 2) parts.push(["Jack of All Trades", Math.floor(prof / 2)]);
    else if (classLevel("fighter") >= 7 && (/champion/i.test(String((growth.subclasses || {}).fighter ?? "")) || /\b(?:Champion|Remarkable Athlete)\b/i.test(text))) parts.push(["Remarkable Athlete", Math.ceil(prof / 2)]);
    return parts;
  }
  const initMod = sheet => derivedBonus(sheet, "init") ?? initParts(sheet).reduce((n, p) => n + p[1], 0);
  // What "Roll initiative" means for a hero right now, from the tracker of the room its token is in:
  // "none" no tracker (a plain chat roll), "ask" the tracker waits for this hero, "join" a fight is on without this hero,
  // "rolled" the hero has its value.
  function initNeed(state, hero) {
    const token = hero && ((state && state.tokens) || []).find(t => t.sheetId === hero.id), it = token && ((state.init || {})[token.map]);
    if (!it || !Array.isArray(it.order) || !it.order.length) return { need: "none" };
    const o = it.order.find(o => o.tokenId === token.id);
    if (!o) return { need: "join", map: token.map };
    return o.pending ? { need: "ask", map: token.map } : { need: "rolled", map: token.map, value: o.value };
  }

  // the heroes of this player the DM's tracker is waiting for, in any room: each gets a banner with its own Roll button
  function askCues(state, name, playingId) {
    return mine(state && state.sheets, name, playingId).map(hero => ({ hero, n: initNeed(state, hero) })).filter(x => x.n.need === "ask")
      .map(x => ({ ask: true, hero: x.hero, map: x.n.map, key: ["ask", x.n.map, x.hero.id].join("|") }));
  }
  const askText = (cue, here) => (here ? `Roll initiative, ${cue.hero.name}!` : `The DM is waiting for ${cue.hero.name}'s initiative roll.`);

  // ----- groups sent into a lair -----
  // state.sent lists the groups that were sent in and are not back. A player is told when one of them holds a hero of theirs
  // while the hero they are playing is not in it. All of a player's heroes in the same group: nothing to say.
  function sentCues(state, name, playingId) {
    const heroes = owned(state && state.sheets, name), cues = [];
    for (const x of (state && state.sent) || []) {
      const ids = x.heroes || [], hero = heroes.find(h => ids.includes(h.id));
      if (!hero || (playingId && ids.includes(playingId))) continue;
      cues.push({ sent: true, hero, lair: x.lair || "a lair", key: ["sent", x.key, hero.id].join("|") });
    }
    return cues;
  }
  const sentText = cue => `${cue.hero.name}'s group was sent to ${cue.lair}.`;

  // ----- the DM's Online list: who is here and which hero they are playing -----
  function presenceLine(user, sheets) {
    const u = user || {}, head = `${u.name} (${u.dm ? "DM" : "player"})`;
    if (u.dm) return head;
    const all = (sheets || []).filter(isHero), now = u.playing && all.find(s => s.id === u.playing), rest = all.filter(s => s.owner === u.name && s !== now);
    if (now) return `${head} — playing ${now.name}${now.owner !== u.name ? ` (${now.owner ? now.owner + "'s hero" : "nobody's hero"})` : ""}${rest.length ? ` (also owns ${rest.map(s => s.name).join(", ")})` : ""}`;
    return rest.length ? `${head} — owns ${rest.map(s => s.name).join(", ")}; no hero chosen yet` : `${head} — no hero yet`;
  }

  const api = { isHero, mine, owned, roomName, turns, turnCues, cueText, canDeathSave, noDeathSave, isDown, defeated, chooser, heroLine,
    derivedBonus, checkBonus, attackInfo, cantripExpr, saveText, featEntry, skillEdges, initMod, initParts, initNeed, askCues, askText, sentCues, sentText, presenceLine };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.HeroCues = api;
})(this);
