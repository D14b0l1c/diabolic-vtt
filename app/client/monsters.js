// Diabolic VTT - DM monster panel. Each monster is built from its level 1-20 profile (app/monster-profiles)
// at L = the average hero level, frozen for the expedition round once the Devil's Die is rolled.
let monster = null, monsterMd = "", lairMd = "", groupsIn = 1;
const profCache = {};
function partyLevel() { return SheetRoles.partyLevel(state.sheets); } // heroes only: NPC and monster sheets never count
function monsterLevel() { return (state.campaign && state.campaign.L) || partyLevel(); }
function preloadProfiles() {
  for (const m of catalog.monsters || []) if (m.profile && !(m.name in profCache)) {
    profCache[m.name] = null;
    fetch(m.profile).then(r => r.json()).then(p => {
      profCache[m.name] = p; if (monster && monster.name === m.name) renderMonster();
      if (m.pack) { if (typeof renderMonsterCombat === "function") renderMonsterCombat(); if (typeof renderTokCard === "function") renderTokCard(); } // a pack profile also feeds the Combat tab and the token card
    }).catch(() => {});
  }
}
// A creature with a profile in the campaign pack (m.pack) has the pack's own numbers (creature-profile-view.js), at the level a
// fight in the room on screen would have; every other monster is built from its level 1-20 profile.
function packStats(m) { return m && m.pack && typeof CreatureProfileView === "object" ? CreatureProfileView.listStats(m) : null; }
const PACK_LOADING = L => ({ pack: true, loading: true, L, attackList: [], powers: [], locked: [], pools: {}, saves: {}, values: {}, notes: [] }); // its file is not read yet, or the server left it out
function monsterStats(m, L) { return m && m.pack ? packStats(m) || PACK_LOADING(L) : m.villain ? Scaling.umbraeth(L) : Scaling.build(profCache[m.name], L); }

