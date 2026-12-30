// Diabolic VTT - finds the homebrew in the text of a PDF, or in pasted text: monsters, spells, magic items, equipment tables, feats, backgrounds,
// races, classes and the paths of the game's classes, by the lines a 5e rulebook writes them with (docs/homebrew-pdf.md). Only what the text says is taken:
// a field it does not say stays empty, and homebrew-fields.js asks for it.
//   find(lines, { as })   { entries: [{ kind, id, name, data, page, source, left }], notes: [what was seen and not taken, in words] }
//   linesOf(text)         the lines of pasted text
// A line is { text, cells, size, bold, x, page }, as client/pdf-text.js gives them. as: the kind of a text that is one thing, chosen by a person.
// Pure: no page, no files; the browser and the server use the same.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./homebrew-fields.js"), require("./monster-statblock.js"), require("./import-formats.js"));
  else root.HomebrewText = factory(root.HomebrewFields, root.MonsterStatblock, root.ImportFormats);
})(typeof globalThis === "object" ? globalThis : this, function (Fields, Statblock, Formats) {
  "use strict";
  const { SCHOOLS, DAMAGE, CLASSES, SKILLS, slug } = Fields, LIMITS = { lines: 150000, entries: 1500, text: 15000 };
  const LANGUAGES = ["Common", "Dwarvish", "Elvish", "Giant", "Gnomish", "Goblin", "Halfling", "Orc", "Abyssal", "Celestial", "Draconic", "Deep Speech", "Infernal", "Primordial", "Sylvan", "Undercommon"];
  const any = list => "(?:" + list.join("|") + ")", rx = (s, f = "i") => new RegExp(s, f), number = { one: 1, a: 1, an: 1, two: 2, three: 3 };
  const straight = s => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u2212/g, "-");
  const linesOf = text => String(text || "").replace(/\r\n?/g, "\n").split("\n").slice(0, LIMITS.lines).map(l => ({ text: l.replace(/^[#>*\s]+(?=\S)/, m => /^\s+$/.test(m) ? "" : "").replace(/\*\*|__/g, "").replace(/\s+/g, " ").trim(), cells: l.split(/\t| {2,}|\s*\|\s*/).map(c => c.trim()).filter(Boolean), size: 0, bold: /^\s*(#|\*\*)/.test(l), x: 0, page: 1, blank: !l.trim() }));
  // A name in capitals is written as a title.
  const SMALL = /^(a|an|and|at|by|for|from|in|of|on|or|the|to|with)$/i;
  const title = s => { s = s.replace(/\s+/g, " ").replace(/[.:]$/, "").trim(); return /\p{Ll}/u.test(s.replace(/\b(of|the|and)\b/g, "")) ? s : s.toLowerCase().replace(/[\p{L}\p{N}']+/gu, (w, i) => i && SMALL.test(w) ? w : w[0].toUpperCase() + w.slice(1)); };

  // ---------- the lines each kind is known by ----------
  const school = any(SCHOOLS), ORDINAL = "(\\d{1,2})(?:st|nd|rd|th)";
  const SPELL = [rx(`^(\\d)(?:st|nd|rd|th)?[- ]?level ([a-z]+)\\b(.*)$`), rx(`^(${school}) cantrip\\b(.*)$`), rx(`^level (\\d) (${school})\\b(.*)$`), rx(`^cantrip,? (${school})\\b(.*)$`)];
  function spellLine(t, next) {
    let m = SPELL[0].exec(t); if (m && /^\s*([(,].*)?$/.test(m[3]) && (SCHOOLS.includes(m[2].toLowerCase()) || next.some(l => /^casting time\b/i.test(l)))) return { level: Number(m[1]), school: m[2].toLowerCase(), rest: m[3] };
    if ((m = SPELL[1].exec(t))) return { level: 0, school: m[1].toLowerCase(), rest: m[2] };
    if ((m = SPELL[2].exec(t))) return { level: Number(m[1]), school: m[2].toLowerCase(), rest: m[3] };
    return (m = SPELL[3].exec(t)) ? { level: 0, school: m[1].toLowerCase(), rest: m[2] } : null;
  }
  const RARITY = /\b(?:very rare|uncommon|common|rare|legendary|artifact|rarity (?:varies|by \w+)|unique|unknown rarity)\b/i;
  const ITEM = /^(wondrous item|(?:magic )?weapon|armor|potion|ring|rod|staff|wand|scroll|ammunition|shield|instrument|adventuring gear|tattoo|trinket|elixir|poison)\b\s*(\([^)]*\)?)?\s*,/i;
  const itemLine = (t, next) => { if (!ITEM.test(t)) return null; const both = t + " " + (next || ""); return RARITY.test(t) ? (/\([^)]*$/.test(t) || /,$/.test(t) || /^(or\b|\()/.test(next || "") ? { type: both, used: 2 } : { type: t, used: 1 }) : RARITY.test(both) && t.length > 25 ? { type: both, used: 2 } : null; };
  const SIZES = any(Statblock.SIZES), MONSTER = rx(`^${SIZES}(?: or ${SIZES})? [a-z].*(,|\\))`), AC = /^(armor class|ac)\b[: ]*(\d|$)/i;
  const FEATURE = [rx(`^(?:starting |beginning |also |and )?(?:at|when you reach|by|upon reaching|once you reach|when you choose this [a-z ]+ at) ${ORDINAL}[- ]level\\b`), rx(`^(?:starting|beginning) (?:at|when you [a-z ]+ at) ${ORDINAL}[- ]level\\b`), rx(`^${ORDINAL}[- ]level [a-z' ]+ feature\\b`)];
  // "When you join the College of Lore at 3rd level", in the first words under a heading
  const EARLY = rx(`^[^.]{0,110}?\\b(?:at|reach|reaching|by|from) ${ORDINAL}[- ]level\\b`), featureLevel = t => { for (const r of FEATURE) { const m = r.exec(t); if (m) return Number(m[1]); } const m = rx(`^when you (?:choose|select|take|join) this [a-z ]+ (?:at|when you reach) ${ORDINAL} level`).exec(t); return m ? Number(m[1]) : 0; };
  const COST = /^([\d,]+(?:\.\d+)?) ?([csegp]p)$/i, WEIGHT = /^(\d+)?(?:[ -]?(\d)\/(\d))? ?(?:lbs?\.?|pounds?)$/i, HIT = rx(`^(\\d{1,2}d\\d{1,3}(?: ?[+-] ?\\d+)?|\\d{1,2}) ${any(DAMAGE)}$`), WEARS = /^\+?(\d{1,2})( ?\+ ?dex(?:terity)?(?: modifier)?(?: ?\(max\.? ?\+?2\))?)?$/i;
  const poundsOf = c => { const m = WEIGHT.exec(c); return m && (m[1] || m[2]) ? Number(m[1] || 0) + (m[2] ? Number(m[2]) / Number(m[3]) : 0) : undefined; };
  const costOf = c => { const m = COST.exec(c); return m ? { amount: Number(m[1].replace(/,/g, "")), unit: m[2].toLowerCase() } : undefined; };

  // ---------- lines to text ----------
  const BULLET = /^[\u2022\u25cf\u25aa\u00b7*-]\s+/, RUN_IN = /^((?:[A-Z][\w'()+/-]*|\d+|of|the|and|to|in|with|a|an|for|or)(?: (?:[A-Z(+][\w'()+/-]*|\d+|of|the|and|to|in|with|a|an|for|or)){0,6})[.:] ?(?=\S|$)/;
  function prose(lines, words) {
    const out = []; let before = null; const full = Math.max(...lines.map(l => l.text.length), 1);
    for (const l of lines) {
      const t = l.text; if (!t) { before = null; continue; }
      const own = !before || BULLET.test(t) || l.size && before.size && Math.abs(l.size - before.size) > 1 || l.bold !== before.bold || before.text.length < full * 0.8 && RUN_IN.test(straight(t)) || /[.!?:)"\u201d]$/.test(before.text) && (before.text.length < full * 0.72 || RUN_IN.test(straight(t)) || l.page === before.page && l.x - before.x > 4 && l.x - before.x < 30);
      if (own) out.push(t.replace(BULLET, "- "));
      else if (/\p{Ll}-$/u.test(out.at(-1)) && /^\p{Ll}/u.test(t)) { const a = /[\p{L}-]+-$/u.exec(out.at(-1))[0], b = /^\p{L}+/u.exec(t)[0]; out[out.length - 1] = (words.has((a + b).toLowerCase()) && !words.has((a.slice(0, -1) + b).toLowerCase()) ? out.at(-1) : out.at(-1).slice(0, -1)) + t; }
      else out[out.length - 1] += (/[-\u2014\u2013]$/.test(out.at(-1)) ? "" : " ") + t;
      before = l;
    }
    return out;
  }
  const whole = list => list.join("\n\n").replace(/\n\n(?=- )/g, "\n").slice(0, LIMITS.text);
  // "Casting Time: 1 action", with what the line under it still says of it
  function labelled(lines, labels) {
    const found = {}; let i = 0, now = null;
    for (; i < lines.length; i++) {
      const t = straight(lines[i].text), hit = labels.find(([, r]) => r.test(t));
      if (hit) { found[now = hit[0]] = t.replace(hit[1], "").trim(); continue; }
      if (!now || /[.!?]$/.test(found[now]) || !t || !(/[,(]$|\b(and|or|a|an|the|of|to|which|you|that|as|worth|from|within)$/i.test(found[now]) || /^[a-z(]/.test(t) || (found[now].match(/\(/g) || []).length > (found[now].match(/\)/g) || []).length)) break;
      found[now] += (found[now].endsWith("-") ? "" : " ") + t;
    }
    return { found, rest: lines.slice(i) };
  }
  const oneOf = (list, text) => list.filter(x => rx("\\b" + x + "\\b").test(text));

  // ---------- one reader for each kind: (lines of the entry after its name, context) -> data ----------
  const READERS = {
    spell(lines, { line, words }) {
      const { found: f, rest } = labelled(lines, [["castingTime", /^casting time\b[:.]?/i], ["range", /^range(?:\/area)?\b[:.]?/i], ["components", /^components?\b[:.]?/i], ["duration", /^duration\b[:.]?/i], ["classes", /^(?:classes|spell lists?|available (?:to|for))\b[:.]?/i], ["target", /^(?:target|area)\s*:/i]]), d = { level: line.level, school: line.school }, body = prose(rest, words);
      const given = oneOf(CLASSES, line.rest); let list = f.classes ? oneOf(CLASSES, f.classes) : [];
      for (let i = body.length - 1; i >= Math.max(0, body.length - 2); i--) { const m = /^(?:- )?(?:classes|spell lists?)[.:] ?(.+)$/i.exec(body[i]); if (m && oneOf(CLASSES, m[1]).length) { list = oneOf(CLASSES, m[1]); body.splice(i, 1); } }
      if (given.length || list.length) d.classes = given.length ? given : list;
      if (f.castingTime) { const c = f.castingTime.replace(/\s*(?:or|\()?\s*ritual\)?$/i, ""); d.castingTime = /^(action|bonus action|reaction)\b/i.test(c) ? "1 " + c[0].toLowerCase() + c.slice(1) : c; }
      d.ritual = /\britual\b/i.test(line.rest + " " + (f.castingTime || "")); if (f.range) d.range = f.range;
      if (f.components) { try { const c = Fields.READ.components(f.components.replace(/\.$/, "")); d.components = c.letters; if (c.material) d.material = c.material.slice(0, 400); } catch (e) { if (!(e instanceof Fields.FieldError)) throw e; } }
      if (f.duration) { d.concentration = /^concentration\b/i.test(f.duration); d.duration = f.duration.slice(0, 80); }
      d.text = whole(body);
      if (d.level === 0) { // what gives a cantrip its attack line
        const t = d.text, hit = rx(`(\\d{1,2}d\\d{1,3}(?: ?[+-] ?\\d+)?) (${any(DAMAGE)}) damage`).exec(t), a = /\b(ranged|melee) spell attack/i.exec(t), s = /\b(strength|dexterity|constitution|intelligence|wisdom|charisma) saving throw/i.exec(t);
        if (hit && (a || s)) { d.damage = hit[1].replace(/ /g, ""); d.damageType = hit[2].toLowerCase(); if (a) d.attack = a[1].toLowerCase(); else d.save = Fields.ABILITIES[s[1].toLowerCase()]; }
      }
      return d;
    },
    "magic-item"(lines, { line, words }) {
      const type = line.type.replace(/\s+/g, " ").trim(), d = { type: type.replace(/\s*\(requires attunement.*$/i, "").slice(0, 160), category: (/^magic weapon/i.test(type) ? "weapon" : ITEM.exec(type)[1]).toLowerCase() }, by = /\(requires attunement(?: by (?:an? )?([^)]*))?\)?/i.exec(type), text = whole(prose(lines.slice(line.used - 1), words));
      const rare = [...type.replace(/\([^)]*attunement[^)]*\)?/i, "").matchAll(/\b(very rare|uncommon|common|rare|legendary|artifact)\b/gi)].map(m => m[1].toLowerCase()); if (rare.length) d.rarity = [...new Set(rare)]; else if (/rarity (varies|by)/i.test(type)) d.rarity = ["varies"];
      d.attunement = !!by; if (by && by[1]) { const who = oneOf(CLASSES, by[1]); if (who.length) d.attunementBy = { kind: "class", values: who }; else if (/spellcaster/i.test(by[1])) d.attunementBy = { kind: "spellcaster" }; else if (/alignment/i.test(by[1])) d.attunementBy = { kind: "alignment", values: oneOf(["good", "evil", "lawful", "chaotic", "neutral"], by[1]) }; }
      const c = /\bhas (\d{1,3}) charges\b/i.exec(text); if (c) { const back = /\bregains? (?:all|[\dd +]+)[^.]*?\b(?:at|each|every|daily) (dawn|dusk|midnight|day at dawn)/i.exec(text); d.charges = { max: Number(c[1]), ...(back ? { recharge: back[1] === "day at dawn" ? "dawn" : back[1].toLowerCase() } : {}) }; }
      const worn = /\b(?:gain|have|grants?|grant you|get) an? \+(\d) bonus to (AC|attack and damage rolls|attack rolls|damage rolls|saving throws|AC and saving throws)\b(?! (?:against|made|when|while|if|until))/i.exec(text), up = d.rarity && d.rarity.length > 1;
      if (worn && !up) { const n = Number(worn[1]), to = worn[2].toLowerCase(); if (/\bac\b/.test(to)) d.acBonus = n; if (/saving/.test(to)) d.saveBonus = n; if (/attack/.test(to)) d.attackBonus = n; if (/damage/.test(to)) d.damageBonus = n; }
      if (["potion", "scroll", "elixir", "ammunition", "poison"].includes(d.category)) d.consumable = true;
      d.text = text; return d;
    },
    feat(lines, { words }) {
      const { found, rest } = labelled(lines, [["pre", /^prerequisites?\s*[:.]/i]]), d = {}; let body = rest;
      if (found.pre) d.prerequisite = found.pre.replace(/\.$/, "").slice(0, 200); else { const m = /\(prerequisite: (.+?)\)/i.exec((lines[0] || {}).text || ""); if (m) d.prerequisite = m[1]; if (/^(?:general|origin|epic boon|fighting style) feat\b/i.test((lines[0] || {}).text || "")) body = lines.slice(1); }
      d.text = whole(prose(body, words)); const up = increases(d.text, 2); if (up) d.abilityBonus = up; return d;
    },
    background(lines, { words }) {
      const from = lines.findIndex(l => /^skill proficienc/i.test(l.text)), { found: f } = labelled(lines.slice(from), [["skills", /^skill proficienc(?:y|ies)\s*[:.]?/i], ["tools", /^tool proficienc(?:y|ies)\s*[:.]?/i], ["languages", /^languages?\s*[:.]/i], ["equipment", /^equipment\s*[:.]/i], ["scores", /^ability scores?\s*[:.]/i], ["feat", /^feat\s*[:.]/i]]), d = {};
      const skills = SKILLS.filter(s => rx("\\b" + s + "\\b").test(f.skills || "")); if (skills.length) d.skills = skills.slice(0, 2);
      const n = /\b(one|two|any one|any two|a|an)\b[^.]*\b(?:languages?|of your choice|choice)/i.exec(f.languages || ""), langs = !f.languages || /^none/i.test(f.languages) ? 0 : n ? number[n[1].toLowerCase().replace("any ", "")] : Math.min(2, f.languages.split(/,| and /).filter(x => x.trim()).length);
      if (f.languages !== undefined || f.tools !== undefined) { d.languageChoices = Math.min(2, langs); d.toolChoices = 2 - d.languageChoices; }
      if (f.tools && !/\bof your choice\b|\bone type\b|^none/i.test(f.tools)) d.tools = f.tools.replace(/\.$/, "").split(/,| and /).map(s => s.trim().slice(0, 60)).filter(Boolean).slice(0, 2);
      for (const l of lines) { const m = /^feature\s*:\s*(.+)$/i.exec(l.text); if (m) { d.feature = title(m[1]).slice(0, 120); break; } }
      d.text = whole(prose(lines, words)); return d;
    },
    race(lines, { words }) {
      const list = prose(lines, words), t = straight(list.join("\n")), d = {}, part = name => { const m = rx(`^${name}[.:]\\s*(.+)$`, "im").exec(t); return m ? m[1] : ""; };
      const up = increases(part("ability score increases?"), 4); if (up) d.abilityBonus = up;
      const size = /\b(?:size is|you are|you're) (small|medium|large)\b/i.exec(part("size")); if (size) d.size = size[1].toLowerCase();
      const speed = /\b(\d{1,3}) ?(?:feet|ft)/i.exec(part("speed")); if (speed) d.speed = Number(speed[1]);
      const dark = /\b(\d{2,3}) ?(?:feet|ft)/i.exec(part("(?:superior )?darkvision")); if (dark) d.darkvision = Number(dark[1]);
      const spoken = LANGUAGES.filter(l => rx("\\b" + l + "\\b", "").test(part("languages?").split(/\. /)[0])); if (spoken.length) d.languages = spoken;
      const skills = SKILLS.filter(s => rx(`(?:have|gain|are) proficien(?:cy|t) (?:in|with) (?:the )?[^.]*\\b${s}\\b`, "").test(t)); if (skills.length && skills.length < 4) d.skills = skills;
      const hard = DAMAGE.filter(x => rx(`resistance to [^.]*\\b${x}\\b[^.]*damage`).test(t)); if (hard.length && hard.length < 5) d.resistances = hard;
      const traits = [...new Set(list.map(p => RUN_IN.exec(straight(p))).filter(Boolean).map(m => m[1]).filter(n => !/^(ability score increases?|age|alignment|size|speed|languages?|subraces?|creature type|type|life span)$/i.test(n)))]; if (traits.length) d.traits = traits.slice(0, 12).map(s => s.slice(0, 60));
      d.text = whole(list); return d;
    },
    ability: (lines, { words }) => ({ text: whole(prose(lines, words)) }),
    // somebody: what stands behind a name of a field, a stat block if there is one, and the rest is what is told of them
    npc(lines, { words }) {
      const named = [["race", /^race\s*[:.]\s*/i], ["class", /^class\s*[:.]\s*/i], ["level", /^level\s*[:.]\s*/i], ["role", /^(?:role|occupation|who they are)\s*[:.]\s*/i], ["size", /^size\s*[:.]\s*/i], ["alignment", /^alignment\s*[:.]\s*/i], ["monster", /^(?:stat block|statistics|uses the numbers of)\s*[:.]\s*(?:use |of )?(?:the |an? )?/i], ["dmNotes", /^(?:notes for the dm(?: only)?|dm notes?|secrets?)\s*[:.]\s*/i]], d = {}, rest = [];
      const at = lines.findIndex((l, i) => MONSTER.test(straight(l.text)) && lines.slice(i + 1, i + 4).some(x => AC.test(straight(x.text)))), before = at < 0 ? lines : lines.slice(0, at);
      if (at >= 0) { const [m] = Statblock.readText("X\n" + olderBlock(lines.slice(at)).text).monsters; if (m) { const { name, size, type, tags, alignment, legendaryIntro, ...numbers } = m; Object.assign(d, { size, type, alignment, statBlock: numbers }); } }
      let secret = false; // a note for the DM goes on until an empty line or another name: none of it may land in what players may know
      for (const l of before) { const t = straight(l.text), hit = named.find(([k, r]) => r.test(t) && d[k + "?"] === undefined); if (!hit) { if (secret && t) d.dmNotes = d.dmNotes ? d.dmNotes + " " + t : t; else { secret = false; rest.push(l); } continue; } secret = hit[0] === "dmNotes"; const v = t.replace(hit[1], "").replace(secret ? /^$/ : /\.$/, "").trim(); d[hit[0] + "?"] = 1; try { if (v) d[hit[0]] = Fields.read("npc", hit[0], v); } catch (e) { if (!(e instanceof Fields.FieldError)) throw e; d[hit[0]] = v; } }
      for (const k of Object.keys(d)) if (k.endsWith("?")) delete d[k]; if (d.statBlock) delete d.monster;
      const text = whole(prose(rest, words)).slice(0, 6000); if (text) d.text = text; return d;
    },
    // only what a line "It does:" says is read; what a text tells in other words is not guessed at
    condition(lines, { words }) {
      const i = lines.findIndex(l => /^(?:what it does|does|effects?)\s*:/i.test(l.text)), d = {}; let left = lines;
      if (i >= 0) { let n = i + 1; const said = [straight(lines[i].text).replace(/^[^:]*:\s*/, "")]; while (n < lines.length && lines[n].text) said.push(straight(lines[n++].text)); try { const does = Fields.read("condition", "does", said.filter(Boolean).join("\n")); if (does.length) { d.does = does; left = [...lines.slice(0, i), ...lines.slice(n)]; } } catch (e) { if (!(e instanceof Fields.FieldError)) throw e; } }
      const text = whole(prose(left, words)); if (text) d.text = text; return d;
    },
    item(lines, { words }) { const text = whole(prose(lines, words)), d = { text }; for (const [, a, u] of text.matchAll(/\b([\d,]+) ?([csegp]p)\b/g)) { d.cost = costOf(a + " " + u); break; } const w = /\b(?:weighs?|weight:?) (\d+(?:\.\d+)?) ?(?:lb|pound)/i.exec(text); if (w) d.weight = Number(w[1]); return d; },
  };
  // "Your Dexterity score increases by 2, and your Wisdom score increases by 1."
  function increases(t, most) {
    if (/ability scores each increase by 1/i.test(t)) return { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 };
    const out = {}; for (const m of straight(t).matchAll(/\b(strength|dexterity|constitution|intelligence|wisdom|charisma)(?: score)?(?:,? (?:and|or) [a-z]+)?(?: scores?)? (?:score )?(?:increases?|is increased) by (\d)/gi)) if (!/ or [a-z]+ (?:scores? )?increases?/i.test(m[0]) && Number(m[2]) <= most) out[Fields.ABILITIES[m[1].toLowerCase()]] = Number(m[2]);
    if (most === 2) for (const m of straight(t).matchAll(/increase your (strength|dexterity|constitution|intelligence|wisdom|charisma) score by (\d)/gi)) out[Fields.ABILITIES[m[1].toLowerCase()]] = Number(m[2]);
    return Object.keys(out).length ? out : null;
  }

  // ---------- a whole class: its box of proficiencies, its table by level, the features with their texts, and its paths ----------
  function classData(k, end, { all, T, rank, words, paths }) {
    const lines = all.slice(k + 1, end), text = T.slice(k + 1, end), d = {}, one = r => { for (let i = 0; i < text.length; i++) { const m = r.exec(text[i]); if (m) { let t = text[i].slice(m[0].length).trim(); for (let j = i + 1; j < Math.min(i + 5, text.length) && !/^[A-Z][A-Za-z ]+:/.test(text[j]) && !rank(k + 1 + j) && (/[,;]$|\b(and|or|from)$/.test(t) || /^[a-z(]/.test(text[j])); j++) t += " " + text[j]; return t; } } return ""; };
    const die = /(?:1?d)(6|8|10|12)\b/i.exec(one(/^hit dic?e\s*:/i)); if (die) d.hitDie = Number(die[1]);
    const saves = Object.keys(Fields.ABILITIES).filter(a => rx("\\b" + a).test(one(/^saving throws?(?: proficiencies)?\s*:/i))).map(a => Fields.ABILITIES[a]); if (saves.length) d.saves = saves;
    const armor = one(/^armor(?: training| proficiencies)?\s*:/i); d.armor = /all armor/i.test(armor) ? ["light", "medium", "heavy"] : ["light", "medium", "heavy"].filter(x => rx("\\b" + x).test(armor)); if (/shield/i.test(armor)) d.armor.push("shields");
    const ids = t => t.replace(/\([^)]*\)/g, "").split(/,| and /).map(x => x.trim()).filter(x => x && !/^none\b/i.test(x)), weapons = one(/^weapons?(?: proficiencies)?\s*:/i);
    d.weapons = [...new Set(ids(weapons).map(x => /^(simple|martial)\b/i.test(x) ? x.split(" ")[0].toLowerCase() : slug(x.replace(/ves$/i, "f").replace(/s$/i, ""))).filter(Boolean))].slice(0, 20);
    d.tools = ids(one(/^tools?(?: proficiencies)?\s*:/i)).filter(x => !/choice|one type|choose/i.test(x)).map(slug).slice(0, 6);
    const skills = one(/^skills?(?: proficiencies)?\s*:/i), n = /\b(any|choose|pick)?\s*(any )?(one|two|three|four|five|\d)\b/i.exec(skills), some = SKILLS.filter(x => rx("\\b" + x + "\\b").test(skills)); if (n) d.skillCount = { one: 1, two: 2, three: 3, four: 4, five: 5 }[n[3].toLowerCase()] || Number(n[3]); if (some.length) d.skills = some; else if (/\bany\b/i.test(skills)) d.skills = [...SKILLS];
    // "3rd  +2  Quick Step, Harbor Path feature  2  3"
    const list = [], asi = [], attacks = [], known = [], cantrips = [], head = text.filter(t => /\b(cantrips|spells known|slots?|1st 2nd|features)\b/i.test(t) && t.length < 90).join(" "), counted = text.some(t => /\bknown +known\b|cantrips known +spells known|^level\b.*\bspells known\b/i.test(t)); let nine = false;
    for (let i = 0; i < text.length; i++) {
      const m = /^(\d{1,2})(?:st|nd|rd|th)? +\+\d\b/.exec(text[i]), cells = lines[i].cells || []; if (!m || cells.length < 3) continue; const level = Number(m[1]); if (level < 1 || level > 20) continue;
      let names = straight(cells.slice(1).find(c => /[A-Za-z]{3}/.test(c)) || ""); const next = text[i + 1] || ""; if (names && next && next.length < 45 && !/^\d/.test(next) && !rank(k + 2 + i) && /^\d/.test(text[i + 2] || "")) names += " " + next;
      for (const x of names.split(/, (?![^(]*\))/).map(x => title(x.replace(/[,\s]+$/, ""))).filter(x => /[A-Za-z]{2}/.test(x))) { if (/^ability score (improvement|increase)/i.test(x)) asi.push(level); else { if (/^extra attack/i.test(x)) attacks.push({ level, count: 2 + attacks.length }); if (!/ feature$/i.test(x)) list.push({ level, name: x.slice(0, 120) }); } }
      const after = cells.slice(cells.findIndex(c => /^\+\d/.test(c)) + 1), nums = (/^\d+$/.test(after[0] || "") ? after : after.slice(1)).map(c => /^\d+$/.test(c) ? Number(c) : 0), at = /cantrips/i.test(head) ? 1 : 0; if (nums.length > 9) nine = true;
      const step = (to, v) => { if (v && (!to.length || v > to.at(-1).count)) to.push({ level, count: v }); }; if (at) step(cantrips, nums[0]); if (counted) step(known, nums[at]);
    }
    // the texts, by the headings; without a table they give the levels too
    const heads = []; for (let i = k + 1; i < end; i++) if (rank(i) && !rank(i + 1) && !paths.some(p => i >= p.from && i < p.end)) heads.push(i);
    heads.forEach((i, j) => { const name = title(all[i].text), body = whole(prose(all.slice(i + 1, heads[j + 1] || end), words)).slice(0, 4000), hit = list.find(f => !f.text && f.name.toLowerCase().replace(/\s*\(.*$/, "") === name.toLowerCase()) || list.find(f => !f.text && f.name.length > 3 && name.toLowerCase().startsWith(f.name.toLowerCase() + " ")), level = featureLevel(T[i + 1] || "") || Number((/^level (\d+):/i.exec(name) || [])[1] || 0) || Number((EARLY.exec((T[i + 1] || "") + " " + (T[i + 2] || "")) || [])[1] || 0); if (hit) { hit.text = body; if (name.length > hit.name.length) hit.name = name; } else if (level && !/^(ability score|hit points$|cantrips$|spells known|spell slots|proficiencies$|equipment$|quick build)/i.test(name) && !list.some(f => f.name.toLowerCase() === name.toLowerCase())) list.push({ level, name: name.replace(/^level \d+: /i, ""), text: body }); });
    const seen = new Set(), chosen = list.filter(f => { const key = f.level + f.name.toLowerCase(); if (seen.has(key) || !f.name) return false; seen.add(key); return true; }).sort((a, b) => a.level - b.level).slice(0, 60); if (chosen.length) d.featuresByLevel = chosen;
    if (asi.length) d.improvementLevels = [...new Set(asi)].sort((a, b) => a - b).slice(0, 7); if (attacks.length) d.attacksByLevel = attacks.slice(0, 4);
    const sound = (steps, most) => steps.length > 1 && steps.every(x => x.count <= most), t = text.join(" "), by = /\b(intelligence|wisdom|charisma) is your spellcasting ability/i.exec(t);
    if (by) { const type = /\bslot level\b|pact magic/i.test(t) ? "pact" : nine || /\b9th\b/.test(head) ? "full" : "half", fixed = sound(known, 40), lists = CLASSES.filter(c => rx(`(?:from|on) the ${c} spell list`).test(t)); d.casting = { type, ability: Fields.ABILITIES[by[1].toLowerCase()], mode: fixed ? "known" : "prepared", ...(sound(cantrips, 10) ? { cantrips } : {}), ...(fixed ? { known } : {}), ...(lists.length ? { lists } : {}) }; }
    if (paths.length) { const own = paths.map(p => ({ id: slug(p.name).slice(0, 60), name: p.name, featuresByLevel: p.data.featuresByLevel || [] })).filter(p => p.featuresByLevel.length); if (own.length) { d.pathLevel = Math.min(...own.flatMap(p => p.featuresByLevel.map(f => f.level))); d.paths = own.filter(p => p.featuresByLevel.some(f => f.level === d.pathLevel)).slice(0, 12); } }
    const intro = heads.find(i => i > k + 1) || end; d.text = whole(prose(all.slice(k + 1, intro), words)).slice(0, 6000); if (!d.text) delete d.text; return d;
  }

  // ---------- monsters: the block is cut out here and read by monster-statblock.js ----------
  // The newer layout ("AC 15", "HP 45 (6d8 + 18)", "CR 3 (XP 700)", an ability table with saves) is written as the older one first.
  function olderBlock(lines) {
    const out = [], scores = new Map(), saves = [], notes = []; let bonus = false, cut = false;
    for (const l of lines) {
      let t = straight(l.text), m;
      if (/^(lair actions|regional effects|mythic actions|.{0,40}'s lair)$/i.test(t)) { cut = true; notes.push(title(t)); }
      if (/^(actions|reactions|legendary actions)$/i.test(t)) { bonus = false; cut = false; } if (cut || /^(traits|mod save.*)$/i.test(t)) continue;
      if (/^bonus actions$/i.test(t)) { bonus = true; if (!out.some(x => /^actions$/i.test(x))) out.push("Actions"); continue; }
      if ((m = /^AC\b:? *(\d+)(.*?)(?:\s*initiative\b.*)?$/i.exec(t))) t = "Armor Class " + m[1] + m[2]; else if ((m = /^HP\b:? *(\d.*)$/i.exec(t))) t = "Hit Points " + m[1];
      else if ((m = /^CR\b:? *([\d/]+)(?: *\((?:XP )?([\d,]+)(?: XP)?.*)?$/i.exec(t))) t = "Challenge " + m[1] + (m[2] ? ` (${m[2]} XP)` : "");
      else { const some = [...t.matchAll(/\b(str|dex|con|int|wis|cha) (\d{1,2}) ([+-]?\d+) ([+-]?\d+)/gi)]; if (some.length) { for (const s of some) { scores.set(s[1].toLowerCase(), Number(s[2])); if (Number(s[3]) !== Number(s[4])) saves.push(s[1].toUpperCase() + " " + s[4]); } if (scores.size === 6) { out.push("STR DEX CON INT WIS CHA", ["str", "dex", "con", "int", "wis", "cha"].map(k => { const n = Math.floor((scores.get(k) - 10) / 2); return scores.get(k) + " (" + (n < 0 ? n : "+" + n) + ")"; }).join(" ")); if (saves.length) out.push("Saving Throws " + saves.splice(0).join(", ")); } continue; } }
      // its shorter lines, attacks and saving throws in the older words, which the table knows how to play
      if ((m = /^(resistances|vulnerabilities)\b:? +(?=\S)/i.exec(t))) t = "Damage " + title(m[1]) + " " + t.slice(m[0].length);
      else if ((m = /^immunities\b:? +(\S.*)$/i.exec(t))) { const all = m[1].split(/[;,] */), damage = all.filter(x => rx("^" + any(DAMAGE) + "$").test(x.trim())), rest = all.filter(x => !damage.includes(x)); if (damage.length) out.push("Damage Immunities " + damage.join(", ")); if (!rest.length) continue; t = "Condition Immunities " + rest.join(", "); }
      else if (/^gear\b +\S/i.test(t) && !out.some(x => /^challenge\b/i.test(x))) continue;
      t = t.replace(/\b(Melee or Ranged|Melee|Ranged) Attack Roll: *([+-] ?\d+)/gi, "$1 Weapon Attack: $2 to hit").replace(/\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: *DC (\d+)/gi, "DC $2 $1 saving throw").replace(/\. *(?:First )?Failure: *(?=\d+ \()/gi, ", taking ").replace(/\bSuccess: *Half damage\b/gi, "Half damage on a successful save");
      if (bonus && RUN_IN.test(t)) t = t.replace(RUN_IN, (all, name) => name + " (Bonus Action). ");
      out.push(t);
    }
    return { text: out.join("\n"), notes };
  }

  // ---------- the whole text ----------
  function find(input, { as = "" } = {}) {
    if (Formats.has(input)) return { entries: Formats.read(input.slice(0, LIMITS.lines)), notes: [] }; // a sheet somebody filled in says itself what is what
    const all = input.slice(0, LIMITS.lines).filter(l => l.text || l.blank), n = all.length, T = all.map(l => straight(l.text)), entries = [], notes = new Set(), sizes = new Map();
    for (const l of all) if (l.size) sizes.set(l.size, (sizes.get(l.size) || 0) + l.text.length);
    const body = sizes.size ? [...sizes].sort((a, b) => b[1] - a[1])[0][0] : 0, sized = sizes.size > 1, words = new Set(); for (const t of T) for (const w of t.toLowerCase().match(/[\p{L}]+(?:-\p{L}+)*/gu) || []) words.add(w);
    // how much of a heading a line is: 0 for running text
    const rank = i => { const l = all[i]; if (!l || !l.text || l.text.length > 90) return 0; if (!sized) return l.bold ? 1 : 0; if (l.cells && l.cells.length > 2) return 0; return l.size > body + 0.9 ? l.size : l.bold && l.size >= body - 0.1 && !/[.:,;]$/.test(l.text) && !/^(?:casting time|components|str\b)/i.test(l.text) ? body + 0.1 : 0; };
    // the name above line i, with its own first line when it takes two
    function named(i) { let k = i - 1; while (k >= 0 && !T[k]) k--; if (k < 0) return null; let from = k; const r = rank(k); if (r) while (from > 0 && k - from < 2 && rank(from - 1) === r && all[from - 1].page === all[k].page && (/\b(and|of|the|or|to|for|with)$|[,-]$/i.test(T[from - 1]) || /^(and|of|the|or|with)\b/i.test(T[from])) && T[from - 1].length + T[k].length < 80) from--; return { from, name: title(all.slice(from, k + 1).map(l => l.text).join(" ")), rank: r }; }
    const headingAbove = (i, least) => { for (let k = i - 1; k >= 0 && i - k < 400; k--) if (rank(k) > least) return k; return -1; };

    const starts = []; // { at: line of the name, from: first line after the name, kind, name, rank, line }
    const add = (kind, i, line, own) => { const h = own || named(i); if (!h || !h.name || h.name.length > 80 || starts.some(s => s.at === h.from)) return; starts.push({ at: h.from, from: i, kind, name: h.name, rank: h.rank, line }); };
    const classes = new Set(), features = [], rows = [];
    for (let i = 0; i < n; i++) {
      const t = T[i]; if (!t) continue; const next = T.slice(i + 1, i + 5); let hit;
      if (MONSTER.test(t) && next.slice(0, 3).some(x => AC.test(x))) { add("monster", i); continue; }
      if ((hit = spellLine(t, next)) && !/ spells?\b/i.test(hit.rest)) { add("spell", i, { ...hit, rest: /\([^)]*$/.test(hit.rest) ? hit.rest + " " + next[0] : hit.rest }); continue; }
      if ((hit = itemLine(t, next[0]))) { add("magic-item", i, hit); continue; }
      if (/^prerequisites?\s*:/i.test(t) || /^(general|origin|epic boon) feat\b/i.test(t)) { const up = headingAbove(i, rank(i - 1)); add(up >= 0 && /invocation|infusion|metamagic|maneuver/i.test(T[up]) ? "ability" : "feat", i); continue; }
      if (/^skill proficienc(y|ies)\s*:/i.test(t) || /^skill proficiencies$/i.test(t)) { const up = headingAbove(i, body + 0.5), k = up >= 0 ? up : sized ? -1 : Math.max(0, (() => { let k = i; while (k > 0 && !all[k - 1].blank && !starts.some(s => s.from === k)) k--; return k; })()); if (k >= 0 && k < i) add("background", k + 1, null, { from: k, name: title(all[k].text), rank: rank(k) }); continue; }
      if (/^ability score increases?\s*[.:]\s*\S/i.test(t)) { let k = i - 1; while (k >= 0 && i - k < 60 && !rank(k)) k--; if (k < 0 || i - k >= 60) k = sized ? -1 : 0; if (k >= 0 && k < i) add("race", k + 1, null, { from: k, name: title(all[k].text).replace(/ (racial )?traits$/i, ""), rank: rank(k) }); continue; }
      if (/^hit dice\s*:/i.test(t)) { const up = headingAbove(i, rank(i - 1) || body + 1); let k = up; while (k >= 0 && /class features|hit points/i.test(T[k])) k = headingAbove(k, rank(k)); classes.add(k >= 0 ? k : up); continue; }
      const early = !featureLevel(t) && sized && rank(i - 1) && !rank(i) ? EARLY.exec(t + " " + next[0]) : null;
      const level = featureLevel(t) || (early && Number(early[1])) || (/^level (\d{1,2}): \S/i.test(t) && rank(i) ? -Number(/\d+/.exec(t)[0]) : 0);
      if (level) { features.push({ i, level: Math.abs(level), head: level < 0 ? i : i - 1 }); continue; }
      if (all[i].cells && all[i].cells.length > 1 && /\d ?[csegp]p\b/i.test(t)) rows.push(i);
    }
    // the paths of a class: features with levels under one heading that is no class of its own
    const paths = new Map(), classNames = [...classes].filter(k => k >= 0).map(k => T[k].toLowerCase());
    for (const f of features) {
      if (sized && !rank(f.head)) continue; const up = sized ? headingAbove(f.head, rank(f.head)) : 0; if (up < 0 || classes.has(up) || /class features/i.test(T[up]) || CLASSES.includes(T[up].toLowerCase()) || classNames.includes(T[up].toLowerCase())) continue;
      if (starts.some(s => s.at === up) || (!sized && as !== "subclass")) continue; paths.set(up, [...(paths.get(up) || []), f]);
    }
    for (const [up, list] of paths) if (new Set(list.map(f => f.level)).size > 1 || as === "subclass") add("subclass", up + 1, list, { from: up, name: title(all[up].text), rank: rank(up) });
    const newClasses = []; // the classes the game does not have; the paths inside them are theirs
    for (const k of [...classes].sort((a, b) => a - b)) if (k >= 0 && !paths.has(k)) {
      const name = title(all[k].text); if (CLASSES.includes(name.toLowerCase())) { notes.add(`The game has the ${name} already, so only its paths are taken.`); continue; }
      let end = k + 1; while (end < n && (rank(end) || 0) < (rank(k) || 1)) end++; if (!sized) end = n; newClasses.push({ k, end, name });
    }
    // a feat that needs nothing: a heading, and then what one gains by it
    if (as !== "feat") for (let i = 0; i < n - 3; i++) if (rank(i) && !starts.some(s => s.at === i) && /you gain the following benefits?[:.]/i.test(T.slice(i + 1, i + 7).join(" ").split(/(?=\bprerequisite)/i)[0]) && !rank(i + 1)) { const up = headingAbove(i, rank(i)); if (up >= 0 && /^feats?\b/i.test(T[up])) add("feat", i + 1, null, { from: i, name: title(all[i].text), rank: rank(i) }); }

    if (as && as !== "table" && !starts.some(s => s.kind === as)) { // one thing, whatever it looks like: its name is the first line
      const k = T.findIndex(Boolean); if (k >= 0 && as !== "class") { starts.length = 0; const line = as === "spell" ? T.slice(k + 1, k + 4).map((t, j) => spellLine(t, T.slice(k + j + 2, k + j + 6))).find(Boolean) || { rest: "" } : as === "magic-item" ? { type: "", used: 1, bare: true } : as === "class" ? null : as === "subclass" ? features : null; starts.push({ at: k, from: k + 1, kind: as, name: title(all[k].text).slice(0, 80), rank: 0, line }); }
    }
    for (const c of newClasses) starts.push({ at: c.k, from: c.k + 1, kind: "class", name: c.name, rank: rank(c.k), end: c.end });
    starts.sort((a, b) => a.at - b.at || (a.kind === "class" ? -1 : 1));
    const taken = new Uint8Array(n), lairs = [];
    starts.forEach((s, j) => {
      if (entries.length >= LIMITS.entries) { notes.add(`Only the first ${LIMITS.entries} things are taken. Choose fewer pages for the rest.`); return; }
      // it goes on to the next thing, or to a heading as large as its own name
      if (s.kind === "class") {
        const own = starts.filter(x => x.kind === "subclass" && x.at > s.at && x.at < s.end).map((x, i, l) => { const end = l[i + 1] ? l[i + 1].at : s.end; x.inside = true; return { from: x.at, end, name: x.name, data: pathData(x, all.slice(x.from, end), { T, all, words, classNames }) }; });
        for (let k = s.at; k < s.end; k++) taken[k] = 1; entries.push({ kind: "class", name: s.name.slice(0, 80), page: all[s.at].page, source: all.slice(s.at, s.end).map(l => l.text).join("\n").slice(0, 60000), data: classData(s.at, s.end, { all, T, rank, words, paths: own }) }); return;
      }
      if (s.inside) return;
      const inside = s.kind === "subclass" ? x => x.rank >= s.rank : () => true, after = starts.slice(j + 1).find(inside); let end = after ? after.at : n;
      const plainEnd = s.rank > body + 0.5; for (let k = s.from + (s.line && s.line.used ? s.line.used - 1 : 0); k < end; k++) { const r = rank(k); if (s.kind === "monster" && /^(bonus actions|legendary actions|reactions|actions|traits)$/i.test(T[k]) || s.kind === "background" && r <= s.rank + 0.2 && /^(feature|suggested characteristics|personality|specialty)\b/i.test(T[k])) continue; if (["spell", "magic-item"].includes(s.kind) && after && after.kind === s.kind && k !== after.at && r && Math.abs(r - s.rank) < 0.3 && after.at - k < 60) continue; if (r && (plainEnd ? r >= s.rank - 0.2 : r > body + 0.9 && !/^(bonus |legendary |re)?actions$|^traits$/i.test(T[k]))) { if (k > s.from) { end = k; break; } } }
      if (!sized) for (let k = s.from + 2; k < end; k++) if (/^(#{1,3} )/.test(all[k].text)) { end = k; break; }
      const lines = all.slice(s.from + (["spell"].includes(s.kind) && s.line.school ? 1 : ["magic-item"].includes(s.kind) && !s.line.bare ? 1 : 0), end); for (let k = s.at; k < end; k++) taken[k] = 1;
      const source = all.slice(s.at, end).map(l => l.text).join("\n").trim().slice(0, 60000), base = { kind: s.kind, name: s.name.slice(0, 80), page: all[s.at].page, source };
      if (s.kind === "monster") {
        const old = olderBlock(all.slice(s.from, end)), read = Statblock.readText(s.name + "\n" + old.text).monsters[0]; if (!read) return;
        if (old.notes.length) lairs.push(s.name);
        const { name, ...data } = read; entries.push({ ...base, data }); return;
      }
      if (s.kind === "subclass") { entries.push({ ...base, data: pathData(s, lines, { T, all, words, end, classNames }) }); return; }
      const data = s.line && s.line.bare ? { text: whole(prose(lines, words)) } : READERS[s.kind](lines, { line: s.line, words }); entries.push({ ...base, data });
    });
    if (lairs.length) notes.add(`Lairs and what goes on around them are not taken, a monster here has no place for them: ${lairs.slice(0, 8).join(", ")}${lairs.length > 8 ? " and " + (lairs.length - 8) + " more" : ""}.`);
    tables(entries, all, T, rows, taken, notes);
    under(entries); spellLists(entries, all, T, rank);
    const ids = new Set(); for (const e of entries) { const base = (slug(e.name) || "entry").slice(0, 56).replace(/-+$/, ""); let id = base; for (let k = 2; ids.has((e.kind === "subclass" ? "class" : e.kind) + ":" + id); k++) id = base + "-" + k; ids.add((e.kind === "subclass" ? "class" : e.kind) + ":" + id); e.id = id; }
    return { entries: entries.sort((a, b) => a.page - b.page), notes: [...notes] };
  }

  const PATHS = [[/^path of|primal path/i, "barbarian"], [/^college of|bard college/i, "bard"], [/domain$|^domain of|divine domain/i, "cleric"], [/^circle of|druid circle/i, "druid"], [/martial archetype/i, "fighter"], [/^way of|monastic tradition|^warrior of/i, "monk"], [/^oath of|sacred oath/i, "paladin"], [/ranger archetype|ranger conclave|conclave$/i, "ranger"], [/roguish archetype/i, "rogue"], [/sorcerous origin|(bloodline|sorcery)$/i, "sorcerer"], [/otherworldly patron|patron$/i, "warlock"], [/^school of|arcane tradition/i, "wizard"]];
  function pathData(s, lines, { T, all, words, classNames }) {
    const list = Array.isArray(s.line) ? s.line : [], text = whole(prose(lines, words)), about = straight(s.name + "\n" + T.slice(Math.max(0, s.at - 3), s.at).join("\n") + "\n" + text.slice(0, 1500)), d = {};
    const sure = PATHS.find(([r]) => r.test(s.name)) || PATHS.find(([r]) => r.test(T.slice(Math.max(0, s.at - 60), s.at + 1).join("\n"))), said = CLASSES.map(c => [c, (text.match(rx("\\b" + c + "s?\\b", "gi")) || []).length]).sort((a, b) => b[1] - a[1])[0];
    const of = sure ? sure[1] : said[1] > 0 && !classNames.includes(said[0]) || rx("\\b" + said[0] + " (?:level|subclass|archetype)", "i").test(about) ? said[0] : ""; if (of) d.subclassOf = of;
    const seen = new Set(); d.featuresByLevel = [];
    list.forEach((f, i) => { const own = /^level \d+: (.+)$/i.exec(T[f.head]), name = title(own ? own[1] : all[f.head].text).slice(0, 120), end = i + 1 < list.length ? list[i + 1].head : s.from + lines.length, key = f.level + name.toLowerCase(); if (!name || seen.has(key) || f.head < s.at) return; seen.add(key); const words_ = whole(prose(all.slice(f.head + 1, end), words)).slice(0, 4000); d.featuresByLevel.push({ level: f.level, name, ...(words_ ? { text: words_ } : {}) }); });
    if (!d.featuresByLevel.length) delete d.featuresByLevel; d.text = d.featuresByLevel ? whole(prose(all.slice(s.from, Math.max(s.from, list[0].head)), words)) : text; if (!d.text) delete d.text; return d;
  }
  // "Hill Dwarf" has little of its own: the rest is what the text said of dwarves just before.
  function under(entries) {
    entries.forEach((e, i) => {
      if (e.kind !== "race" || e.data.speed || e.data.size) return; const parent = entries.slice(0, i).reverse().find(x => x.kind === "race" && x.data.speed && !x.of); if (!parent || e.page - parent.page > 3) return;
      const a = parent.data, b = e.data, sum = { ...(a.abilityBonus || {}) }; for (const [k, v] of Object.entries(b.abilityBonus || {})) sum[k] = (sum[k] || 0) + v; const joined = k => [...new Set([...(a[k] || []), ...(b[k] || [])])];
      e.data = { ...a, ...b, ...(Object.keys(sum).length ? { abilityBonus: sum } : {}), ...Object.fromEntries(["languages", "skills", "resistances", "traits"].filter(k => joined(k).length).map(k => [k, joined(k).slice(0, 12)])), text: [b.text, a.text].filter(Boolean).join("\n\n").slice(0, LIMITS.text) }; e.of = parent.name;
    });
    for (const e of entries) delete e.of;
  }
  // "Wizard Spells", and under it the names: that says which classes a spell is for.
  function spellLists(entries, all, T, rank) {
    const own = entries.filter(e => e.kind === "class").map(e => straight(e.name).toLowerCase()).filter(x => /^[a-z ]+$/.test(x)), spells = new Map(entries.filter(e => e.kind === "spell").map(e => [straight(e.name).toLowerCase(), e])), found = new Map(); if (!spells.size) return; let now = null;
    all.forEach((l, i) => { const m = rx(`^(${any([...CLASSES, ...own])}) spells?(?: list)?$`).exec(T[i]); if (m) { now = slug(m[1]); return; } if (!now) return; const e = spells.get(T[i].toLowerCase().replace(/\s*\((?:ritual|[a-z ,]+)\)$/, "")); if (e && !(spellLine(T[i + 1] || "", []))) found.set(e, [...(found.get(e) || []), now]); else if (rank(i) && !/cantrip|level/i.test(T[i])) now = null; });
    for (const [e, list] of found) if (!e.data.classes) e.data.classes = [...new Set(list)];
  }

  // "1 sp 1d4 bludgeoning" may stand so close that it looks like one cell: a price, damage and a weight are cells of their own.
  const PART = rx(`(^| )([\\d,]+(?:\\.\\d+)? ?[csegp]p|\\d{1,2}d\\d{1,3} ${any(DAMAGE)}|(?:\\d+ ?)?(?:\\d/\\d )?lbs?\\.?|\\d+(?:[ -]?\\d/\\d)? lbs?\\.?|disadvantage|str \\d+)(?= |$)`, "gi");
  const cellsOf = cells => cells.flatMap(c => straight(c).replace(/\u2044/g, "/").replace(/ [\u2014\u2013-]$/, "").replace(PART, "$1\t$2\t").split("\t").map(x => x.trim()).filter(Boolean));

  // Rows of an equipment table: a weapon has its damage, armor its armor class; the rest is gear when its table names a price.
  function tables(entries, all, T, rows, taken, notes) {
    const have = new Set(), above = (i, r, most) => { for (let k = i - 1; k >= 0 && i - k < most; k--) { const m = r.exec(T[k]); if (m) return m; if (T[k].length > 40 && (all[k].cells || []).length < 2) return null; } return null; };
    for (const i of rows) {
      if (taken[i] && (all[i].cells.length < 3)) continue; const cells = cellsOf(all[i].cells), name = title(cells[0].replace(/^[\u2022*-]\s*/, "")), cost = cells.map(costOf).find(Boolean), weight = cells.map(poundsOf).find(x => x !== undefined), hit = cells.map(c => HIT.exec(c)).find(Boolean), rest = cells.slice(1).filter(c => !COST.test(c) && poundsOf(c) === undefined && !HIT.test(c));
      if (!name || !/^\p{L}/u.test(name) || name.length > 60 || COST.test(name) || entries.length >= LIMITS.entries) continue;
      const base = { name, page: all[i].page, source: cells.join("   ") }, common = { ...(cost ? { cost } : {}), ...(weight !== undefined ? { weight } : {}) }; let e = null;
      if (hit) {
        const group = above(i, /\b(simple|martial)\b[^.]*\b(melee|ranged)\b/i, 60), side = k => all[k] && all[k].cells && all[k].cells.length === 1 && all[k].x > all[i].x + 100 && /ammunition|finesse|heavy|light|loading|reach|special|thrown|handed|versatile|range/i.test(T[k]) ? T[k] : "", props = rest.filter(c => /\p{L}/u.test(c)).join(", ") || [side(i - 1), side(i + 1)].join(" "), flat = props.replace(/\([^)]*\)/g, ""), range = /range (\d+)\/(\d+)/i.exec(props), two = /versatile \(([^)]+)\)/i.exec(props), properties = flat.split(",").map(x => x.trim().toLowerCase()).filter(x => /^[a-z][a-z -]+$/.test(x));
        e = { kind: "weapon", data: { ...(group ? { category: group[1].toLowerCase(), weaponKind: group[2].toLowerCase() } : {}), damage: hit[1].replace(/ /g, ""), damageType: hit[0].slice(hit[1].length + 1).toLowerCase(), ...(properties.length ? { properties } : {}), ...(range ? { range: [Number(range[1]), Number(range[2])] } : {}), ...(two ? { versatile: two[1].replace(/ /g, "") } : {}), ...common } };
        if (!group && range && properties.includes("ammunition")) e.data.weaponKind = "ranged";
      } else {
        const ac = rest.map(c => WEARS.exec(c)).find(Boolean), group = above(i, /^(light|medium|heavy) armor\b|^shields?$/i, 90), columns = above(i, /armor class|\bAC\b/, 40);
        if (ac && (group || columns || ac[2])) {
          const shield = /shield/i.test(name) || /^\+/.test(ac[0]), category = shield ? "shield" : group && group[1] ? group[1].toLowerCase() : ac[2] ? (/max/i.test(ac[2]) ? "medium" : "light") : undefined, need = rest.map(c => /^str(?:ength)? (\d+)$/i.exec(c)).find(Boolean);
          e = { kind: "armor", data: { ...(category ? { category } : {}), baseAc: Number(ac[1]), ...(shield ? {} : { dex: !ac[2] ? "none" : /max/i.test(ac[2]) ? "max2" : "full" }), ...(need ? { strength: Number(need[1]) } : {}), ...(rest.some(c => /^disadvantage$/i.test(c)) ? { stealthDisadvantage: true } : {}), ...common } };
        } else if (cost && cells.length <= 5 && above(i, /^(item|name|gear|tool|armor|weapon|goods?|equipment|object)\b.*\b(cost|price|value)\b/i, 150)) e = { kind: "item", data: { ...common } };
      }
      if (!e || have.has(name.toLowerCase())) continue; have.add(name.toLowerCase()); const none = cells.some(c => /^[\u2014\u2013-]$/.test(c)) ? ["cost", "weight", "properties"].filter(k => e.data[k] === undefined).map(k => "/data/" + k) : []; // (a dash in a table: it has none)
      entries.push({ ...e, ...base, ...(none.length ? { left: none } : {}) });
    }
  }
  return { find, linesOf, LIMITS };
});
