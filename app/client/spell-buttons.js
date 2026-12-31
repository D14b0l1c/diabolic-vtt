// Diabolic VTT - the Spells block under My hero: the spell slots that are left and one row of buttons for each spell the hero
// has ready. What can be cast comes from the builder's engine (Builder.spellsOf, engine/hero-spells.js). Cast spends the slot on
// the server (castSpell) and marks the turn helper; the dice are ordinary rolls. A hero made with the guided builder and a
// quick-made hero have the same block; a sheet without spells, or a quick-made hero from before this, has none.
const SpellButtons = (() => {
  const ways = new Map(), open = new Set(); // chosen way and opened texts, by hero and spell: kept while the panel is drawn again
  let asked = false, failed = false;
  const key = (s, spell) => s.id + "|" + spell.classId + "|" + spell.id;
  const ready = s => {
    if (typeof Builder !== "object" || !Builder.spellsOf || !(s.casting || (s.build && s.spellAbil))) return null;
    const has = Builder.spellsOf(s);
    if (!has && !asked) { asked = true; Builder.load().then(() => renderMyHero()).catch(() => { failed = true; asked = false; }); }
    return has;
  };
  // an attack row of the Fight block that a spell row says better: the cantrip of a quick-made hero's starting kit
  const covers = (s, row) => { const has = s.casting && ready(s), name = String(row.name || "").replace(/ \(spell\)$/i, ""); return !!has && has.spells.some(x => x.level === 0 && x.name === name && x.ways[0].roll); };
  const wayOf = (s, spell) => { const now = ways.get(key(s, spell)), can = spell.ways.filter(w => w.left === null || w.left > 0); return can.find(w => w.way === now) || can[0] || spell.ways[0]; };
  const save = spell => HeroCues.saveText(spell.save);
  const inAttacks = (s, spell) => !!s.build && spell.level === 0 && (s.attacks || []).some(a => a.name === spell.name); // a built sheet's cantrip is under Fight already

  function row(s, spell) {
    const k = key(s, spell), w = wayOf(s, spell), none = w.left !== null && w.left <= 0, cantripHit = spell.level === 0 && spell.attack !== undefined;
    const tags = [spell.by ? "by " + spell.by : "", spell.timeText, spell.range, spell.concentration ? "concentration" : ""].filter(Boolean).join(" · "), id = `data-spell-id="${esc(spell.id)}" data-spell-class="${esc(spell.classId)}"`;
    const pay = spell.ways.length > 1 ? `<select ${id} data-spell-way aria-label="Cast ${esc(spell.name)} with">${spell.ways.map(x => `<option value="${esc(x.way)}"${x === w ? " selected" : ""}${x.left !== null && x.left <= 0 ? " disabled" : ""}>${esc(x.label)}${x.left !== null ? ` (${esc(x.left)} left)` : ""}</option>`).join("")}</select>` : "";
    const roll = w.roll ? `${w.roll.heal ? "Heal" : "Roll"} ${w.roll.dice} ${w.roll.heal ? "" : w.roll.type}${w.roll.each ? ` (each of ${w.roll.each})` : ""}`.trim() : "";
    return `<div class="mh-spell"><b>${esc(spell.name)} <small>${esc(tags)}</small></b>${spell.save && w.roll ? `<small>The target rolls a ${esc(save(spell))}.</small>` : ""}${pay}
      <div class="mh-cast">${cantripHit || (w.roll && w.roll.heal && typeof HealAsk === "object") ? "" : `<button type="button" ${id} data-spell-do="cast"${none ? " disabled" : ""}>${none ? "No slots left" : w.way === "ritual" ? "Cast as a ritual (10 minutes longer)" : "Cast"}</button>`}${
        spell.attack !== undefined ? `<button type="button" ${id} data-spell-do="attack">Attack ${sg(spell.attack)}</button>` : ""}${roll ? `<button type="button" ${id} data-spell-do="roll">${esc(roll)}</button>` : ""}
      <button type="button" class="mini" ${id} data-spell-do="text" aria-expanded="${open.has(k)}">${open.has(k) ? "Hide" : "What does it do?"}</button></div>
      ${open.has(k) ? `<div class="mh-spell-text">${Builder.spellText(spell.id).map(p => `<p>${esc(p)}</p>`).join("") || "<p>No description.</p>"}</div>` : ""}</div>`;
  }
  function html(s) {
    const has = ready(s);
    if (!has) return failed && s.casting ? `<h3>Spells</h3><p class="hint">The spells could not be loaded. Check the connection and open the page again.</p>` : "";
    const list = has.spells.filter(x => !inAttacks(s, x));
    if (!list.length && !has.counters.length && !has.open) return "";
    const pips = t => (t.max <= 12 ? `<span class="trk-pips" aria-hidden="true">${Array.from({ length: t.max }, (_, i) => `<i class="pip${i < t.max - t.used ? " ok" : ""}"></i>`).join("")}</span>` : "");
    const levels = [...new Set(list.map(x => x.level))];
    return `<h3>Spells</h3>${has.counters.filter(t => t.group !== "spell").map(t => `<div class="mh-slots"><b>${esc(t.name)}:</b> ${esc(t.max - t.used)} of ${esc(t.max)} left ${pips(t)}</div>`).join("")}
      <p class="hint">A spell slot is magic you spend. Cantrips need none. ${has.counters.some(t => t.group === "pact") ? "Pact slots come back after a short or long rest." : "Slots come back after a long rest."}</p>
      ${has.open ? `<p class="hint"><b>You can still choose ${esc(has.open)} ${has.open === 1 ? "spell" : "spells"}:</b> My hero sheet, then Spells.</p>` : ""}
      ${levels.map(n => `<h4>${n === 0 ? "Cantrips" : "Level " + n + " spells"}</h4>` + list.filter(x => x.level === n).map(x => row(s, x)).join("")).join("")}`;
  }
  // a click on one of the buttons above; true when it was one
  function click(b, s) {
    const d = b.dataset, act = d.spellDo; if (!act) return false;
    const has = ready(s), spell = has && has.spells.find(x => x.id === d.spellId && x.classId === d.spellClass); if (!spell) return true;
    const w = wayOf(s, spell), k = key(s, spell);
    if (act === "text") { if (open.has(k)) open.delete(k); else open.add(k); renderMyHero(); }
    if (act === "cast") { b.disabled = true; sendTold({ type: "castSpell", id: s.id, spell: spell.id, classId: spell.classId, way: w.way, connection }).then(async r => { if (r.ok && r.status === 200) { const said = await r.json(); if (said.message) toast(said.message, "bad"); } else if (r.ok) toast(`You cast ${spell.name}!`, "good"); }).finally(() => { b.disabled = false; }); }
    // a spell of level 1 or more was marked when it was cast: its dice do not take the action a second time (turn: false)
    const turn = spell.level > 0 ? { turn: false } : {};
    if (act === "attack") { const target = attackTarget(s), adv = mhAdv; mhAdv = ""; send({ type: "roll", expr: "1d20" + sg(spell.attack), adv, label: `${s.name}: ${spell.name} to hit`, ...(target ? { targetId: target } : {}), ...turn }); renderMyHero(); }
    // a healing spell: who to heal is asked, and the server casts it as the hero's map card does (slot, turn, hit points)
    if (act === "roll" && w.roll && w.roll.heal && typeof HealAsk === "object") { HealAsk.open(s, { spell: spell.id, way: w.way }); return true; }
    if (act === "roll" && w.roll) { const crit = mhCrit && spell.attack !== undefined; if (crit) mhCrit = false;
      send({ type: "roll", expr: w.roll.dice, label: `${s.name}: ${spell.name} ${w.roll.heal ? "healing" : "damage"}${spell.level === 0 && spell.save ? ` (${w.roll.type}; ${save(spell)})` : ""}`, ...(crit ? { crit: true } : {}), ...turn }); if (crit) renderMyHero(); }
    return true;
  }
  function pick(t, s) { const d = t.dataset || {}; if (d.spellWay === undefined) return false; ways.set(s.id + "|" + d.spellClass + "|" + d.spellId, t.value); t.blur(); renderMyHero(); return true; }
  return { html, click, pick, covers };
})();