// The rooms in which the DM closed the panel, for this session: the panel does not open by itself there again (lair-groups.js).
// Picking a monster, or "Open stats" on a token, opens it and forgets the dismissal for the room on screen.
const panelClosed = new Set();
function monsterPanelClosedIn(url) { return panelClosed.has(url); }
function dismissMonsterPanel() {
  if ($("#mpanel").hidden) return;
  $("#mpanel").hidden = true; $("#monsters").value = ""; monster = null; panelClosed.add(viewMap());
}
$("#monsters").onchange = async e => {
  const p = typeof OwnContent === "object" && OwnContent.person(e.target.value); // an NPC of a homebrew collection
  if (p) { panelClosed.delete(viewMap()); monster = null; $("#mpanel").innerHTML = OwnContent.panel(p); $("#mpanel").hidden = false; return; }
  // creature: a token's homebrew monster, which the game's collections may no longer have
  const m = e.creature || catalog.monsters.find(m => m.name === e.target.value) || (catalog.homebrew || []).find(m => "brew:" + m.brew === e.target.value);
  if (!m) { monster = null; $("#mpanel").hidden = true; return; }
  panelClosed.delete(viewMap());
  monster = m; monsterMd = ""; lairMd = "";
  $("#mpanel").hidden = false; preloadProfiles(); renderMonster();
  if (m.brew) return; // its page comes with its numbers (creature-profile-view.js)
  monsterMd = await fetch(m.note).then(r => r.text()).catch(() => "");
  if (m.lair) lairMd = await fetch(m.lair).then(r => r.text()).catch(() => "");
  renderMonster();
};

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// "Witch" -> "Witches", "Mummy" -> "Mummies", "Werewolf" -> "Werewolves", "Headless Horseman" -> "Headless Horsemen";
// a name that is already plural ("Haunted Dolls") is left alone
function plural(name) {
  const n = String(name ?? "").trim();
  if (!n) return n;
  if (/(?:men|ves|ies|[^aiousy]s|[sxz]es|[cs]hes|oes)$/i.test(n)) return n;
  if (/(?:horseman|woman|swordsman|huntsman|snowman|madman|bog(?:e|ey|ie)man|(?:^|[\s-])man)$/i.test(n)) return n.slice(0, -2) + "en";
  if (/(?:wol|el|thie|dwar)f$/i.test(n)) return n.slice(0, -1) + "ves";
  if (/[^aeiou]y$/i.test(n)) return n.slice(0, -1) + "ies";
  if (/(?:s|x|z|ch|sh)$/i.test(n)) return n + "es";
  return n + "s";
}
const LEVEL_TIPS = {
  L: "L = the monster level: the average hero level, locked when the Devil's Die is rolled and kept until the clock strikes.",
  H: "H = half of L, rounded up. Notes use it for dice and bonuses: H d8 means that many d8.",
  T: "Tier follows L: T1 = L 1-4, T2 = L 5-10, T3 = L 11-20."
};
const lockTip = n => `Monsters are built for the average hero level (${n}) until the round ends.`;
// This round's encounter for a monster's lair is built: its Devil's Die door is marked built, or a group is inside the lair with
// an encounter placed (the visit is open). The panel then offers no second "Build encounter here".
function encounterBuilt(m) {
  const ex = state.expedition, room = (catalog.maps || []).find(x => m.lair && x.note === m.lair);
  if (ex && (ex.dest || []).some(x => x.monster === m.name && x.built)) return true;
  return !!room && !!((state.visits || {})[room.name] || {}).open && SheetRoles.heroes(state.sheets).some(s => s.room === room.url);
}
// the Devil's Die buttons show unless the campaign's campaign.json switches the die off (client/campaign-features.js)
const dieOn = () => typeof CampaignFeatures !== "object" || CampaignFeatures.on(catalog, "devilsDie");
function renderMonster() {
  if (!monster || $("#mpanel").hidden) return;
  const m = monster, who = m.name, u = m.villain, c = state.campaign || {};
  const s = monsterStats(m, monsterLevel()), S = Scaling.sign, L = s.pack ? s.L : monsterLevel();
  const r = (expr, label, txt) => `<button class="r" data-expr="${expr}" data-label="${esc(who + ": " + label)}" title="${esc("Roll " + label + ": " + expr)}">${txt || expr}</button>`;
  const heroes = SheetRoles.heroes(state.sheets).length, ex = state.expedition, dest = ex && !u && dieOn() && ex.dest.find(x => x.monster === who && !x.built);
  const built = !u && encounterBuilt(m);
  const lvl = c.lockL ? `<b>L ${L}</b> <span class="lock" title="${esc(lockTip(L))}">locked for this round</span>` :
    heroes ? `Scaled to the average hero level: <b>L ${L}</b>` : `<b>L 1</b> (no heroes yet)`;
  if (m.brew && typeof CreatureProfileView === "object") monsterMd = (CreatureProfileView.brew(m.brew) || {}).note || "";
  let html = `
  <div class="mp-head">
    ${m.token ? `<img src="${esc((typeof ContentKey === "object" ? ContentKey.src(m.token) : m.token))}" alt="">` : ""}<div><h2>${esc(who)}</h2>
    <small>${s.pack ? `Level <b>${L}</b>: the average of the heroes in this room${c.lockL ? " (campaign level locked)" : ""}` : `<span title="${esc(LEVEL_TIPS.L)}">${lvl}</span> · <span title="${esc(LEVEL_TIPS.H)}">H ${s.H}</span> · <span title="${esc(LEVEL_TIPS.T)}">Tier T${s.T}</span>`}</small></div>
    <button id="mClose" type="button" aria-label="Close the monster card" title="Close">✕</button>
  </div>
  <div class="mp-tools">
    <button id="mPlace">Place one (hidden)</button>
    ${m.brew && m.collection ? `How many: <select id="mCount" aria-label="How many monsters">${Array.from({ length: 12 }, (_, i) => `<option ${i + 1 === brewCount ? "selected" : ""}>${i + 1}</option>`).join("")}</select>
      <button id="mEncBrew" class="enc">Build encounter here</button>` : ""}
    ${m.brew ? `<small>${m.collection ? "Homebrew: " + esc(m.collection.id) + " " + esc(m.collection.version) + ", by " + esc(m.collection.author) : ""}</small>` : u ? `<button id="mEnc" class="enc">Place ${esc(who)} here</button>` : dest ?
      `<button id="mEncDie" class="enc">Build from the Devil's Die: ${dest.groups.map(g => g.d4).join(" + ")} = ${dest.groups.reduce((a, g) => a + g.d4, 0)}</button>` :
      built ? `<small>This round's encounter for this lair is built.</small>` :
      `Groups entering: <select id="mGroups">${[1, 2, 3, 4].map(n => `<option ${n === groupsIn ? "selected" : ""}>${n}</option>`).join("")}</select>
       <button id="mEnc" class="enc">Build encounter here (${groupsIn}d4)</button>`}
  </div>`;
  if (m.brew && typeof HomebrewPictures === "object") html += HomebrewPictures.html({ id: m.brew });
  if (typeof CreatureProfileView === "object") html += CreatureProfileView.scaledHere(m, r);
  if (s.pack) html += CreatureProfileView.panel(s, r);
  else if (u) html += `
  <table class="mp-stats">
    <tr><th>HP</th><td>${s.hp}</td><th>AC</th><td>${s.ac}</td></tr>
    <tr><th>Save DC</th><td>${s.dc}</td><th>His saves</th><td>${r("1d20+" + s.saves, "saving throw", "+" + s.saves)}</td></tr>
    <tr><th>Shadow Claw</th><td>${r("1d20+" + s.atk, "Shadow Claw to hit", "+" + s.atk)} × ${s.claws}/turn</td><th>Damage</th><td>${r(s.claw, "Shadow Claw damage")}</td></tr>
    <tr><th>Night's Grasp</th><td colspan="3">${r(s.grasp, "Night's Grasp (Dex save DC " + s.dc + ")")} ${s.graspSize}-ft circle, recharge ${r("1d6", "Night's Grasp recharge (5-6)", "5-6")}</td></tr>
    <tr><th>Legendary</th><td>${s.legendary} actions</td><th>Resistance</th><td>${s.resist}/day</td></tr>
    <tr><th>Initiative</th><td colspan="3">${r("1d20+" + s.H, "initiative", "+" + s.H)}</td></tr>
  </table>
  <p class="hint">Add his Essence powers from Umbraeth Essence Powers (damage = H dice, DC = his Save DC).</p>`;
  else {
    const prof = profCache[m.name];
    html += `
  <p class="hint">Each group that enters rolls 1d4 ${esc(plural(who))}; matching doors add up. Every one has these full stats (no discount for small groups).</p>
  <table class="mp-stats">
    <tr><th>HP</th><td>${s.hp}</td><th>AC</th><td>${s.ac}</td></tr>
    <tr><th>Attack</th><td>${r("1d20+" + s.atk, "attack", "+" + s.atk)} × ${s.attacks}/action</td><th>Damage</th><td>${r(s.dmg, "damage")}</td></tr>
    <tr><th>Save DC</th><td>${s.dc}</td><th>Initiative</th><td>${r("1d20+" + s.init, "initiative", "+" + s.init)}</td></tr>
    <tr><th>Special</th><td>${r(s.special, "special damage")}</td><th>Major / recharge</th><td>${r(s.big, "major special damage")}</td></tr>
    <tr><th>Proficiency</th><td>+${s.pb}</td><th>Passive Perc.</th><td>${s.passive}</td></tr>
  </table>`;
    if (!prof) html += `<p class="hint">${m.profile ? "Loading the level 1-20 profile..." : "No level profile for this monster yet: baseline numbers shown."}</p>`;
    else {
      html += `<table class="mp-abil"><tr>${Scaling.ABIL.map(k => `<th>${k.toUpperCase()}</th>`).join("")}</tr>
        <tr>${Scaling.ABIL.map(k => `<td>${s.abil[k]} (${S(Scaling.mod(s.abil[k]))})</td>`).join("")}</tr>
        <tr>${Scaling.ABIL.map(k => `<td>${r("1d20" + S(s.saves[k]), k.toUpperCase() + " save", "save " + S(s.saves[k]))}</td>`).join("")}</tr></table>`;
      if (s.skills.length) html += `<p><b>Skills:</b> ${s.skills.map(k => r("1d20" + S(k.bonus), cap(k.name), cap(k.name) + " " + S(k.bonus))).join(" ")}</p>`;
      const df = s.defenses, list = (l, t) => (df[l] || []).length ? `<p><b>${t}:</b> ${df[l].map(esc).join(", ")}</p>` : "";
      html += list("vulnerabilities", "Vulnerable") + list("resistances", "Resists") + list("damageImmunities", "Immune (damage)") + list("conditionImmunities", "Immune (conditions)");
      html += `<h4>What it can do at L ${L}</h4>` + s.abilities.map(a =>
        `<div class="ab"><b>${esc(a.name)}</b> <span class="kind">${esc(a.kind)}${a.level > 1 ? " · L" + a.level : ""}</span><div>${esc(a.description)}</div></div>`).join("");
      if (s.spells) html += `<h4>Spellcasting (${s.spells.ability.toUpperCase()}, DC ${s.dc}) · ${s.spells.uses} spells per encounter up to level ${s.spells.maxSpellLevel}</h4>
        <p>${s.spells.list.map(x => esc(x.name) + (x.spellLevel ? ` <small>(${x.spellLevel})</small>` : " <small>(cantrip)</small>")).join(", ")}</p>`;
      if (s.next.length) html += `<details><summary>Unlocks at higher levels (${s.next.length})</summary>${s.next.map(a =>
        `<div class="ab dim"><b>L${a.level} ${esc(a.name)}</b> <span class="kind">${esc(a.kind)}</span><div>${esc(a.description)}</div></div>`).join("")}</details>`;
    }
  }
  const enc = lairMd && section(lairMd, "Encounter setup");
  if (enc) html += `<details><summary>Lair encounter setup</summary>${md(enc, { base: monster.lair })}</details>`;
  if (monsterMd) html += `<details><summary>Monster page</summary>${md(monsterMd, { base: monster.note })}</details>`;
  else html += `<p class="hint">Loading the monster page...</p>`;
  $("#mpanel").innerHTML = html;
}
$("#mpanel").addEventListener("click", e => {
  const t = e.target;
  if (t.dataset.expr) return roll(t.dataset.expr, t.dataset.label);
  if (t.id === "mClose") dismissMonsterPanel();
  if (t.id === "mPerson") sendTold({ type: "add", map: viewMap(), person: t.dataset.person, name: "", kind: "npc", url: "", x: 0.5, y: 0.5, hidden: true }); // the server knows who they are
  if (t.id === "mPlace" && monster && monster.brew) sendTold({ type: "add", map: viewMap(), brew: monster.brew, name: monster.name, kind: "monster", url: monster.token, x: 0.5, y: 0.5, hidden: true }); // the server knows its numbers
  else if (t.id === "mPlace" && monster && monster.token) sendTold({ type: "add", map: viewMap(), url: monster.token, name: monster.tokenName || monster.name, kind: monster.villain ? "villain" : "monster", x: 0.5, y: 0.5, hidden: true,
    hpMax: monsterStats(monster, monsterLevel()).hp, size: monster.size || (monster.villain ? 2 : 1) }); // a pack creature its profile calls Large comes down two squares wide
  if (t.id === "mEnc" && monster && !(!monster.villain && encounterBuilt(monster))) buildEncounter(monster.name, groupsIn, true);
  if (t.id === "mEncBrew" && monster && monster.brew) buildHomebrewEncounter(monster);
  if (t.id === "mEncDie" && monster) buildEncounter(monster.name);
});
$("#mpanel").addEventListener("change", e => { if (e.target.id === "mCount") brewCount = Number(e.target.value); if (e.target.id === "mGroups") { groupsIn = Number(e.target.value); renderMonster(); } });

// a homebrew monster has no lair and no groups at a door: the DM says how many
let brewCount = 1;
function buildHomebrewEncounter(m) {
  const here = catalog.maps.find(x => x.url === viewMap()) || {}, room = here.title || here.name || "this room";
  if (!confirm(`Place ${brewCount} × ${m.name} in ${room}? They are placed hidden; the details go to your secret chat.`)) return;
  sendTold({ type: "encounter", brew: m.brew, count: brewCount, map: viewMap() });
}

// fromPanel: the DM picked the group count by hand, so roll fresh d4s instead of using this round's Devil's Die
function buildEncounter(name, groups, fromPanel) {
  const here = catalog.maps.find(m => m.url === viewMap()) || {}, room = here.title || here.name || "this room";
  const ex = state.expedition, dest = ex && !fromPanel && ex.dest.find(x => x.monster === name && !x.built);
  const how = dest ? `this round's rolls (${dest.groups.map(g => "d4 " + g.d4).join(" + ")})` : `${groups || 1}d4 rolled now`;
  if (!confirm(`Build the ${name} encounter in ${room} from ${how}? Monsters are placed hidden; the details go to your secret chat.`)) return false;
  send({ type: "encounter", monster: name, map: viewMap(), groups: groups || 1, fresh: !!fromPanel });
  return true;
}
