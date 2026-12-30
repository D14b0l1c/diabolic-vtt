"use strict";
// Diabolic VTT - creatures with a profile in the campaign pack (content/monster-profiles, engine/creature-profiles.js) on the
// DM's screen. Three parts: the monster panel's statistics for such a creature (panel), the Combat tab's line and attack list
// for one of its tokens (tokenStats), and the fold on the DM's token card (decorate): the level its statistics are kept at,
// temporary hit points, its pools (corruption charges, spell points), its powers with what is used, and its spells.
// Everything here is the DM's: a player's screen is sent no monster list, no profile and nothing of t.stat or t.temp.
(function () {
  const E = () => (typeof CreatureProfiles === "object" ? CreatureProfiles : null);
  const html = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const dm = () => typeof isDM === "function" && isDM();
  const sign = n => (n >= 0 ? "+" : "") + n;
  // The catalog monster a token is: by its name, by the name its tokens carry, or by the creature whose form it is.
  function monsterOf(t) {
    const list = (typeof catalog === "object" && catalog && catalog.monsters) || [], e = E(); if (!t || !e) return null;
    if (t.brew) return ((catalog && catalog.homebrew) || []).find(m => m.brew === t.brew) || { name: t.name, brew: t.brew, pack: true, villain: false, note: null };
    const k = e.key(t.name), form = t.form && t.form.creature ? e.key(t.form.creature) : "";
    return list.find(m => m.pack && (e.key(m.name) === k || (m.tokenName && e.key(m.tokenName) === k) || e.key(m.name) === form)) ||
      list.filter(m => m.pack && k.startsWith(e.key(m.name))).sort((a, b) => b.name.length - a.name.length)[0] || null;
  }
  // The checked profile of a catalog monster, once its file has been read (monsters.js profCache): null until then.
  const checked = new Map();
  // A monster of a homebrew collection, as the server has it ({ profile, note }): asked for once, null until it is here.
  const brewed = new Map();
  function brew(id) {
    if (!brewed.has(id)) {
      brewed.set(id, null);
      fetch("/api/v1/workshop/creatures/" + encodeURIComponent(id), { cache: "no-store", headers: { "X-Connection": connection } }).then(r => r.ok ? r.json() : Promise.reject(Error())).then(c => {
        brewed.set(id, c);
        for (const draw of [typeof renderMonster === "function" && renderMonster, typeof renderMonsterCombat === "function" && renderMonsterCombat, typeof renderTokCard === "function" && renderTokCard]) if (draw) draw();
      }).catch(() => brewed.delete(id)); // asked again when it is next needed
    }
    return brewed.get(id) || null;
  }
  function profileOf(m) {
    const raw = m && m.brew ? (brew(m.brew) || {}).profile : m && m.pack && typeof profCache === "object" ? profCache[m.name] : null, e = E(); if (!raw || !e) return null;
    if (!checked.has(raw)) checked.set(raw, e.check(raw) || null);
    return checked.get(raw);
  }
  // The level a fight in the room on screen would be played at, as the server chooses it (fightLevel).
  function roomLevel() {
    const heroes = typeof SheetRoles === "object" ? SheetRoles.present(state.sheets || []) : [], room = typeof viewMap === "function" ? viewMap() : null;
    const here = heroes.filter(s => (s.room || state.map) === room), average = l => SheetRoles.partyLevel(l);
    return { L: (state.campaign && state.campaign.lockL) || (here.length ? average(here) : heroes.length ? average(heroes) : 1), heroes: (here.length ? here : heroes).length || undefined };
  }
  // A monster of the list at the room's level; a token at its own.
  function listStats(m) { const p = profileOf(m), f = roomLevel(); return p ? E().stats(p, f.L, { heroes: f.heroes }) : null; }
  // The tag of the form a token is in (a token put down in a form it never changed carries no t.form).
  function formOf(t) {
    const forms = (typeof catalog === "object" && catalog && catalog.forms) || [], who = typeof FormRegionsUI === "object" && forms.length ? FormRegionsUI.identify(t, forms) : null;
    if (who && who.form) return who.form.tag;
    const n = String(t.name || "").toLowerCase(); // else by its name ("Corrupted Elf - Fire Form")
    for (const c of forms) for (const f of c.forms) if (n === (c.creature + " - " + f.name).toLowerCase()) return f.tag;
    return undefined;
  }
  function tokenStats(t) { const p = (t && t.scaled && typeof ScalingPanel === "object" && ScalingPanel.profile(t)) || profileOf(monsterOf(t)); return p ? E().tokenStats(t, p, roomLevel().L, formOf(t)) : null; }
  const attackText = a => `${a.name}: ${a.kind} ${a.kind === "ranged" ? "range " + a.range : "reach " + a.reach} ft., ${sign(a.bonus)} to hit, ${a.damageText || "no dice at this level"}${a.damageType ? " " + a.damageType : ""}${a.extraType ? " (the added part is " + a.extraType + ")" : ""}`;
  const powerLine = w => [w.kind + (w.level > 1 ? ", level " + w.level : ""), w.recharge ? `recharge ${w.recharge === 6 ? "6" : w.recharge + "-6"}` : w.uses ? `${w.uses} per ${w.per}` : "", w.cost ? Object.entries(w.cost).map(([n, c]) => `costs ${c} of ${n}`).join(", ") : "",
    w.range || "", w.attack ? "attack " + sign(w.bonus) : "", w.save ? `${w.save.toUpperCase()} save DC ${w.dc}${w.onSave === "half" ? " (half on a success)" : ""}` : "",
    w.damageText ? w.damageText + (w.damageType ? " " + w.damageType : "") : ""].filter(Boolean).join(" · ");
  // The monster panel's statistics. r(expr, label, text): the panel's own roll button.
  function panel(s, r) {
    if (s.loading) return `<p class="hint">This creature's profile is still loading. If it stays away, the server left its file out: see the server log.</p>`;
    const saves = Object.entries(s.saves || {}), values = Object.entries(s.values || {}), d = s.defenses || {};
    const list = (k, title) => (d[k] || []).length ? `<p><b>${title}:</b> ${d[k].map(html).join(", ")}</p>` : "";
    const power = (w, dim) => `<div class="ab${dim ? " dim" : ""}"><b>${html(w.name)}</b> <span class="kind">${html(powerLine(w))}</span><div>${html(w.text || "")}${w.counter ? " <i>" + html(w.counter) + "</i>" : ""}</div></div>`;
    return `
  <p class="hint">${html(s.type || "")}${s.speed ? " · speed " + html(s.speed) : ""}${s.senses ? " · " + html(s.senses) : ""}${/\.$/.test(s.senses || s.speed || s.type || "") ? "" : "."} These numbers are the campaign's own, for level ${s.L}${s.hpByHeroes ? " and the heroes in this room" : ""}; a token keeps the level of the fight it started in.</p>
  <table class="mp-stats">
    <tr><th>HP</th><td>${s.hp}${s.hpByHeroes ? " <small>(" + Object.entries(s.hpByHeroes).map(([n, v]) => v + " for " + n).join(", ") + " heroes)</small>" : ""}</td><th>AC</th><td>${s.ac}</td></tr>
    <tr><th>Attack</th><td>${r("1d20" + sign(s.atk), "attack", sign(s.atk))} × ${s.attacks}/action</td><th>Save DC</th><td>${s.dc ?? "—"}</td></tr>
    <tr><th>Proficiency</th><td>${s.pb === undefined ? "—" : sign(s.pb)}</td><th>Initiative</th><td>${s.init === null ? "—" : r("1d20" + sign(s.init), "initiative", sign(s.init))}</td></tr>
    ${s.legendaryActions !== undefined ? `<tr><th>Legendary actions</th><td>${s.legendaryActions}</td><th>Legendary Resistance</th><td>${s.legendaryResistance ?? "—"}</td></tr>` : ""}
  </table>
  ${s.abilities ? `<table class="mp-abil"><tr>${E().ABIL.map(k => `<th>${k.toUpperCase()}</th>`).join("")}</tr><tr>${E().ABIL.map(k => `<td>${s.abilities[k]} (${sign(E().mod(s.abilities[k]))})</td>`).join("")}</tr></table>` : ""}
  ${saves.length ? `<p><b>Saving throws:</b> ${saves.map(([k, v]) => r("1d20" + sign(v), k.toUpperCase() + " save", k.toUpperCase() + " " + sign(v))).join(" ")}</p>` : ""}
  ${list("vulnerabilities", "Vulnerable")}${list("resistances", "Resists")}${list("damageImmunities", "Immune (damage)")}${list("conditionImmunities", "Immune (conditions)")}
  ${values.length ? `<p>${values.map(([k, v]) => `<b>${html(k)}:</b> ${html(v)}`).join(" · ")}</p>` : ""}
  ${Object.keys(s.pools).length ? `<p>${Object.entries(s.pools).map(([n, v]) => `<b>${html(n)}:</b> ${v.start}${v.max !== v.start ? " (up to " + v.max + ")" : ""}`).join(" · ")}</p>` : ""}
  <h4>Attacks</h4>${s.attackList.map(a => `<div class="ab"><b>${html(a.name)}</b> <span class="kind">${html(attackText(a).slice(a.name.length + 2))}</span>
    <div>${r("1d20" + sign(a.bonus), a.name + " to hit", "to hit " + sign(a.bonus))} ${a.expr ? r(a.expr, a.name + " damage", a.damageText) : ""}${a.note ? " " + html(a.note) : ""}</div></div>`).join("")}
  <h4>What it can do at level ${s.L}</h4>${s.powers.map(w => power(w)).join("")}
  ${s.locked.length ? `<details><summary>Unlocks at higher levels (${s.locked.length})</summary>${s.locked.map(w => power(w, true)).join("")}</details>` : ""}
  ${(s.notes || []).length ? `<details><summary>Reminders</summary><ul>${s.notes.map(n => `<li>${html(n)}</li>`).join("")}</ul></details>` : ""}`;
  }
  // Creatures of this monster on the map on screen that fight with scaled numbers: each set of numbers once, with its rolls. The panel's own are the
  // monster's as it is written.
  function scaledHere(m, r) {
    // (a monster without a profile of the campaign's own is known by its name on the map: "Banshee", "Banshee 2")
    const own = [m.name, m.tokenName].filter(Boolean), is = t => !t.brew && !m.brew && own.includes(String(t.name).replace(/ \d+$/, ""));
    const sets = new Map(), map = typeof viewMap === "function" ? viewMap() : null;
    for (const t of state.tokens || []) { if (t.map !== map || !t.scaled || !((monsterOf(t) || {}).name === m.name || is(t))) continue; const s = tokenStats(t); if (!s) continue;
      const hp = t.hpMax, ac = t.ac ?? s.ac, key = JSON.stringify([hp, ac, s.dc, s.attacks, s.attackList]), had = sets.get(key); // (the DM may have changed one of them, or it is in another form)
      if (had) had.names.push(t.name); else sets.set(key, { s, names: [t.name], hp, ac }); }
    return [...sets.values()].map(({ s, names, hp, ac }) => `<div class="ab mp-scaled"><b>On this map, scaled: ${html(names.join(", "))}</b> <span class="kind">${html(hp)} HP · AC ${html(ac)}${s.dc ? " · save DC " + s.dc : ""} · ${s.attacks}/action</span>${s.attackList.map(a => `<div>${html(a.name)}: ${r("1d20" + sign(a.bonus), a.name + " to hit", "to hit " + sign(a.bonus))} ${a.expr ? r(a.expr, a.name + " damage", a.damageText) : ""}</div>`).join("")}</div>`).join("");
  }
  // Damage typed on the token card: temporary hit points take it first. Answers what they took (and tells the server).
  function absorb(t, n) {
    const had = Number(t.temp) > 0 ? t.temp : 0, taken = Math.min(had, Math.max(0, n));
    if (taken) send({ type: "monsterTrack", tokenId: t.id, temp: had - taken });
    return taken;
  }
  // The DM's token card: temporary hit points for any monster token; level, pools, powers and spells for one with a profile.
  const folds = {};
  function decorate(card, t) {
    if (!card || !t || !dm() || t.sheetId || !["monster", "villain"].includes(t.kind)) return;
    const s = tokenStats(t), st = t.stat || null, el = document.createElement("div"); el.className = "tc-profile";
    let out = `<label class="tc-row">Temporary HP <input type="number" min="0" max="999" data-prof="temp" value="${Number(t.temp) > 0 ? t.temp : ""}" placeholder="0" aria-label="Temporary hit points"></label>`;
    if (s) {
      const used = (st && st.used) || {}, left = (st && st.pools) || {};
      out += `<p class="tc-row tc-prof-level">${st ? `Level ${s.L} statistics, kept for this creature` : `No fight yet: level ${s.L} if it started now`} · AC ${st ? html(t.ac) : s.ac} · attack ${sign(s.atk)} · DC ${s.dc ?? "—"}${s.resistance ? " · resists " + html(s.resistance) : ""}</p>
        <div class="tc-row"><label>Level <input type="number" min="1" max="20" data-prof="level" value="${s.L}" aria-label="Level of its statistics"></label><button class="mini" type="button" data-prof="lock">${st ? "Choose again" : "Set now"}</button></div>`;
      for (const [n, v] of Object.entries(s.pools)) out += `<div class="tc-row tc-prof-pool"><span>${html(n)}: <b>${st ? left[n] ?? 0 : v.start}</b> of ${v.max}</span>${st ? ` <button class="mini" type="button" data-prof="pool" data-name="${html(n)}" data-to="${Math.max(0, (left[n] ?? 0) - 1)}" aria-label="One less ${html(n)}">−</button><button class="mini" type="button" data-prof="pool" data-name="${html(n)}" data-to="${Math.min(v.max, (left[n] ?? 0) + 1)}" aria-label="One more ${html(n)}">+</button>` : ""}</div>`;
      if (s.choosing) out += `<label class="tc-row">Influence (the DM chooses) <select data-prof="influence" aria-label="Influence"><option value="">Choose</option>${(s.influences || []).map(x => `<option value="${html(x)}">${html(x)}</option>`).join("")}</select></label>`;
      const active = s.powers.filter(w => w.name !== "Multiattack");
      out += `<details class="tc-prof-fold" data-fold="powers"><summary>Powers${Object.keys(used).length ? ": " + Object.entries(used).map(([n, c]) => html(n) + (c > 1 ? " ×" + c : "")).join(", ") + " used" : ""}</summary>
        ${active.map(w => `<div class="tc-prof-power"><b>${html(w.name)}</b> <small>${html(powerLine(w))}</small>${used[w.name] ? ` <em>used${used[w.name] > 1 ? " ×" + used[w.name] : ""}</em>` : ""}
          <div>${html(w.text || "")}</div>${w.kind !== "passive" || w.uses ? `<button class="mini" type="button" data-prof="use" data-name="${html(w.name)}">Use</button>` : ""}${used[w.name] ? `<button class="mini" type="button" data-prof="undo" data-name="${html(w.name)}">Take back</button>` : ""}</div>`).join("")}</details>`;
      if (s.spells) out += `<details class="tc-prof-fold" data-fold="spells"><summary>Spells: attack ${sign(s.spells.attack)}, save DC ${s.spells.dc}, up to level ${s.spells.maxSpellLevel}${s.spells.cap !== undefined ? ", damage cap " + s.spells.cap : ""}</summary>
        ${s.spells.list.map(x => `<div class="tc-prof-power"><b>${html(x.name)}</b> <small>${x.spellLevel === undefined ? "level not given" : x.spellLevel ? "level " + x.spellLevel + ", " + s.spells.costs[x.spellLevel] + " points" : "cantrip"}${x.note ? " · " + html(x.note) : ""}</small>
          <button class="mini" type="button" data-prof="cast" data-name="${html(x.name)}"${x.spellLevel === undefined ? ' data-ask="1"' : ""}>Cast</button></div>`).join("")}</details>`;
    }
    el.innerHTML = out; card.appendChild(el); if (typeof ScalingPanel === "object") ScalingPanel.card(el, t);
    for (const f of el.querySelectorAll("details[data-fold]")) { const k = t.id + ":" + f.dataset.fold; f.open = !!folds[k]; f.addEventListener("toggle", () => { folds[k] = f.open; }); }
    el.addEventListener("change", e => {
      const d = e.target.dataset.prof;
      if (d === "temp") sendTold({ type: "monsterTrack", tokenId: t.id, temp: Math.max(0, Math.floor(Number(e.target.value)) || 0) });
      if (d === "influence" && e.target.value) sendTold({ type: "monsterTrack", tokenId: t.id, influence: e.target.value });
    });
    el.addEventListener("click", e => {
      const b = e.target.closest("button[data-prof]"); if (!b) return;
      const d = b.dataset.prof, name = b.dataset.name;
      if (d === "lock") sendTold({ type: "monsterLevel", map: t.map, tokenId: t.id, level: Math.min(20, Math.max(1, Math.floor(Number(el.querySelector('[data-prof="level"]').value)) || 1)) });
      if (d === "pool") sendTold({ type: "monsterTrack", tokenId: t.id, pools: { [name]: Number(b.dataset.to) } });
      if (d === "use" || d === "undo") sendTold({ type: "monsterPower", tokenId: t.id, power: name, ...(d === "undo" ? { undo: true } : {}) });
      if (d === "cast") {
        const lv = b.dataset.ask ? Number(prompt("Spell level of " + name + " (0 for a cantrip)?", "1")) : undefined;
        if (b.dataset.ask && !Number.isInteger(lv)) return;
        sendTold({ type: "monsterPower", tokenId: t.id, spell: name, ...(b.dataset.ask ? { spellLevel: lv } : {}) });
      }
    });
  }
  globalThis.CreatureProfileView = { brew, monsterOf, profileOf, listStats, tokenStats, roomLevel, attackText, powerLine, panel, scaledHere, absorb, decorate };
})();
