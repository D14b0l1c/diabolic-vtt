// Diabolic VTT - the player's "My hero" panel: pick a hero, then everything is one big, plainly worded button
// Class facts (hit die, saving throws, starting gear) are from the System Reference Document 5.1, CC BY 4.0: see LICENSE-SRD.md.
// Starting kit per class (2014 rules): the standard scores 15 14 13 12 10 8 placed for that class, its saving throws,
// armour, one or two ready attacks and a plain line on how it plays. A player can change any of it on the hero sheet.
// Everything a level 1 hero chooses is chosen too, so the hero is whole at once: a human (+1 to every score), the Acolyte
// background's two skills, the class's own skills (skills), and what the class asks at level 1 (growth, said in chose).
// ac: [base, the most Dexterity adds, shield, a second ability that counts]. engine/legacy-level.js keeps the same tables.
const KITS = {
  Barbarian: { die: 12, order: ["str", "con", "dex", "wis", "cha", "int"], saves: ["str", "con"], ac: [10, 9, 0, "con"], skills: ["Athletics", "Perception"], easy: true, about: "Tough and simple. Get angry (Rage) to hit harder and take less damage.",
    attacks: [["Greataxe", "str", "1d12", "slashing"]], gear: "Greataxe, two handaxes, explorer's pack. No armor: your toughness protects you." },
  Bard: { die: 8, order: ["cha", "dex", "con", "wis", "int", "str"], saves: ["dex", "cha"], ac: [11, 9, 0], skills: ["Perception", "Performance", "Persuasion"], cast: "cha", about: "A performer with magic. Helps friends, talks out of trouble, has a trick for everything.",
    attacks: [["Rapier", "dex", "1d8", "piercing"]], gear: "Rapier, leather armor, a musical instrument." },
  Cleric: { die: 8, order: ["wis", "con", "str", "cha", "dex", "int"], saves: ["wis", "cha"], ac: [14, 2, 2], skills: ["Medicine", "Persuasion"], growth: { subclasses: { cleric: "life" } }, chose: "Domain: Life Domain.", cast: "wis", about: "An armored healer. Keeps everyone alive and smites with holy magic.",
    attacks: [["Mace", "str", "1d6", "bludgeoning"]], gear: "Mace, scale mail, shield, holy symbol." },
  Druid: { die: 8, order: ["wis", "con", "dex", "int", "cha", "str"], saves: ["int", "wis"], ac: [11, 9, 2], skills: ["Nature", "Perception"], cast: "wis", about: "Nature magic, and later the power to turn into animals. More to keep track of.",
    attacks: [["Scimitar", "dex", "1d6", "slashing"]], gear: "Scimitar, leather armor, wooden shield, druidic focus." },
  Fighter: { die: 10, order: ["str", "con", "dex", "wis", "cha", "int"], saves: ["str", "con"], ac: [16, 0, 2], skills: ["Athletics", "Perception"], defense: 1, growth: { options: { fighter: { "fighting-style": ["defense"] } } }, chose: "Fighting style: Defense (+1 Armor Class, already counted).", easy: true, about: "The easiest hero to start with. Strong armor, a good weapon, and you just keep swinging.",
    attacks: [["Longsword", "str", "1d8", "slashing"]], gear: "Longsword, shield, chain mail. Second Wind: once per rest, heal 1d10 + your level." },
  Monk: { die: 8, order: ["dex", "wis", "con", "str", "cha", "int"], saves: ["str", "dex"], ac: [10, 9, 0, "wis"], skills: ["Acrobatics", "Stealth"], about: "A fast martial artist with no armor who makes lots of quick hits.",
    attacks: [["Unarmed strike", "dex", "1d4", "bludgeoning"], ["Shortsword", "dex", "1d6", "piercing"]], gear: "Shortsword. No armor: your speed protects you." },
  Paladin: { die: 10, order: ["str", "cha", "con", "wis", "dex", "int"], saves: ["wis", "cha"], ac: [16, 0, 2], skills: ["Athletics", "Persuasion"], cast: "cha", about: "A holy knight. Heavy armor, heals by touch, big hits against evil.",
    attacks: [["Longsword", "str", "1d8", "slashing"]], gear: "Longsword, shield, chain mail, holy symbol. Lay on Hands: heal 5 points per level each day." },
  Ranger: { die: 10, order: ["dex", "wis", "con", "str", "int", "cha"], saves: ["str", "dex"], ac: [14, 2, 0], skills: ["Perception", "Stealth", "Survival"], growth: { options: { ranger: { "favored-enemy": ["beasts"], "favored-terrain": ["forest"] } } }, chose: "Favored enemy: Beasts. Favored terrain: Forest.", cast: "wis", about: "A wilderness scout who is deadly with a bow and tracks anything.",
    attacks: [["Longbow", "dex", "1d8", "piercing"], ["Shortsword", "dex", "1d6", "piercing"]], gear: "Longbow and 20 arrows, two shortswords, scale mail." },
  Rogue: { die: 8, order: ["dex", "cha", "con", "int", "wis", "str"], saves: ["dex", "int"], ac: [11, 9, 0], skills: ["Stealth", "Perception", "Acrobatics", "Sleight of Hand"], expert: ["Stealth", "Perception"], growth: { options: { rogue: { expertise: ["Stealth", "Perception"] } } }, chose: "Expertise: Stealth and Perception (double proficiency, already counted).", easy: true, about: "Sneaky and clever. One big precise hit each turn, and great at skills.",
    attacks: [["Rapier", "dex", "1d8", "piercing"], ["Shortbow", "dex", "1d6", "piercing"]], gear: "Rapier, shortbow, leather armor, thieves' tools. Sneak Attack: +1d6 damage once a turn when a friend is next to your target." },
  Sorcerer: { die: 6, order: ["cha", "con", "dex", "wis", "int", "str"], saves: ["con", "cha"], ac: [13, 9, 0], hp: 1, skills: ["Arcana", "Persuasion"], growth: { subclasses: { sorcerer: "draconic-bloodline" }, options: { sorcerer: { "dragon-ancestor": ["red"] } } }, chose: "Origin: Draconic Bloodline, with a red dragon ancestor (1 more hit point a level and Armor Class 13 + Dexterity, already counted).", cast: "cha", about: "Born with magic. A few powerful spells, but easy to hurt.",
    attacks: [["Fire Bolt (spell)", "cast", "1d10", "fire"], ["Dagger", "dex", "1d4", "piercing"]], gear: "Two daggers, arcane focus." },
  Warlock: { die: 8, order: ["cha", "con", "dex", "wis", "int", "str"], saves: ["wis", "cha"], ac: [11, 9, 0], skills: ["Arcana", "Deception"], growth: { subclasses: { warlock: "fiend" } }, chose: "Patron: The Fiend.", cast: "cha", about: "Magic from a mysterious patron. A strong blast you can use every turn.",
    attacks: [["Eldritch Blast (spell)", "cast", "1d10", "force"], ["Dagger", "dex", "1d4", "piercing"]], gear: "Leather armor, two daggers, arcane focus." },
  Wizard: { die: 6, order: ["int", "con", "dex", "wis", "cha", "str"], saves: ["int", "wis"], ac: [10, 9, 0], skills: ["Arcana", "Investigation"], cast: "int", about: "A scholar of magic with the most spells to choose from, but very fragile.",
    attacks: [["Fire Bolt (spell)", "cast", "1d10", "fire"], ["Quarterstaff", "str", "1d6", "bludgeoning"]], gear: "Quarterstaff, spellbook, arcane focus." },
};
// a level 1 hero of that class with every number already worked out
function kitSheet(name, cls) {
  const k = KITS[cls], abil = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  if (!k) return { name, cls, level: 1, hp: 8, hpMax: 8, ac: 10, speed: 30, hitDice: "1d8", abil, saves: {}, skills: {}, attacks: [], death: { s: 0, f: 0 } };
  [15, 14, 13, 12, 10, 8].forEach((v, i) => { abil[k.order[i]] = v + 1; });
  const hp = k.die + mod(abil.con) + (k.hp || 0), saves = Object.fromEntries(k.saves.map(a => [a, true]));
  const attacks = k.attacks.map(([n, a, die, type]) => { const m = mod(abil[a === "cast" ? k.cast : a]); return { name: n, hit: 2 + m, dmg: a === "cast" ? `${die} ${type}` : `${die}${m ? sg(m) : ""} ${type}` }; });
  const ac = k.ac[0] + Math.min(k.ac[1], mod(abil.dex)) + k.ac[2] + (k.ac[3] ? mod(abil[k.ac[3]]) : 0) + (k.defense || 0);
  const skills = Object.fromEntries([...k.skills, "Insight", "Religion"].map(n => [n, (k.expert || []).includes(n) ? 2 : 1]));
  return { name, cls, race: "Human", level: 1, hp, hpMax: hp, ac, speed: 30, hitDice: "1d" + k.die, abil, saves, skills, attacks, death: { s: 0, f: 0 }, spellAbil: k.cast || "", growth: JSON.parse(JSON.stringify(k.growth || {})),
    features: `${cls}: ${k.about}\nHuman: +1 to every ability score (already counted).\nBackground: Acolyte.\n${k.chose ? k.chose + "\n" : ""}Skills: the filled dots on your sheet are picked for you. Tap a dot to change one.`, inventory: k.gear };
}
// A hero with more than one class starts with the first class's kit only. A later class adds no scores, saving throws,
// armour, hit points, weapons or gear. Its one contribution: when the first class's kit set no spellcasting ability, the
// first spellcasting class in the list supplies its spellcasting ability and its kit's spell attack lines, appended.
function addCasterKit(s, chosen) {
  if (s.spellAbil) return s;
  const c = chosen.find(x => KITS[x.name] && KITS[x.name].cast); if (!c) return s;
  const k = KITS[c.name], m = mod(s.abil[k.cast]);
  s.spellAbil = k.cast;
  s.attacks = [...(s.attacks || []), ...k.attacks.filter(a => a[1] === "cast").map(([n, , die, type]) => ({ name: n, hit: 2 + m, dmg: `${die} ${type}` }))];
  return s;
}
// The server's update can arrive before the reply to the request that made the sheet, so the list may already hold it.
// Add the local copy only when no sheet has that id; the server's copy always wins.
function addSheetOnce(sheets, sheet) {
  if (!sheets.some(x => x.id === sheet.id)) sheets.push(sheet);
  return sheets;
}
let mhSave = false, mhMore = false, mhChoosing = false, mhAmt = 1, mhAdv = "", mhCrit = false;
const heroTok = s => state.tokens.find(t => t.sheetId === s.id);
// What an ability button of the panel adds to the d20. A hero made with the guided builder: the worked-out number, the same
// one the hero sheet shows (auras, items and half proficiency included). Any other hero: the modifier, plus proficiency on a
// saving throw the sheet has ticked.
const heroBonus = (s, k, save) => HeroCues.derivedBonus(s, save ? "save" : "abil", k) ?? mod(s.abil[k]) + (save && s.saves[k] ? prof(s) : 0);
// One attack of the panel. A spell with a saving throw has no attack roll: it says who rolls what and has Damage alone.
function heroAttack(a, i, s) {
  const info = HeroCues.attackInfo(a, s && !s.build ? s.level : undefined); // a hand-filled hero's cantrip: the dice of its level
  // a row that heals: one big Heal button, which asks who to heal. No attack roll.
  if (typeof HealAsk === "object" && HealAsk.heals(a)) return `<div class="mh-atk"><b>${esc(String(a.name || "Heal").replace(/\s*\(heals?\b[^)]*\)\s*$/i, ""))}: <small>heals a hero</small></b>
      <button data-heal-row="${i}" class="mh-wide go">Heal ${esc((a.dmg || "").split(" ")[0])}</button></div>`;
  if (info.save || info.sure) return `<div class="mh-atk"><b>${esc(a.name || "Spell")}: <small>${info.save ? "target rolls a " + esc(HeroCues.saveText(info.save)) : "no attack roll"}</small></b>
      <button data-dmg="${i}" class="mh-wide">Damage ${esc([info.expr, info.type].filter(Boolean).join(" "))}</button></div>`;
  return `<div class="mh-atk"><b>${esc(a.name || "Attack")}</b>
      <button data-atk="${i}">Attack ${sg(Number(a.hit) || 0)}</button><button data-dmg="${i}">Damage ${esc(info.typed || info.leveled ? info.expr : (a.dmg || "").split(" ")[0])}</button></div>`;
}
function heroPic(s, cls) {
  const t = heroTok(s), url = s.token || (t && t.url);
  return url ? `<img class="${cls}" src="${esc((typeof ContentKey === "object" ? ContentKey.src(url) : url))}" alt="">` : `<span class="${cls} mh-letter">${esc((s.name.match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase())}</span>`;
}
const dmNames = () => new Set(users.filter(u => u.dm).map(u => u.name));

