"use strict";
// Diabolic VTT - the character sheet, drawn in the standard sheet layout: three pages with every box in its usual place.
//   Sheet   the header band; ability scores with saving throws and skills beside them; Armor Class, initiative, speed, hit
//           points, hit dice and death saves; attacks; equipment and coins; personality, and features and traits
//   Story   age, height and the rest; the hero's picture; backstory, allies, more features and treasure
//   Spells  spellcasting class, ability, save DC and attack bonus; cantrips; each spell level with its slots and its spells
// One drawing for every place a sheet is shown: the open sheet in a game (sheet.js) and the last step of the guided builder
// (builder.js). This file only writes the page: it returns text and knows nothing of the game. Everything written goes
// through the caller's esc. A sheet that lacks a box (an older save) gets an empty one.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.StandardSheet = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const ABILS = [["str", "Strength"], ["dex", "Dexterity"], ["con", "Constitution"], ["int", "Intelligence"], ["wis", "Wisdom"], ["cha", "Charisma"]];
  const SKILLS = [["Acrobatics", "dex"], ["Animal Handling", "wis"], ["Arcana", "int"], ["Athletics", "str"], ["Deception", "cha"],
    ["History", "int"], ["Insight", "wis"], ["Intimidation", "cha"], ["Investigation", "int"], ["Medicine", "wis"], ["Nature", "int"],
    ["Perception", "wis"], ["Performance", "cha"], ["Persuasion", "cha"], ["Religion", "int"], ["Sleight of Hand", "dex"],
    ["Stealth", "dex"], ["Survival", "wis"]];
  const COINS = [["cp", "CP"], ["sp", "SP"], ["ep", "EP"], ["gp", "GP"], ["pp", "PP"]];
  const PAGES = [["sheet", "Sheet"], ["story", "Story"], ["spells", "Spells"]];
  const DOTS = ["○", "●", "◆"]; // not trained, trained, doubled
  const sg = n => (n >= 0 ? "+" : "") + n;
  const obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

  // Does this hero cast spells? Only then is there a Spells page.
  function casts(s) { return !!(s && (s.spellAbil || s.casting || String(s.spells || "").trim())); }
  // The pages a sheet has, in order: [[id, label]].
  function pages(s, extra) { return PAGES.filter(p => p[0] !== "spells" || casts(s) || !!extra); }

  // The whole sheet. s: the sheet. o:
  //   esc        the caller's escape for text written into the page (required)
  //   bonus      key -> number, the bonus of a roll button ("abil:str", "save:dex", "skill:Stealth", "init", "spell")
  //   prof       the proficiency bonus
  //   preview    true in the guided builder: nothing rolls and only the story boxes can be typed in
  //   page       the page to show first; pageList: the pages (pages(s) when left out)
  //   slots      ready-made pieces of the caller's own: tools, assign, links, items, picture, attack(a, i, f), spellBook, player
  // "heal": a row that gives hit points back; "extra": a feature's dice added to a hit (Sneak Attack); "": an attack
  function rowKind(a) {
    const name = String((a && a.name) == null ? "" : a.name);
    if (/\(heals?\b[^)]*\)/i.test(name) || /^\s*(?:mass )?(?:cure wounds|healing word)\b|^\s*prayer of healing\b/i.test(name)) return "heal";
    return /^\s*(sneak attack|divine smite|improved divine smite|rage damage|colossus slayer)\b/i.test(name) ? "extra" : "";
  }
  function html(s, o) {
    const esc = o.esc, slot = obj(o.slots), preview = !!o.preview, abil = obj(s.abil), saves = obj(s.saves), skills = obj(s.skills), death = obj(s.death);
    const text = v => esc(v == null ? "" : v);
    const bonus = k => { const n = o.bonus ? o.bonus(k) : null; return Number.isFinite(n) ? sg(n) : ""; };
    const off = k => (preview && !(o.storyKeys || []).includes(k) ? " disabled" : "");
    const f = (k, v, type = "text", attrs = "") => `<input data-k="${k}" type="${type}" value="${text(v)}" ${attrs}${off(k)}>`;
    const area = (k, ph = "", cls = "") => `<textarea data-k="${k}" placeholder="${text(ph)}"${cls ? ` class="${cls}"` : ""}${off(k)}>${text(s[k])}</textarea>`;
    // what the sheet's own words give advantage on (an item, a trait): a switch beside the skill, pressed when it applies
    const edges = typeof HeroCues !== "undefined" && HeroCues.skillEdges ? HeroCues.skillEdges(s) : [];
    const edge = n => { const e = edges.find(x => x.skill === n); return e ? `<button type="button" class="mini ss-edge" data-roll="skill:${n}" data-edge="adv"${preview ? " disabled" : ""} title="${text(e.from)}: advantage on ${n}. Press this when it applies; the game does not decide.">Two dice: ${text(e.from)}</button>` : ""; };
    const roll = (key, label = "", cls = "r") => `<button type="button" class="${cls}" data-roll="${text(key)}"${preview ? " disabled" : ""}>${label || bonus(key)}</button>`;
    const box = (name, title, inner, more = "") => `<section class="ss-box ss-${name}" data-box="${name}"><h4>${title}${more}</h4>${inner}</section>`;
    const cell = (label, inner, cls = "") => `<label class="ss-f${cls ? " " + cls : ""}">${inner}<small>${label}</small></label>`;
    const list = o.pageList || pages(s), page = list.some(p => p[0] === o.page) ? o.page : list[0][0];
    const hidden = id => (id === page ? "" : " hidden");

    // ----- the header band -----
    const classLevel = s.classes
      ? `<div class="ss-f ss-class"><span class="ss-v">${text(s.cls)}</span>${preview ? "" : `<button type="button" id="editClasses" class="mini edit">Edit classes</button>`}<small>Class &amp; Level${s.level ? " (level " + text(s.level) + ")" : ""}</small></div>`
      : `<div class="ss-f ss-class"><span class="ss-pair">${f("cls", s.cls || "", "text", 'placeholder="Fighter" aria-label="Class"')}${f("level", s.level, "number", 'min="1" max="20" aria-label="Level"')}</span>${preview ? "" : `<button type="button" id="editClasses" class="mini edit">Add classes</button>`}<small>Class &amp; Level</small></div>`;
    const head = `<header class="sh-head ss-head">
      <label class="ss-f ss-name">${f("name", s.name, "text", 'class="big" maxlength="40" placeholder="Character name"')}<small>Character Name</small></label>
      <div class="ss-id">${classLevel}
        ${cell("Background", f("background", s.background || "", "text", 'maxlength="40"'))}
        <div class="ss-f"><span class="ss-v">${text(slot.player || "")}</span><small>Player Name</small></div>
        ${cell("Race", f("race", s.race || "", "text", 'placeholder="Human"'))}
        ${cell("Alignment", f("alignment", s.alignment || "", "text", 'maxlength="40"'))}
        <div class="ss-f"><span class="ss-v" data-c="xp">${text(Number.isFinite(s.xp) ? s.xp : "")}</span><small>Experience Points</small></div>
      </div>
      ${slot.assign || ""}${slot.links || ""}${slot.tools || ""}
    </header>`;
    const tabs = `<nav class="sh-secs ss-tabs" role="group" aria-label="Sheet pages">${list.map(([id, label]) => `<button type="button" class="${id === page ? "on" : ""}" data-sec-pick="${id}" aria-pressed="${id === page}">${label}</button>`).join("")}</nav>`;

    // ----- page 1, left: ability scores, with inspiration, proficiency, saving throws and skills beside them -----
    const abilities = `<div class="ss-abils">${ABILS.map(([k, n]) => `<div class="ss-abil"><small>${n}</small>${roll("abil:" + k, "", "r big")}${f("abil." + k, abil[k] ?? 10, "number", `min="1" max="30" aria-label="${n} score"`)}</div>`).join("")}</div>`;
    const beside = `<div class="ss-beside">
      <label class="ss-line ss-insp"><input type="checkbox" data-k="insp" ${s.insp ? "checked" : ""}${off("insp")}> Inspiration</label>
      <div class="ss-line ss-prof"><b data-c="prof">${Number.isFinite(o.prof) ? sg(o.prof) : ""}</b> Proficiency Bonus</div>
      <div class="ss-list ss-saves"><h5>Saving Throws</h5>${ABILS.map(([k, n]) => `<div class="ss-line"><input type="checkbox" class="ss-dot" data-k="saves.${k}" aria-label="Trained in ${n} saving throws" ${saves[k] ? "checked" : ""}${off("saves." + k)}>${roll("save:" + k)}<span>${n}</span></div>`).join("")}</div>
      <div class="ss-list ss-skills"><h5>Skills <small>(tap a dot: trained, doubled)</small></h5>${SKILLS.map(([n, a]) => `<div class="ss-line"><span class="dot edit" data-skill="${n}" role="button" aria-label="Training in ${n}">${DOTS[skills[n] || 0]}</span>${roll("skill:" + n)}<span>${n} <small>(${a[0].toUpperCase() + a.slice(1)})</small></span>${edge(n)}</div>`).join("")}</div>
    </div>`;
    const left = `<div class="ss-area ss-a-abil"><div class="ss-box ss-scores" data-box="abilities">${abilities}${beside}</div>
      <div class="ss-box ss-passive"><b data-c="pp">${o.bonus && Number.isFinite(o.bonus("skill:Perception")) ? 10 + o.bonus("skill:Perception") : ""}</b> Passive Wisdom (Perception)</div>
      ${box("profs", "Other Proficiencies &amp; Languages", area("profs", "Languages, armor, weapons, tools..."))}</div>`;

    // ----- page 1, middle: the combat row, hit points, hit dice and death saves; then attacks; then equipment -----
    const bubbles = (kind, n, label) => `<span class="ss-bubbles" role="group" aria-label="${label}">${label} ${[1, 2, 3].map(i => `<button type="button" class="ss-bubble${i <= n ? " on" : ""}" data-death-set="${kind}:${i}" aria-pressed="${i <= n}" aria-label="${label} ${i}"${preview ? " disabled" : ""}></button>`).join("")}</span>`;
    const combat = `<div class="ss-area ss-a-combat">
      <div class="ss-row3">${cell("Armor Class", f("ac", s.ac, "number"), "ss-stat")}<div class="ss-f ss-stat">${roll("init", "", "r big")}<small>Initiative</small></div>${cell("Speed", f("speed", s.speed, "number"), "ss-stat")}</div>
      <div class="ss-box ss-hp" data-box="hp">
        <div class="ss-hprow">${cell("Current Hit Points", f("hp", s.hp, "number"), "ss-hpnow")}${cell("Hit Point Maximum", f("hpMax", s.hpMax, "number"))}${cell("Temporary Hit Points", f("temp", s.temp || 0, "number"))}</div>
        <div class="bar big"><i data-c="hpbar"></i></div>
        ${preview ? "" : `<div class="dmg edit-row"><input id="hpAmt" type="number" min="0" placeholder="amount" aria-label="How many hit points"><button type="button" id="hurt" class="danger">Damage</button><button type="button" id="heal">Heal</button></div>`}
        <label class="ss-cond">Conditions ${f("conditions", s.conditions || "", "text", 'placeholder="poisoned, frightened..."')}</label>
      </div>
      <div class="ss-row2">
        <div class="ss-box ss-hd">${s.classes ? `<b class="ss-v">${text(s.hitDice)}</b>` : f("hitDice", s.hitDice || "", "text", 'placeholder="1d10" aria-label="Hit dice"')}<small>Hit Dice (total)</small></div>
        <div class="ss-box ss-death">${bubbles("s", Number(death.s) || 0, "Successes")}${bubbles("f", Number(death.f) || 0, "Failures")}${roll("death", "Roll")}<small>Death Saves</small></div>
      </div></div>`;
    // a row that heals, or that is a feature's extra dice, has no attack roll: no Hit button, and a healing row's dice say Heal
    const noHit = (a, what) => `<button type="button" class="r" disabled title="No attack roll: ${what}.">–</button>`;
    // a damage cantrip of a hand-filled hero rolls the dice of the hero's level: the button says them when the row holds others
    const leveled = a => { const info = !s.build && typeof HeroCues !== "undefined" ? HeroCues.attackInfo(a, s.level) : null; return info && info.leveled ? " " + text(info.expr) : ""; };
    const attackRow = (a, i) => (slot.attack ? slot.attack(a, i, f) : null) || `<div class="atk">
      ${f(`attacks.${i}.name`, a.name, "text", 'placeholder="Longsword" aria-label="Attack name"')}
      ${f(`attacks.${i}.hit`, a.hit, "number", 'title="to-hit bonus" aria-label="Attack bonus"')}
      ${f(`attacks.${i}.dmg`, a.dmg, "text", 'placeholder="1d8+3 slashing" aria-label="Damage and type"')}
      ${rowKind(a) === "heal" ? noHit(a, "it heals") : rowKind(a) === "extra" ? noHit(a, "it is added to a hit") : roll("atk:" + i, "Hit")}${roll("dmg:" + i, rowKind(a) === "heal" ? "Heal" : "Dmg" + leveled(a))}
      ${preview ? "" : `<button type="button" class="mini edit" data-del="${i}" aria-label="Remove this attack">✕</button>`}</div>`;
    const spellLink = list.some(p => p[0] === "spells") ? `<button type="button" class="mini" data-sec-pick="spells">Open the Spells page</button>` : preview ? "" : `<button type="button" class="mini edit" id="addCasting" title="For a hero that casts spells: adds the Spells page">This hero casts spells</button>`;
    const attacks = box("attacks", "Attacks &amp; Spellcasting", `<div class="ss-atkhead" aria-hidden="true"><span>Name</span><span>Atk Bonus</span><span>Damage/Type</span></div>
      <div class="atks">${(Array.isArray(s.attacks) ? s.attacks : []).map(attackRow).join("")}</div><div class="ss-under">${spellLink}</div>`,
      preview ? "" : ` <button type="button" id="addAtk" class="mini edit">+ add</button>`);
    const coins = obj(s.coins);
    const equipment = box("equipment", "Equipment", `<div class="ss-equip"><div class="ss-coins" aria-label="Coins">${COINS.map(([k, n]) => `<div class="ss-coin"><b>${n}</b><span>${text(Number(coins[k]) || 0)}</span></div>`).join("")}</div>
      ${area("inventory", "Gear, gold, candy, bottled Essences...")}</div>${slot.items || ""}`);
    const middle = `<div class="ss-area ss-a-attacks">${attacks}${equipment}</div>`;

    // ----- page 1, right: who the hero is, then features and traits -----
    const traits = `<div class="ss-area ss-a-traits">${box("traits", "Personality Traits", area("traits"))}${box("ideals", "Ideals", area("ideals"))}${box("bonds", "Bonds", area("bonds"))}${box("flaws", "Flaws", area("flaws"))}</div>`;
    const features = `<div class="ss-area ss-a-features">${box("features", "Features &amp; Traits", `<div id="shTrack">${slot.counters || ""}</div>${area("features", "Class features, racial traits, feats...", "tall")}`)}</div>`;

    // ----- page 2 -----
    const story = `<div class="ss-story">
      <div class="ss-id ss-looks"><div class="ss-f ss-name2"><span class="ss-v" data-c="name">${text(s.name)}</span><small>Character Name</small></div>
        ${[["age", "Age"], ["height", "Height"], ["weight", "Weight"], ["eyes", "Eyes"], ["skin", "Skin"], ["hair", "Hair"]].map(([k, n]) => cell(n, f(k, s[k] || "", "text", 'maxlength="20"'))).join("")}</div>
      <div class="ss-story-grid">
        ${box("appearance", "Character Appearance", `<div class="ss-portrait">${slot.picture || ""}</div>`)}
        ${box("allies", "Allies &amp; Organizations", area("allies"))}
        ${box("backstory", "Character Backstory", area("backstory", "", "tall"))}
        ${box("features2", "Additional Features &amp; Traits", area("features2", "", "tall"))}
        ${box("treasure", "Treasure", area("treasure"))}
        ${box("notes", "Notes", area("notes", "Clues, reminders, anything else..."))}
      </div></div>`;

    // ----- page 3 -----
    const spellPage = !list.some(p => p[0] === "spells") ? "" : `<div class="ss-page ss-spells" data-sec="spells"${hidden("spells")}>
      <div class="ss-id ss-cast">
        <div class="ss-f"><span class="ss-v" data-c="castClass">${text(slot.castClass || s.cls || "")}</span><small>Spellcasting Class</small></div>
        <label class="ss-f"><select data-k="spellAbil"${off("spellAbil")}>${["", "int", "wis", "cha"].map(k => `<option value="${k}" ${s.spellAbil === k ? "selected" : ""}>${k ? ABILS.find(a => a[0] === k)[1] : "none"}</option>`).join("")}</select><small>Spellcasting Ability</small></label>
        <div class="ss-f"><b class="ss-v" data-c="dc">${s.spellAbil && o.bonus && Number.isFinite(o.bonus("spell")) ? 8 + o.bonus("spell") : "—"}</b><small>Spell Save DC</small></div>
        <div class="ss-f">${s.spellAbil ? roll("spell", "", "r big") : `<button type="button" class="r big" data-roll="spell" disabled title="No spellcasting ability is chosen on this sheet.">—</button>`}<small>Spell Attack Bonus</small></div>
      </div>
      <div id="shSpellBook">${slot.spellBook || ""}</div>
      ${box("spellnotes", s.casting || s.build ? "Spell notes" : "Spells", area("spells", "Cantrips, prepared spells, slots...", "tall"))}</div>`;

    return `<div class="ss${preview ? " ss-preview" : ""}">${head}${slot.note || ""}${tabs}
      <div class="ss-page ss-cols" data-sec="sheet"${hidden("sheet")}>${combat}${left}${middle}${features}${traits}</div>
      <div class="ss-page" data-sec="story"${hidden("story")}>${story}</div>${spellPage}</div>`;
  }

  // The spells of the Spells page: cantrips, then each spell level with "Slots Total" and "Slots Expended" and its spells, each
  // with a dot that is filled when the spell is prepared. book: { levels: [{ level, total, used, key, pact, spells: [{ id, name,
  // prepared, always }] }] } (builder.js works it out). live: Use and Undo buttons for the slots.
  function spellBook(book, esc, live) {
    if (!book || !Array.isArray(book.levels) || !book.levels.length) return "";
    return book.levels.map(l => `<section class="ss-box ss-level"><h4>${l.level === 0 ? "Cantrips" : (l.pact ? "Pact magic, level " : "Level ") + esc(l.level)}${l.total ? ` <span class="ss-slots"><span>Slots Total <b>${esc(l.total)}</b></span><span>Slots Expended <b>${esc(l.used)}</b></span>${
      live ? `<button type="button" class="mini" data-trk-use="${esc(l.key)}"${l.used >= l.total ? " disabled" : ""}>Use</button><button type="button" class="mini" data-trk-back="${esc(l.key)}"${l.used <= 0 ? " disabled" : ""}>Undo</button>` : ""}</span>` : ""}</h4>
      ${l.spells.length ? `<ul class="ss-spell-list">${l.spells.map(x => `<li><span class="ss-prep${x.prepared || l.level === 0 ? " on" : ""}" title="${l.level === 0 ? "A cantrip is always ready" : x.always ? "Always prepared" : x.prepared ? "Prepared" : "Not prepared"}" aria-label="${x.prepared || l.level === 0 ? "prepared" : "not prepared"}"></span><span>${esc(x.name)}</span>${
        live && x.id ? `<button type="button" class="mini" data-lookup="${esc(x.id)}">What does it do?</button>` : ""}</li>`).join("")}</ul>` : `<p class="hint">No spells of this level yet.</p>`}</section>`).join("");
  }

  // A roll button whose words are its own and are never replaced by a bonus when the sheet's numbers are worked out again:
  // an attack's Hit and Dmg, the death save, the "Two dice" switch beside a skill, and a button that cannot be pressed.
  const ownLabel = b => /^(dmg|death|atk)/.test(String((b.dataset || {}).roll || "")) || !!(b.dataset || {}).edge || !!b.disabled;
  return Object.freeze({ ABILS, SKILLS, COINS, PAGES, DOTS, casts, pages, html, spellBook, rowKind, ownLabel });
});