// A player with no hero yet is asked "Who is your hero?" in a pop-up in the middle of the screen: the heroes to pick, and the
// two ways to get one. Its buttons press the same buttons of the My hero panel, which stays the place to come back to.
let heroAskShut = false;
function heroAskHtml(cards, any) {
  return `<h2>Who is your hero?</h2><p class="hint">${any ? "Tap your hero, or make a new one." : "Make your hero to start playing!"}</p>
    <div class="mh-pick">${cards}</div><button type="button" class="mh-big go" data-a="new">＋ Make a new hero</button><button type="button" class="mh-big" data-a="load">Load a saved hero</button><button type="button" class="ghost" data-a="watch">Just watch on this screen</button>`;
}
function renderHeroAsk(cards, any) {
  const el = $("#heroAsk"); if (!el) return;
  const show = !isDM() && !playing() && !heroAskShut && cards !== null;
  if (playing()) heroAskShut = false;
  el.hidden = !show; if (document.body && document.body.classList) document.body.classList.toggle("choosing-hero", show);
  const html = show ? heroAskHtml(cards, any) : "";
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
}
if ($("#heroAsk") && $("#heroAsk").addEventListener) $("#heroAsk").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.a === "watch") { // a shared television: the map is all it shows, the menu brings the heroes back
    heroAskShut = true; renderHeroAsk(null);
    if (phone()) drawer(false); else menuOpen(false);
    return toast("Watching. Open the menu to pick a hero.");
  }
  const same = b.dataset.pick ? [...$("#myHero").querySelectorAll("button[data-pick]")].find(x => x.dataset.pick === b.dataset.pick) : $("#myHero").querySelector(`button[data-a="${b.dataset.a === "load" ? "load" : "new"}"]`);
  if (!b.dataset.pick) heroAskShut = true; // the builder or the saved heroes open next; My hero keeps the chooser
  renderHeroAsk(null);
  if (same) same.click();
});
// A hero with no light in a dark room sees nothing but itself: said here, with a torch to press. The other lights are on the token card.
function darkBox(s) {
  const t = (state.tokens || []).find(t => t.sheetId === s.id && t.map === viewMap()), sight = state.sight;
  if (typeof DarknessDraw !== "object" || !t || !sight || sight.map !== viewMap() || sight.ambient !== "dark" || s.hp <= 0 || Object.hasOwn(state.carriedLights || {}, s.id)) return "";
  try { if (DarknessDraw.shows(sight, t.x, t.y)) return ""; } catch { return ""; }
  return `<div class="mh-group">It is too dark for ${esc(s.name)} to see. <button class="mh-big" data-a="torch">Light a torch</button></div>`;
}
function renderMyHero() {
  const box = $("#myHero"); if (!box || isDM()) return;
  document.body.classList.toggle("more-open", mhMore);
  if (box.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return; // typing a number
  const now = playing(), s = mhChoosing ? null : now, sheets = state.sheets || [];
  const up = new Set(HeroCues.turns(state).map(t => t.sheetId).filter(Boolean)); // the heroes whose turn it is, in any room
  // another hero's turn is marked; the hero being played is not "them" (its own turn has the banner and "End my turn")
  const turnMark = x => up.has(x.id) && !(now && now.id === x.id) ? ` <span class="mh-turn">Their turn!</span>` : "";
  // the hero's expedition group, once the server has told this screen about groups: "Group 2 → Door 9"
  // a campaign that switches both the groups and the Devil's Die off has no group numbers to show
  const grouped = () => typeof CampaignFeatures !== "object" || CampaignFeatures.on(catalog, "splitParty") || CampaignFeatures.on(catalog, "devilsDie");
  const grp = x => { const g = grouped() && Expedition.groupShort(state, x.id); return g ? `<small class="mh-grp">${esc(g)}</small>` : ""; };
  if (!s) {
    // heroes only, never an NPC or a monster: the player's own first, then everybody else's
    const dms = dmNames(), mine = SheetRoles.pickable(sheets, dms), list = HeroCues.chooser(mine, screenName()), any = mine.length;
    const card = x => `<button data-pick="${esc(x.id)}" class="${now && now.id === x.id ? "on" : ""}">${heroPic(x, "mh-pic")}<span><b>${esc(x.name)}${turnMark(x)}</b><small>${esc(x.cls || "Hero")}${x.classes ? "" : ` · Level ${x.level}`}</small><small>${HeroCues.heroLine(x, catalog.maps, me.name).slice(0, 2).map(esc).join(" · ")}</small>${grp(x)}</span></button>`;
    delete box.dataset.hero;
    box.innerHTML = `<h2 class="mh-title">Who is your hero?</h2>
      <p class="hint">${any ? "Tap your hero. If you do not have one here yet, make a new one or load a saved one." : "Nobody has a hero yet. Make yours, or load a saved one!"}</p>
      <div class="mh-pick">${[...list.mine, ...list.others].map(card).join("")}</div>
      <button class="mh-big go" data-a="new">＋ Make a new hero</button>
      <button class="mh-big" data-a="load">Load a saved hero</button>
      ${now ? `<button class="mh-big" data-a="cancel">Cancel: keep playing ${esc(now.name)}</button>` : ""}`;
    renderHeroAsk([...list.mine, ...list.others].map(card).join(""), any);
    return;
  }
  renderHeroAsk(null);
  box.dataset.hero = s.id; // the hero this panel shows: its buttons act only while that is still the hero being played
  const own = HeroCues.owned(sheets, screenName()), strip = own.length > 1 ? `<div class="mh-strip"><b>My heroes</b>${own.map(x =>
    `<button data-pick="${esc(x.id)}" class="${x.id === s.id ? "on" : ""}" title="${x.id === s.id ? "You are playing this hero" : "Switch to " + esc(x.name)}"><span>${esc(x.name)}${x.id === s.id ? " (playing)" : ""}${turnMark(x)}</span><small>${HeroCues.heroLine(x, catalog.maps, me.name).slice(0, 2).map(esc).join(" · ")}</small>${grp(x)}</button>`).join("")}</div>` : "";
  // which group this hero is in and where it is going: "Group 2 with Hero C → Door 9: Haunted Doll House"
  // (a campaign whose campaign.json switches the clock or the Devil's Die off is shown neither the round nor the wait for the die)
  const featureOn = name => typeof CampaignFeatures !== "object" || CampaignFeatures.on(catalog, name);
  const line = grouped() ? Expedition.groupLine(state, s.id, { die: featureOn("devilsDie") }) : "", group = line ? `<div class="mh-group">${featureOn("campaignClock") ? `<b>${esc(Expedition.roundLabel((state.campaign || {}).round))}</b>` : ""}<span>${esc(line)}</span></div>` : "";
  const need = HeroCues.initNeed(state, s), myTurn = up.has(s.id);
  const pct = Math.max(0, Math.min(100, 100 * s.hp / s.hpMax)), it = (state.init || {})[viewMap()], comps = SheetRoles.companions(s, sheets);
  box.innerHTML = `${strip}${group}${darkBox(s)}
    <div class="mh-card">${heroPic(s, "mh-pic")}<div><b class="mh-name">${esc(s.name)}</b><small>${esc(s.cls || "Hero")}${s.classes ? "" : ` · Level ${s.level}`} · Armor ${s.ac}</small></div></div>
    <section id="heroItems" data-hero="${esc(s.id)}">${typeof Given === "object" && Given.itemsHtml ? Given.itemsHtml(s.id) : ""}</section>
    <div class="mh-hp"><b>Health: ${s.hp} of ${s.hpMax}</b>${s.hp <= 0 ? ` <span class="mh-down">You are down!</span>` : ""}
      <div class="bar big"><i></i></div>
      <div class="mh-hprow"><button data-a="hurt" class="danger">− I got hurt</button><input id="mhAmt" type="number" min="1" value="${mhAmt}" title="How many points"><button data-a="heal">＋ I got healed</button></div>
      <p class="hint">Type how many points, then tap hurt or healed.</p>
      ${restNow(s) ? `<button class="mh-big" data-a="rest" title="A full night's sleep: back to full health">Long rest <small>(sleep and wake at full health)</small></button>` : ""}
      ${shortNow(s) ? `<button class="mh-big" data-a="restShort" title="An hour of rest: spend hit dice to heal">Short rest <small>(an hour: your hit dice heal you)</small></button>` : ""}
      ${restWhy(s) ? `<p class="hint">${esc(restWhy(s))}</p>` : ""}</div>
    ${s.hp <= 0 ? downBox(s) : ""}
    ${typeof ActiveEffects === "object" ? ActiveEffects.heroPanel(s, comps) : ""}
    <h3>Roll a die</h3>
    <div class="mh-dice"><button class="d20" data-die="d20">d20</button>${["d4", "d6", "d8", "d10", "d12"].map(d => `<button data-die="${d}">${d}</button>`).join("")}</div>
    <p class="hint">The d20 is the one you roll most. Your roll pops up on the map.</p>
    <h3>Try something</h3>
    <div class="mh-toggle"><button data-a="modeCheck" class="${mhSave ? "" : "on"}" aria-pressed="${!mhSave}">Check</button><button data-a="modeSave" class="${mhSave ? "on" : ""}" aria-pressed="${mhSave}">Saving throw</button></div>
    <div class="mh-toggle three"><button data-adv="" class="${mhAdv === "" ? "on" : ""}" aria-pressed="${mhAdv === ""}">Normal</button><button data-adv="adv" class="${mhAdv === "adv" ? "on" : ""}" aria-pressed="${mhAdv === "adv"}">Advantage</button><button data-adv="dis" class="${mhAdv === "dis" ? "on" : ""}" aria-pressed="${mhAdv === "dis"}">Disadvantage</button></div>
    <div class="mh-abils">${ABILS.map(([k, n]) => `<button data-abil="${k}">${n} <b>${sg(heroBonus(s, k, mhSave))}</b></button>`).join("")}</div>
    <p class="hint">Tap the one you are asked for, like "a Dexterity ${mhSave ? "saving throw" : "check"}". ${mhAdv ? `<b>${mhAdv === "adv" ? "Advantage" : "Disadvantage"} is on for your next roll</b>: two d20s, keep the ${mhAdv === "adv" ? "higher" : "lower"}.` : "Only pick Advantage or Disadvantage when you are told to."}</p>
    <h3>Fight</h3>
    ${myTurn ? `<button class="mh-big go" data-a="endTurn">End my turn</button>` : ""}
    ${need.need === "rolled" ? `<p class="mh-init">Initiative: <b>${need.value}</b> <small>(you are in the turn order)</small></p>`
      : need.need === "ask" ? `<button class="mh-big go" data-a="init">Roll initiative <small>(the fight is waiting for your roll)</small></button>`
      : need.need === "join" ? `<button class="mh-big" data-a="init">Roll initiative <small>(join the fight)</small></button>`
      : `<button class="mh-big" data-a="init">Roll initiative <small>(practice roll: no fight yet)</small></button>`}
    ${(s.attacks || []).map((a, i) => ((a.name || a.dmg) && !(typeof SpellButtons === "object" && SpellButtons.covers(s, a)) ? heroAttack(a, i, s) : "")).join("")
      || `<p class="hint">No attacks yet. Tap "My hero sheet" to add your weapons and spells.</p>`}
    ${(s.attacks || []).some(a => a.name || a.dmg) ? `<div class="mh-toggle"><button data-a="crit" class="${mhCrit ? "on" : ""}" aria-pressed="${mhCrit}">Critical hit: the next Damage rolls its dice twice</button></div>
    <p class="hint">Tap Attack first. If it hits, tap Damage. A natural 20 on Attack makes that attack's next Damage a critical hit by itself; tap Critical hit when a critical comes some other way.${(s.attacks || []).some(a => a.save) ? " A spell with a saving throw has no attack roll: the target rolls the save, and you tap Damage if it fails." : ""}</p>` : ""}
    ${typeof SpellButtons === "object" ? SpellButtons.html(s) : ""}
    <h3>My hero</h3>
    <div class="mh-grid"><button data-a="find">Show me on the map</button><button data-a="sheet">My hero sheet</button>
      <label class="btn">Change my picture<input type="file" id="mhPic" accept="image/*" hidden></label><button data-a="rest" title="A full night's sleep: back to full health">Long rest</button>${state.night && state.night.groups ? `<label class="btn" title="Heroes with the same number go through the same door">My group <select id="mhTeam">${[1, 2, 3, 4].map(g => `<option value="${g}"${((state.teams || {})[s.id] || 1) === g ? " selected" : ""}>${g}</option>`).join("")}</select></label>` : ""}</div>
    <p class="hint">To move: drag your hero on the map, or tap your hero and then tap where to go.</p>
    ${comps.length ? `<h3>${comps.length > 1 ? "My companions" : "My companion"}</h3><div class="mh-grid">${comps.map(c => `<button data-comp="${esc(c.id)}">${esc(c.name)}: open sheet</button>`).join("")}</div>
    <p class="hint">A companion travels with your hero: once its token is on the map it follows your hero from room to room, and you can move it.</p>` : ""}
    <div class="mh-foot"><button class="mini" data-a="more">${mhMore ? "Hide extra options" : "More options"}</button><button class="mini" data-a="switch">Play a different hero</button></div>`;
  box.querySelector(".mh-hp .bar i").style.width = pct + "%"; // set here, not as a style attribute (the page's Content-Security-Policy)
  foldMyHero(box, !!it || myTurn);
}
// "Long rest" sits under Health whenever no fight is on where the hero stands (during a fight it is not offered at all).
const restNow = s => !(state.tokens || []).some(t => t.sheetId === s.id && (state.init || {})[t.map]) && !(state.night && state.night.rest) && !(state.restOff && state.restOff.long);
const inFight = s => (state.tokens || []).some(t => t.sheetId === s.id && (state.init || {})[t.map]);
const shortNow = s => s.hp > 0 && (state.tokens || []).some(t => t.sheetId === s.id) && !inFight(s) && !(state.restOff && state.restOff.short);
// why the hero cannot sleep where it stands (state.restOff, by kind); a night that plays by itself says it when it is pressed
const restWhy = s => (inFight(s) || (state.night && state.night.rest) ? "" : (state.restOff || {}).long || "");
// The panel is short: each part under a heading (Roll a die, Try something, Fight, Spells, My hero...) folds under its title,
// and a tap opens it. What the player opened stays open; Fight opens by itself while a fight is on.
const mhOpen = new Set(), mhShut = new Set();
function foldMyHero(box, fighting) {
  if (!box.querySelectorAll || !document.createElement) return;
  for (const h of [...box.querySelectorAll(":scope > h3")]) {
    const name = h.textContent.trim(), d = document.createElement("details"), sum = document.createElement("summary");
    d.className = "mh-sec"; d.dataset.sec = name; sum.textContent = name;
    d.open = mhOpen.has(name) || (fighting && /^(Fight|Spells)/.test(name) && !mhShut.has(name));
    let n = h.nextSibling; const rest = [];
    while (n && !(n.nodeType === 1 && (n.tagName === "H3" || n.classList.contains("mh-foot")))) { rest.push(n); n = n.nextSibling; }
    h.replaceWith(d); d.append(sum, ...rest);
    d.addEventListener("toggle", () => { (d.open ? mhOpen : mhShut).add(name); (d.open ? mhShut : mhOpen).delete(name); });
  }
}

const rollDeathSave = s => {
  for (const c of HeroCues.turnCues(state, screenName(), s.id)) if (c.hero.id === s.id) deathRolled.add(c.key); // this turn's save, whichever button rolled it
  return send({ type: "roll", expr: "1d20", label: `${s.name}: Death save` });
};
// at 0 health: the death saving throws, explained
function downBox(s) {
  const d = s.death || { s: 0, f: 0 }, pips = (n, cls) => [0, 1, 2].map(i => `<i class="pip ${i < n ? cls : ""}"></i>`).join("");
  if (d.f >= 3) return `<div class="mh-down-box dead"><b>${esc(s.name)} has died.</b><p class="hint">Powerful magic, or the story, may bring a hero back.</p></div>`;
  if (d.s >= 3) return `<div class="mh-down-box"><b>You are stable.</b><p class="hint">You are knocked out but safe. Any healing wakes you up.</p></div>`;
  return `<div class="mh-down-box"><b>You are knocked out!</b>
    <div class="pips">Saved ${pips(d.s, "ok")} &nbsp; Failed ${pips(d.f, "bad")}</div>
    <button class="mh-big go" data-a="death">Roll a death save</button>
    <p class="hint">Roll once at the start of each of your turns. 10 or more is a save. Three saves and you are safe; three fails and your hero dies. A 20 wakes you up with 1 health. Any healing wakes you up too.</p></div>`;
}
// The hero panel never sends a whole sheet: a change to one thing is sent as that thing (client/sheet-sync.js), so a panel
// that has not caught up yet cannot undo what somebody else did to the hero in the meantime.
function heroPatch(id, patch) { return send({ type: "sheetPatch", id, patch }); }
const d20 = (s, bonus, label) => { const adv = mhAdv; mhAdv = ""; send({ type: "roll", expr: "1d20" + sg(bonus), adv, label: `${s.name}: ${label}` }); renderMyHero(); };
$("#myHero").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset, a = d.a;
  if (d.pick) { switchHero(d.pick); return panelTop(); }
  if (a === "new") return heroWizard();
  if (a === "cancel") { mhChoosing = false; renderMyHero(); return panelTop(); } // back to the hero being played
  if (d.comp) return openSheet(d.comp);
  // Every button acts on the hero being played at the moment of the click. A panel still showing another hero is redrawn instead.
  const s = playing(); if (!s) return;
  if (panelStale(e.currentTarget.dataset.hero, s)) return renderMyHero();
  if (typeof SpellButtons === "object" && SpellButtons.click(b, s)) return;
  if (a === "more") { mhMore = !mhMore; return renderMyHero(); }
  if (a === "switch") { mhChoosing = true; renderMyHero(); return panelTop(); } // the chooser opens at the top: bring it into view
  if (a === "modeCheck" || a === "modeSave") { mhSave = a === "modeSave"; return renderMyHero(); }
  if ("adv" in d) { mhAdv = d.adv; return renderMyHero(); }
  if (a === "crit") { mhCrit = !mhCrit; return renderMyHero(); }
  if (a === "torch") return send({ type: "carryLight", id: s.id, source: "torch" });
  if (a === "death") { // only for the hero shown, and only at 0 health
    const no = HeroCues.noDeathSave(state, s, deathRolled); if (no) { toast(no, "bad"); return renderMyHero(); }
    return rollDeathSave(s);
  }
  if (a === "restShort") {
    if (!confirm("Take a short rest? An hour passes, and hit dice are spent to heal your hero.")) return;
    return sendTold({ type: "sheetRest", id: s.id, kind: "short" });
  }
  if (a === "rest") { if (state.night && state.night.rest) return toast(state.night.rest, "bad"); // a night that plays by itself: its own rule for rests
    if (state.restOff && state.restOff.long) return toast(state.restOff.long, "bad"); // the campaign says where the heroes may rest
    if ((state.tokens || []).some(t => t.sheetId === s.id && (state.init || {})[t.map])) return toast("You can rest when the fight is over.", "bad");
    if (!confirm("Take a long rest? Your hero sleeps for the night and wakes at full health. Only do this when the story gives you a night's rest.")) return;
    SheetSync.longRest(s); /* spell slots and features come back too */ send({ type: "sheetRest", id: s.id }); toast("Fully rested!", "good"); return renderMyHero(); }
  if (d.die) return send({ type: "roll", expr: "1" + d.die });
  if (d.abil) { const n = ABILS.find(x => x[0] === d.abil)[1];
    return d20(s, heroBonus(s, d.abil, mhSave), `${n} ${mhSave ? "save" : "check"}`); }
  if (a === "init") { // into the room's tracker when the DM has one open (the server rolls d20 + the same modifier); otherwise a plain roll in the chat
    const need = HeroCues.initNeed(state, s).need;
    if (need === "ask" || need === "join") return rollMyInitiative(s.id);
    if (need === "rolled") return renderMyHero();
    return d20(s, HeroCues.initMod(s), "Initiative");
  }
  if (a === "endTurn") { const t = HeroCues.turns(state).find(t => t.sheetId === s.id); return t ? endMyTurn(t.map, s.id) : renderMyHero(); }
  // a row that heals (its Heal button, or an Attack or Damage button of a panel drawn before): who to heal is asked
  const healRow = typeof HealAsk !== "object" ? undefined : d.healRow ?? (d.atk !== undefined && HealAsk.heals(s.attacks[d.atk]) ? d.atk : d.dmg !== undefined && HealAsk.heals(s.attacks[d.dmg]) ? d.dmg : undefined);
  if (healRow !== undefined) return HealAsk.open(s, { row: Number(healRow) });
  if (d.atk) { const x = s.attacks[d.atk], target = attackTarget(s); // the selected token, when it is not the hero: its conditions count
    if (target) { const adv = mhAdv; mhAdv = ""; send({ type: "roll", expr: "1d20" + sg(Number(x.hit) || 0), adv, label: `${s.name}: ${x.name || "Attack"} to hit`, targetId: target }); return renderMyHero(); }
    return d20(s, Number(x.hit) || 0, `${x.name || "Attack"} to hit`); }
  if (d.dmg) { const x = s.attacks[d.dmg], info = HeroCues.attackInfo(x, s.build ? undefined : s.level), expr = info.expr;
    const what = info.save ? ` (${info.type ? info.type + "; " : ""}${HeroCues.saveText(info.save)})` : ""; // a saving-throw spell: the damage type and the save
    if (!expr) return alertLog("That attack has no damage dice yet. Add them on your hero sheet, like 1d8+3.");
    const crit = mhCrit; mhCrit = false; // marked by hand: this one damage roll only
    send({ type: "roll", expr, label: `${s.name}: ${x.name || "Attack"} damage${what}`, ...(crit ? { crit: true } : {}) }); return renderMyHero(); }
  if (a === "hurt" || a === "heal") {
    // sent as an amount and worked out by the server from the health the hero has at that moment: two taps at once both count
    const n = Math.min(999, Math.max(1, Math.round(Math.abs(Number($("#mhAmt").value) || 1)))), mode = a === "heal" ? "heal" : "damage";
    SheetSync.hpChange(s, mode, n); // shown at once; the server's numbers follow
    send({ type: "sheetHp", id: s.id, mode, amount: n }); toast(a === "heal" ? `＋${n} health` : `−${n} health`, a === "heal" ? "good" : "bad"); return renderMyHero();
  }
  if (a === "sheet") return openSheet(s.id);
  if (a === "find") {
    let t = heroTok(s);
    if (!t || t.map !== viewMap()) { send({ type: "place", id: s.id }); return toast("Putting your hero on the map…"); }
    sel = t.id; const st = $("#stage"), z = Math.max(view.z, 0.6);
    view.z = z; view.x = st.clientWidth / 2 - t.x * W() * z; view.y = st.clientHeight / 2 - t.y * Hh() * z; apply(); renderTokens();
    if (phone()) drawer(false);
  }
});
// The one way to change which hero this screen plays: the chooser cards, the "My heroes" strip, the "Playing as" list and the
// turn banner all come here. It stores the choice and redraws everything a state update would (map, tokens, room text,
// initiative, turn banners, the hero panel), so nothing is left showing the previous hero's room.
function switchHero(id) {
  // tapping a hero another screen is playing right now is asked about first (any player may play any hero)
  if (id && (playing() || {}).id !== id && typeof users === "object" && users.some(u => !u.dm && u.playing === id) &&
    !confirm("Someone else is playing this hero right now. Play it anyway?")) { renderState(false); return playing(); }
  const before = viewMap();
  localStorage.setItem("dvtt-play", id || ""); if (typeof sessionStorage === "object") sessionStorage.setItem("dvtt-play", id || ""); mhChoosing = false; sel = null;
  pickedHero = id || ""; toldPlaying = null; // a tap: the server is told it was meant
  if (typeof sessionStorage === "object") sessionStorage.setItem("dvtt-play-tapped", id || ""); // and this tab keeps that it was, for when it connects again
  renderState(viewMap() !== before);
  const s = playing(); if (s && !heroTok(s)) send({ type: "place", id: s.id });
  return s;
}
// The DM's Online list shows which hero each player is playing. The browser stays the source of that choice; the server is
// only told, when the choice or the connection changes, and keeps it for this screen's connection for as long as it lasts.
// The connection id from the hello goes with it, so two screens under one name each keep their own hero.
async function rollMyInitiative(sheetId) {
  const r=await send({type:"initMine",sheetId,connection});
  if(r.ok&&r.status===200){const result=await r.json();if(result.message)alertLog(result.message);}
}
function tellPlaying() {
  if (isDM() || !connection) return; // nothing to tell before the server's hello
  const p = playing(), id = p ? p.id : "";
  if (toldPlaying === id) return;
  toldPlaying = id;
  // a hero tapped on this tab is still this tab's choice when the screen connects again (the game was restarted, the network
  // dropped): it is told as meant again, so the tab does not lose it to another screen that plays the same hero
  const tapped = (typeof pickedHero === "string" && pickedHero === id) || (!!id && typeof sessionStorage === "object" && sessionStorage.getItem("dvtt-play-tapped") === id); pickedHero = null;
  // this tab keeps its own choice from now on: another tab of this browser choosing does not change it
  if (typeof sessionStorage === "object") sessionStorage.setItem("dvtt-play", id);
  const screen=connection;
  delete state.playerDoors;delete state.playerLights;delete state.playerThings;delete state.playerExits;
  send({ type: "playing", id, connection, ...(tapped ? {} : { remembered: true }), ...(typeof tabId === "function" ? { screen: tabId() } : {}) }).then(async r=>{
    if(!r.ok||connection!==screen||toldPlaying!==id)return;
    // the server may name another hero: the one this name owns, or none while somebody else plays the remembered one
    const said = r.status === 200 && r.json ? await r.json().catch(() => null) : null;
    if (said && typeof said.play === "string" && connection === screen && toldPlaying === id) {
      if (typeof sessionStorage === "object") sessionStorage.setItem("dvtt-play", said.play);
      toldPlaying = null; renderState(true); tellPlaying(); return;
    }
    const before=state, markers=state.playerDoors, lights=state.playerLights;
    const reply=await send({type:"playerDoorMarkers",connection:screen});
    if(!reply.ok||reply.status!==200)return;
    const data=await reply.json();
    if(connection!==screen||toldPlaying!==id||(playing()?.id||"")!==id||state!==before||state.playerDoors!==markers||state.playerLights!==lights)return;
    delete state.playerDoors;delete state.playerLights;delete state.playerThings;delete state.playerExits;
    Object.assign(state,data);
    renderTokens();
  }).catch(()=>{});
}
// the panel still shows a hero other than the one being played
const panelStale = (shown, s) => !!shown && !!s && shown !== s.id;
function panelTop() { const box = $("#myHero"); if (box && box.scrollIntoView) box.scrollIntoView({ block: "start" }); }
$("#myHero").addEventListener("input", e => { if (e.target.id === "mhAmt") mhAmt = Math.max(1, Number(e.target.value) || 1); });
$("#myHero").addEventListener("change", async e => {
  if (typeof SpellButtons === "object" && playing() && SpellButtons.pick(e.target, playing())) return;
  if (e.target.id === "mhTeam" && playing()) return send({ type: "team", id: playing().id, group: Number(e.target.value) || 1 }); // with no DM: which group this hero goes with
  if (e.target.id !== "mhPic") return;
  const file = e.target.files[0], s = playing(); e.target.value = ""; if (!file || !s) return;
  const blob = await makeToken(file); if (!blob) return;
  const url = await uploadToken(blob, s.name); if (!url) return;
  const now = (state.sheets || []).find(x => x.id === s.id); if (!now) return;
  heroPatch(now.id, { token: url }); toast("New picture saved!", "good");
});

// three questions, then you are playing.
// The DM opens the same builder ({ dm: true }) with one more question first: who is this for? A player (the sheet becomes that
// player's hero), an NPC (optionally the companion of one hero) or a monster. These are extra, hand-built characters.
const FOR_HINT = {
  hero: "The hero belongs to that player and shows up as theirs when they join with that name.",
  npc: "A character you run. Pick a hero to make it that hero's companion: a familiar, pet, mount or ally.",
  monster: "An extra creature you run as an enemy. Its token is placed hidden. The campaign's own monsters stay as they are.",
};
function heroWizard(opts = {}) {
  const dm = !!opts.dm, n = dm ? 1 : 0, known = dm ? SheetRoles.players(users, state.sheets) : [];
  const box = document.createElement("div"); box.id = "wiz"; let cls = "", who = "hero";
  box.innerHTML = `<div class="tm-card"><h2>${dm ? "Build a character" : "Make a new hero"}</h2>
    ${dm ? `<div class="wz">1. Who is this for?
      <div class="mh-toggle three">${[["hero", "A player"], ["npc", "An NPC"], ["monster", "A monster"]].map(([v, t]) => `<button type="button" data-for="${v}" class="${v === who ? "on" : ""}" aria-pressed="${v === who}">${t}</button>`).join("")}</div>
      <div id="wzForHero" class="wz">${known.length ? `<select id="wzPlayer" aria-label="Player">${known.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join("")}</select>` : ""}
        <input id="wzPlayerName" maxlength="30" autocomplete="off" aria-label="Player name" placeholder="${known.length ? "or type another player's name" : "Type the player's name"}"></div>
      <div id="wzForNpc" class="wz" hidden>Companion of<select id="wzComp"><option value="">Nobody (a plain NPC)</option>${SheetRoles.heroes(state.sheets).map(h => `<option value="${esc(h.id)}">${esc(h.name)}</option>`).join("")}</select></div>
      <p class="hint" id="wzForHint">${FOR_HINT.hero}</p></div>` : ""}
    <label class="wz">${n + 1}. ${dm ? "What is the character's name?" : "What is your hero's name?"}<input id="wzName" maxlength="40" value="" placeholder="${dm ? "The character's name" : "Your hero's name"}"></label>
    <div class="wz">${n + 2}. What kind of ${dm ? "character" : "hero"}?<div class="wz-cls">${Object.keys(KITS).map(c => `<button type="button" data-cls="${c}" aria-pressed="false">${c}${KITS[c].easy ? `<small>easy to start</small>` : ""}</button>`).join("")}</div>
      <p class="hint" id="wzAbout" aria-live="polite">Tap one to see what it is like. Not sure? Fighter is the easiest.</p></div>
    <div id="wzMulti" class="wz" hidden><button type="button" id="wzAddClass">Add another class</button><div id="wzClasses"></div><p id="wzClassError" class="hint" role="alert"></p></div>
    <div class="wz">${n + 3}. ${dm ? "Its" : "Your"} token on the map
      <div class="wz-tok"><span id="wzPrev" class="mh-pic mh-letter">?</span>
        <div class="wz-tokbtns"><label class="btn" id="wzPicBtn">Use a picture<input type="file" id="wzPic" accept="image/*" hidden></label><button type="button" id="wzLetter" class="on">Use a letter</button></div></div></div>
    <p class="hint">${dm ? "Then tap Build. Everything can be changed on the character sheet afterwards." : "Then tap Start playing. You can change the picture and fill in your hero sheet any time."}</p>
    <div class="tm-row"><span></span><button type="button" id="wzCancel" class="ghost">Cancel</button><button type="button" id="wzGo" class="go">${dm ? "Build" : "Start playing"}</button></div></div>`;
  document.body.appendChild(box);
  let blob = null, blobUrl = "", classes = [];
  const classRows = box.querySelector("#wzClasses");
  const drawClasses = () => {
    classRows.innerHTML = classes.map((c, i) => `<div class="class-row wz-class-row"><label>Class <select data-wz-class="${i}" ${i === 0 ? "disabled" : ""}>${Object.keys(KITS).filter(k => k === c.name || !classes.some(x => x.name === k)).map(k => `<option ${k === c.name ? "selected" : ""}>${k}</option>`).join("")}</select></label><label>Level <input aria-label="Class level" data-wz-level="${i}" type="number" min="1" max="20" value="${c.level}"></label>${i ? `<button type="button" data-wz-remove="${i}">Remove</button>` : ""}</div>`).join("");
    box.querySelector("#wzAddClass").disabled = classes.length >= Object.keys(KITS).length;
  };
  classRows.onchange = e => {
    const t = e.target;
    if (t.dataset.wzClass !== undefined) { classes[Number(t.dataset.wzClass)].name = t.value; drawClasses(); }
    if (t.dataset.wzLevel !== undefined) classes[Number(t.dataset.wzLevel)].level = Number(t.value);
  };
  classRows.oninput = e => { if (e.target.dataset.wzLevel !== undefined) classes[Number(e.target.dataset.wzLevel)].level = Number(e.target.value); };
  const prev = () => { // show the picture token, or the first letter of the name
    const p = box.querySelector("#wzPrev"), n = box.querySelector("#wzName").value.trim();
    if (blob) { p.className = "mh-pic"; p.style.backgroundImage = `url(${blobUrl})`; p.textContent = ""; }
    else { p.className = "mh-pic mh-letter"; p.style.backgroundImage = ""; p.textContent = (n.match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase(); }
    box.querySelector("#wzLetter").classList.toggle("on", !blob); box.querySelector("#wzLetter").setAttribute("aria-pressed", String(!blob)); box.querySelector("#wzPicBtn").classList.toggle("on", !!blob);
  };
  box.querySelector("#wzName").oninput = prev;
  box.querySelector("#wzPic").onchange = async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    const b = await makeToken(f); if (!b) return;
    if (blobUrl) URL.revokeObjectURL(blobUrl); blob = b; blobUrl = URL.createObjectURL(b); prev();
  };
  prev();
  box.onclick = async e => {
    const t = e.target;
    if (t.id === "wzLetter") { blob = null; prev(); }
    const fb = t.closest("[data-for]");
    if (fb) { who = fb.dataset.for; box.querySelectorAll("[data-for]").forEach(b => { b.classList.toggle("on", b === fb); b.setAttribute("aria-pressed", String(b === fb)); });
      box.querySelector("#wzForHero").hidden = who !== "hero"; box.querySelector("#wzForNpc").hidden = who !== "npc"; box.querySelector("#wzForHint").textContent = FOR_HINT[who]; }
    const cb = t.closest("[data-cls]");
    if (cb) { cls = cb.dataset.cls; box.querySelectorAll("[data-cls]").forEach(b => { b.classList.toggle("on", b === cb); b.setAttribute("aria-pressed", String(b === cb)); }); box.querySelector("#wzAbout").textContent = KITS[cls].about + " Your numbers, armor and weapon are filled in for you."; }
    if (cb) {
      box.querySelector("#wzMulti").hidden = false;
      if (classes.length) { classes = classes.filter((c, i) => i === 0 || c.name !== cls); classes[0].name = cls; drawClasses(); }
    }
    if (t.id === "wzAddClass" && cls) {
      if (!classes.length) classes.push({ name: cls, level: 1 });
      const next = Object.keys(KITS).find(k => !classes.some(c => c.name === k));
      if (next) classes.push({ name: next, level: 1 });
      drawClasses();
    }
    if (t.dataset.wzRemove !== undefined) { classes.splice(Number(t.dataset.wzRemove), 1); drawClasses(); }
    if (t.id === "wzCancel") box.remove();
    if (t.id === "wzGo") {
      const name = box.querySelector("#wzName").value.trim() || (dm ? "New character" : me.name);
      const target = SheetRoles.assign(dm ? { role: who, owner: box.querySelector("#wzPlayerName").value || (box.querySelector("#wzPlayer") || {}).value, companionOf: box.querySelector("#wzComp").value } : {});
      if (!cls) { box.querySelector("#wzAbout").innerHTML = "<b>" + (dm ? "Pick a kind of character first." : "Pick a kind of hero first.") + "</b> Not sure? Fighter is the easiest."; return; }
      const chosen = classes.length ? classes : [{ name: cls, level: 1 }];
      const total = chosen.reduce((n, c) => n + c.level, 0);
      if (chosen.some(c => !Number.isInteger(c.level) || c.level < 1) || total > 20) {
        box.querySelector("#wzClassError").textContent = "Each class needs a whole level of at least 1; combined levels cannot exceed 20."; return;
      }
      if (dm && who === "hero" && !target.owner) { box.querySelector("#wzClassError").textContent = "Pick the player, or type the player's name, first."; return; }
      t.disabled = true; const token = blob ? await uploadToken(blob, name) : "";
      const s = { id: newId(), ...kitSheet(name, cls), classes: chosen.map(c => ({ classId: c.name.toLowerCase(), level: c.level })), level: total, ...(token ? { token } : {}), ...target.sheet };
      s.cls = chosen.map(c => c.name + " " + c.level).join(" / ");
      addCasterKit(s, chosen);
      if (chosen.some(c => KITS[c.name].cast)) s.casting = { auto: true }; // the server picks good first spells (engine/hero-spells.js); they can be changed on the sheet
      if (total > 1) {
        const hpGain = chosen.reduce((n, c, i) => n + (c.level - (i === 0 ? 1 : 0)) * Math.max(1, KITS[c.name].die / 2 + 1 + mod(s.abil.con)), 0);
        s.hp += hpGain; s.hpMax += hpGain;
        // the kit's attack lines are written for level 1: a hero made at a higher level has that level's proficiency bonus
        for (const x of s.attacks) x.hit += prof(s) - 2;
      }
      const response = await send({ type: "sheet", sheet: s, ...(target.owner ? { owner: target.owner } : {}) });
      if (!response.ok) { t.disabled = false; box.querySelector("#wzClassError").textContent = await (typeof refusalText==="function"?refusalText:x=>x.text())(response); return; }
      // The DM built it for someone else: the server's update brings the sheet to every screen, and the DM's own "playing" choice is left alone.
      if (dm) { box.remove(); return toast(`${name} is ready.`, "good"); }
      addSheetOnce(state.sheets = state.sheets || [], { ...s, owner: me.name });
      box.remove(); switchHero(s.id); toast(`Welcome, ${name}!`, "good"); // the new hero is played at once: the same full switch
    }
  };
  box.querySelector("#wzName").select();
}
$("#buildChar").onclick = () => { if (isDM()) heroWizard({ dm: true }); };

// a big pop-up on the map for my own rolls, and a banner when it is my turn
// With no DM a player's screen is read card by card: words that an open card already shows are not said a second time on top of it.
const TOAST_CARDS = ["#tellCard", "#nextCard", "#npcCard", "#exitCard", "#fightAsk", "#fightCard"];
function toastInCard(text) {
  const words = String(text || "").trim();
  if (words.length < 4 || isDM() || !state.selfRun) return false;
  return TOAST_CARDS.some(id => { const c = $(id); return !!c && c.hidden === false && String(c.textContent || "").includes(words); });
}
function toast(text, cls) {
  const t = $("#toast");
  if (toastInCard(text)) return;
  // what a roll led to, said a moment after its dice popped up, joins that pop-up: the dice, the total and the outcome together
  if (text && !t.hidden && t.classList.contains("rollpop") && Date.now() - (toast.rolled || 0) < 2500) {
    let p = t.querySelector("p.roll-said"); if (!p) { p = document.createElement("p"); p.className = "roll-said"; t.appendChild(p); }
    p.textContent = text; if (cls) t.classList.add(cls);
    clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 5200);
    return;
  }
  toast.said = { text, at: Date.now() }; toast.at = Date.now();
  t.textContent = text; t.className = cls || ""; t.hidden = false; toast.turn = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 3200);
}
// "It is your turn!" is taken down at once when that turn is no more (the fight ended, help carried the hero home)
const addLogBase = addLog;
addLog = function (m, old) {
  addLogBase(m, old);
  if (!old && !isDM() && m.hpNote && m.sys) toast(m.text, m.hpNote === "heal" ? "good" : "bad"); // the DM hurt or healed my hero
  if (!old && !isDM() && m.xpNote && m.sys) toast("+" + m.xpNote + " XP for every hero!", "good"); // experience gained pops up, too
  if (!old && !isDM() && m.levelNote && m.sys) toast(m.text, "good"); // my hero's level or classes changed: the new level, hit points and proficiency
  if (old || isDM() || !m.roll || m.who !== me.name) return;
  const r = m.roll, nat = r.nat ?? (r.dice.length === 1 && /d20/.test(r.expr) ? r.dice[0] : 0);
  const hero = HeroCues.mine(state.sheets, screenName(), (playing() || {}).id).find(h => HeroCues.canDeathSave(h) && m.label === `${h.name}: Death save`);
  if (hero && nat) { // keep the count for them
    const c = structuredClone(hero); c.death = { s: (c.death || {}).s || 0, f: (c.death || {}).f || 0 };
    if (nat === 20) { c.hp = 1; c.death = { s: 0, f: 0 }; } else if (nat === 1) c.death.f = Math.min(3, c.death.f + 2); else if (nat >= 10) c.death.s = Math.min(3, c.death.s + 1); else c.death.f = Math.min(3, c.death.f + 1);
    Object.assign(hero, c); heroPatch(c.id, { "death.s": c.death.s, "death.f": c.death.f, ...(nat === 20 ? { hp: 1 } : {}) }); renderMyHero();
  }
  const t = $("#toast"); t.innerHTML = `<small></small><b>${Number.isFinite(m.shown) ? m.shown : r.total}</b><i>${nat === 20 ? "Natural 20!" : nat === 1 ? "Natural 1…" : esc(r.expr)}</i>`;
  t.querySelector("small").textContent = (m.label ? m.label.replace(/^[^:]+: /, "") : "You rolled") + (m.why ? " (" + m.why + ")" : "");
  // (the outcome may have been said a moment before the dice arrived: it stays, under them)
  const before = toast.said && Date.now() - toast.said.at < 1500 && toast.said.text !== "That did not work. Try again." ? toast.said.text : "";
  if (before) { const p = document.createElement("p"); p.className = "roll-said"; p.textContent = before; t.appendChild(p); }
  t.className = "rollpop" + (nat === 20 ? " good" : nat === 1 ? " bad" : ""); t.hidden = false; toast.rolled = Date.now(); toast.said = null;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, before ? 5200 : 3200);
};
const renderInitBase = renderInit;
renderInit = function () { renderInitBase(); renderTurnCues(); };
// Turn banners, docked above the map so they never cover a token. One per hero of mine whose turn it is, in any room: green
// for the hero on screen, orange with a "Switch to" button for a hero in another room, red when that hero is at 0 health.
// Each has "End my turn", also for a hero in another room. Each can be dismissed; it comes back the next time that hero is up.
// A second kind, orange too: a group was sent into a lair with another hero of mine in it, while the hero I am playing is not
// in that group. One tap switches. It goes away when the group is back, or when I switch.
// A third kind: the DM is waiting for the initiative roll of a hero of mine, in any room, with its own Roll button.
// First of all: a roll the DM asks for, with its Roll button, until it is rolled (the pop-up of encounter-controls.js is soon gone).
// A hero at 0 health has "Roll a death save" there as well, once for each of its turns (a phone has My hero behind the Menu button).
const cueGone = new Set(), deathRolled = new Set(); let cueSeen = new Set();
// "It is your turn!" is taken down when the turn it spoke of is gone (the fight ended, the heroes were carried to safety)
function clearTurnToast() { if (!toast.turn) return; toast.turn = false; clearTimeout(toast.timer); $("#toast").hidden = true; }
function renderTurnCues() {
  const b = $("#turn"); if (isDM()) { b.hidden = true; return; }
  const p = playing(), asked = (state.encounterRolls || []).map(r => ({ key: "roll:" + r.id, request: r, hero: state.sheets.find(s => s.id === r.sheetId) || { name: "Your hero" } }));
  const cues = [...asked, ...HeroCues.turnCues(state, screenName(), p && p.id), ...HeroCues.askCues(state, screenName(), p && p.id), ...HeroCues.sentCues(state, screenName(), p && p.id)], live = new Set(cues.map(c => c.key));
  for (const k of [...cueGone]) if (!live.has(k)) cueGone.delete(k);
  for (const k of [...deathRolled]) if (!live.has(k)) deathRolled.delete(k);
  const here = c => !!p && c.hero.id === p.id && c.map === viewMap(), room = c => HeroCues.roomName(catalog.maps, c.map);
  const fresh = cues.find(c => !c.request && !cueSeen.has(c.key)); cueSeen = live;
  if (!fresh && !cues.some(c => !c.request && !c.sent && !c.ask)) clearTurnToast();
  if (fresh) toast(fresh.sent ? HeroCues.sentText(fresh) : fresh.ask ? HeroCues.askText(fresh, here(fresh)) : here(fresh) ? "It is your turn!" : `${fresh.hero.name}'s turn in ${room(fresh)}!`, "good");
  if (fresh && !fresh.sent && !fresh.ask) toast.turn = true;
  const rows = cues.filter(c => !cueGone.has(c.key));
  b.hidden = !rows.length;
  b.innerHTML = rows.map(c => c.request ? `<div class="cue ask"><span>The DM asks ${esc(c.hero.name)} to roll: ${esc(c.request.label)}</span><button data-request="${esc(c.request.id)}">Roll</button><button class="cue-x" data-x="${esc(c.key)}" title="Hide this banner" aria-label="Hide this banner">✕</button></div>`
    : c.sent ? `<div class="cue other sent"><span>${esc(HeroCues.sentText(c))}</span><button data-switch="${esc(c.hero.id)}">Switch to ${esc(c.hero.name)}</button><button class="cue-x" data-x="${esc(c.key)}" title="Hide this banner" aria-label="Hide this banner">✕</button></div>`
    : c.ask ? `<div class="cue${here(c) ? "" : " other"} ask"><span>${esc(HeroCues.askText(c, here(c)))}</span><button data-roll="${esc(c.hero.id)}">Roll initiative</button><button class="cue-x" data-x="${esc(c.key)}" title="Hide this banner" aria-label="Hide this banner">✕</button></div>`
    : `<div class="cue${here(c) ? "" : " other"}${c.hero.hp <= 0 ? " down" : ""}"><span>${esc(HeroCues.cueText(c, here(c), room(c), !!HeroCues.noDeathSave(state, c.hero, deathRolled)))}</span>${here(c) && !HeroCues.noDeathSave(state, c.hero, deathRolled) ? `<button data-death="${esc(c.key)}">Roll a death save</button>` : ""}<button data-end="${esc(c.hero.id)}" data-map="${esc(c.map)}">End my turn</button>${
    here(c) ? "" : `<button data-switch="${esc(c.hero.id)}">Switch to ${esc(c.hero.name)}</button>`}<button class="cue-x" data-x="${esc(c.key)}" title="Hide this banner" aria-label="Hide this banner">✕</button>${c.hero.hp > 0 && typeof TurnHelper === "object" ? TurnHelper.chips(TurnHelper.find(state, c.map, c.hero.id)) : ""}</div>`).join("");
}
$("#turn").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.switch) return switchHero(b.dataset.switch);
  if (b.dataset.end) return endMyTurn(b.dataset.map, b.dataset.end);
  if (b.dataset.roll) return rollMyInitiative(b.dataset.roll);
  if (b.dataset.death) { const s = playing(); if (HeroCues.noDeathSave(state, s, deathRolled)) return renderTurnCues(); rollDeathSave(s); return renderTurnCues(); }
  if (b.dataset.request) return encounterSend({ type: "encounterRespond", id: b.dataset.request }, b);
  if (b.dataset.x) { cueGone.add(b.dataset.x); renderTurnCues(); }
});
const renderSheetsBase = renderSheets;
renderSheets = function () { renderSheetsBase(); companionPlaceNote(); renderMyHero(); tellPlaying(); };
// DM character list: a companion's "Place token here" says it is needed only once
function companionPlaceNote() {
  if (!isDM() || !document.querySelectorAll) return;
  for (const b of document.querySelectorAll("#charList .char.comp .place")) b.textContent = "Place token here (needed once; then it follows its hero)";
}
