// Diabolic VTT - the form for a monster's scaling and for how many of it come (docs/monster-scaling.md). The Monster Builder's Scaling tab
// (monster-builder.js) and the DM's panel in a game (scaling-panel.js) both show it. Checking and previews are engine/monster-scaling.js and
// engine/encounter-spawn.js, the code the server uses. Its boxes have no name, so the form around it never reads them. No inline style or handler.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/monster-scaling.js"), require("../engine/encounter-spawn.js"), require("../engine/creature-profiles.js"));
  else root.ScalingForm = factory(root.MonsterScaling, root.EncounterSpawn, root.CreatureProfiles);
})(typeof globalThis === "object" ? globalThis : this, function (M, Spawn, Profiles) {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const PLAIN = ["maxHp", "armorClass", "attackBonus", "damageDice", "damageModifier", "saveDc", "multiattack", "legendaryActions", "legendaryResistances", "regeneration"], ABIL = ["str", "dex", "con", "int", "wis", "cha"], MOVES = ["walk", "fly", "climb", "swim", "burrow"];
  const POWER = [["saveDc", "Save DC"], ["damageDice", "Dice"], ["damageModifier", "Added number"], ["uses", "Uses"], ["recharge", "Recharge from"]];
  const FIRST = ["maxHp", "armorClass", "attackBonus", "damageDice", "damageModifier", "saveDc"]; // what a new one lets change
  const fresh = (method = "level") => ({ schemaVersion: M.SCHEMA, enabled: true, method, minimumLevel: 1, maximumLevel: 20, missingValuePolicy: "inheritBase", scalableProperties: [...FIRST], levels: {} });
  const copy = v => JSON.parse(JSON.stringify(v)), sign = n => (n >= 0 ? "+" : "") + n;

  // ---------- reading and writing one value ----------
  // What is typed becomes a value: empty is none, "original" is null, dice are "2d6", anything else a number. What cannot be read stays as it is,
  // so that the check can say what is wrong with it.
  function parse(field, text) {
    const t = String(text).trim(); if (!t) return undefined; if (/^original$/i.test(t)) return null; if (/^(true|false)$/.test(t)) return t === "true";
    if (field === "damageDice") { const m = /^(\d{1,3})\s*d\s*(\d{1,3})$/i.exec(t); return m ? { count: Number(m[1]), sides: Number(m[2]) } : t; }
    return /^[+-]?\d+$/.test(t) ? Number(t) : t;
  }
  // A share of what a monster or a difficulty has: "130" or "130%" is 1.3. How many may come for each hero: "1.5" or "1,5"; empty or 0 is no limit.
  // Something else is refused in words, and nothing is kept.
  function share(text) { const m = /^(\d{1,4})\s*%?$/.exec(String(text).trim()), n = m ? Number(m[1]) / 100 : 0; if (n >= 0.25 && n <= 4) return n; throw Error("This is a whole number from 25 to 400 percent, like 130."); }
  function perHero(text) {
    const t = String(text).trim().replace(",", "."), n = t === "" ? 0 : /^\d{1,2}(\.\d{1,2})?$/.test(t) ? Number(t) : NaN; if (n === 0 || (n >= 0.25 && n <= 10)) return n;
    throw Error("This is how many may come for each hero, from 0.25 to 10, like 1.5. Leave it empty for no limit.");
  }
  const shown = v => v === undefined ? "" : v === null ? "original" : typeof v === "object" ? v.count + "d" + v.sides : String(v);
  const read = (row, path) => path.reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), row);
  function write(row, path, v) { // an object that is left empty goes
    const [k, ...rest] = path; if (!rest.length) { if (v === undefined) delete row[k]; else row[k] = v; return; }
    if (!row[k] || typeof row[k] !== "object") row[k] = {}; write(row[k], rest, v); if (!Object.keys(row[k]).length) delete row[k];
  }
  // The last filled level goes on until the next, so a band such as "5-9" says the same as "5".
  const plainLevels = s => ({ ...s, levels: Object.fromEntries(Object.entries(s.levels || {}).map(([k, v]) => [k.split("-")[0], v])) });

  // ---------- drawing ----------
  const box = (path, label, row, hint) => `<label>${esc(label)} <input data-path="${esc(path.join("/"))}" value="${esc(shown(read(row, path)))}" placeholder="${esc(hint ?? "")}" size="6" maxlength="12" autocomplete="off"></label>`;
  function fields(scaling, base, level, now) {
    const row = scaling.levels[level] || {}, on = k => scaling.scalableProperties.includes(k), ids = M.actionIds(base), out = [], hint = { maxHp: now.maxHp, armorClass: now.armorClass, attackBonus: now.attackBonus, saveDc: now.saveDc, multiattack: now.multiattack, legendaryActions: now.legendaryActions, legendaryResistances: now.legendaryResistances, regeneration: now.regeneration };
    const attack = [["attackBonus", "To hit"], ["damageDice", "Dice"], ["damageModifier", "Added number"]].filter(([k]) => on(k)), several = ids.attacks.length > 1;
    const plain = PLAIN.filter(k => on(k) && (!["attackBonus", "damageDice", "damageModifier"].includes(k) || several || read(row, [k]) !== undefined));
    if (plain.length) out.push(`<div class="sc-row">${plain.map(k => box([k], M.PROPERTIES[k] + (["attackBonus", "damageDice", "damageModifier"].includes(k) ? ", all attacks" : ""), row, hint[k])).join("")}</div>`);
    if (attack.length) for (const a of ids.attacks) { const s = now.attacks.find(x => x.id === a.id) || {}, d = s.damage && M.readDamage(s.damage) || null, h = { attackBonus: s.attackBonus, damageDice: d && d.count ? d.count + "d" + d.sides : "", damageModifier: d ? d.modifier : "" };
      out.push(`<fieldset class="sc-row"><legend>${esc(a.name)}</legend>${attack.map(([k, l]) => box(["attacks", a.id, k], l, row, h[k])).join("")}</fieldset>`); }
    if (on("abilityScores") && now.abilities) out.push(`<fieldset class="sc-row"><legend>Ability scores</legend>${ABIL.map(k => box(["abilityScores", k], k.toUpperCase(), row, now.abilities[k])).join("")}</fieldset>`);
    if (on("movementSpeed")) out.push(`<fieldset class="sc-row"><legend>Speed in feet (now ${esc(now.speed || "30 ft.")})</legend>${MOVES.map(k => box(["movementSpeed", k], k[0].toUpperCase() + k.slice(1), row)).join("")}</fieldset>`);
    if (on("spellcasting")) out.push(`<fieldset class="sc-row"><legend>Spellcasting</legend>${box(["spellcasting", "saveDc"], "Spell save DC", row)}${box(["spellcasting", "attackBonus"], "Spell attack", row)}${base.spellcasting ? box(["spellcasting", "maxSpellLevel"], "Highest spell level", row) : Array.from({ length: 9 }, (_, i) => box(["spellcasting", "slots", String(i + 1)], "Slots, level " + (i + 1), row)).join("")}</fieldset>`);
    if (on("specialAbilities") && ids.powers.length) out.push(`<details class="sc-powers"${row.specialAbilities ? " open" : ""}><summary>Special abilities (${ids.powers.length})</summary>${ids.powers.map(w => { const has = read(row, ["specialAbilities", w.id, "unlocked"]);
      return `<fieldset class="sc-row"><legend>${esc(w.name)}</legend>${POWER.map(([k, l]) => box(["specialAbilities", w.id, k], l, row)).join("")}<label>It has this <select data-path="${esc("specialAbilities/" + w.id + "/unlocked")}">${[["", "no change"], ["true", "yes"], ["false", "no"]].map(([v, t]) => `<option value="${v}"${String(has ?? "") === v ? " selected" : ""}>${t}</option>`).join("")}</select></label></fieldset>`; }).join("")}</details>`);
    return out.join("") || `<p class="hint">Tick what may change first.</p>`;
  }
  const cell = (was, now) => { const a = String(was ?? "–") || "–", b = String(now ?? "–") || "–"; return a === b ? `<td>${esc(b)}</td>` : `<td><b>${esc(b)}</b><small> was ${esc(a)}</small></td>`; };
  // Levels 1 to 20 at a glance: what the monster has, and what it had. rows: [{ level, original, scaled }] as summaries or as the server's preview says it
  const table = (rows, at) => `<div class="sc-table"><table><caption>Levels 1 to 20. Bold: changed.</caption><thead><tr><th scope="col">Level</th><th scope="col">HP</th><th scope="col">AC</th><th scope="col">To hit</th><th scope="col">Damage</th><th scope="col">Save DC</th><th scope="col">Attacks</th></tr></thead><tbody>${rows.map(({ level, original: o, scaled: s }) => {
    const hit = x => x.attackBonus === null || x.attackBonus === undefined ? "–" : sign(x.attackBonus), hurt = x => x.damage ?? ((x.attacks[0] || {}).damage || "–");
    return `<tr${level === at ? ' aria-current="true"' : ""}><th scope="row">${level}</th>${cell(o.maxHp, s.maxHp)}${cell(o.armorClass, s.armorClass)}${cell(hit(o), hit(s))}${cell(hurt(o), hurt(s))}${cell(o.saveDc, s.saveDc)}${cell(o.multiattack, s.multiattack)}</tr>`; }).join("")}</tbody></table></div>`;

  // Shows the form in el. options: { base(): the checked profile or null, scaling, heroes, title, onChange(scaling or null, ok) }. Answers { value() }.
  function mount(el, options) {
    let scaling = options.scaling ? plainLevels(copy(options.scaling)) : null, level = options.level || 1, before, told = "", asked = { challenge: "", meets: "" };
    const base = () => options.base(), heroes = options.heroes || 4;
    const checked = b => scaling ? M.validate(scaling, b) : { scaling: null, findings: [] };
    const usable = s => (s && s.enabled && s.method !== "fixed" ? s : null);
    const at = (b, s, L) => M.summary(M.resolve(b, { level: L, heroes, count: s && s.method === "budget" ? heroes : 0, scaling: usable(s) }).profile, L, heroes);
    const change = () => { const b = base(), r = b ? checked(b) : { findings: [] }; if (options.onChange) options.onChange(scaling ? copy(scaling) : null, !r.findings.some(f => f.severity === "error")); };
    const q = s => el.querySelector(s);
    function refresh() { // what follows from the values: never the boxes themselves, since somebody is typing in one
      const b = base(); if (!b || !scaling) return; const r = checked(b), bad = r.findings.filter(f => f.severity === "error");
      for (const c of el.querySelectorAll("[data-level]")) c.classList.toggle("filled", !!scaling.levels[c.dataset.level]);
      for (const i of el.querySelectorAll("[data-path]")) i.toggleAttribute("aria-invalid", bad.some(f => f.path === "/levels/" + level + "/" + i.dataset.path || f.path.startsWith("/levels/" + level + "/" + i.dataset.path + "/")));
      const out = q("[data-sc=out]"); if (!out) return;
      out.innerHTML = bad.length ? `<ul class="bad">${bad.slice(0, 8).map(f => `<li>${esc(f.message)}${/^\/levels\/(\d+)/.test(f.path) ? " (level " + /^\/levels\/(\d+)/.exec(f.path)[1] + ")" : ""}</li>`).join("")}</ul>` : table(Array.from({ length: 20 }, (_, i) => ({ level: i + 1, original: M.summary(b, i + 1, heroes), scaled: at(b, r.scaling, i + 1) })), level);
    }
    function draw(focus) {
      const b = base(); if (!b) { el.innerHTML = `<p class="hint">Give the monster its name, armor class, hit points and at least one attack first. Then its numbers can follow the level.</p>`; return; }
      const method = scaling && scaling.enabled !== false ? scaling.method : "fixed", s = method === "fixed" ? null : scaling, r = s ? checked(b) : null, ready = r && r.scaling, cr = M.challengeOf(b);
      el.innerHTML = `<div class="scaling-form"><label>Its numbers <select data-sc="method">${[["fixed", "stay as they are"], ["level", "follow the party's level"], ["budget", "are shared by the whole group"]].map(([v, t]) => `<option value="${v}"${v === method ? " selected" : ""}>${t}</option>`).join("")}</select></label>
        ${!s ? `<p class="hint">A fixed stat block, the same at every level.</p>` : `<p class="hint">${s.method === "budget" ? "The group has the hit points of one monster for each hero, shared among however many come. More of them than heroes each hit less hard. Levels can be filled in as well." : "Fill in the levels you want. A number goes on until the next level that has one, and what you leave empty stays as the monster was made."}</p>
        <fieldset><legend>Numbers to start from</legend><div class="sc-row">${b.lines.length > 1 ? "" : `<label>Challenge <input data-sc="challenge" value="${esc(asked.challenge || (cr ?? ""))}" size="4" inputmode="decimal"></label><label>The party meets <select data-sc="meets"><option value="">${"as it suits its challenge"}</option><option value="group"${asked.meets === "group" ? " selected" : ""}>about one for each hero</option><option value="alone"${asked.meets === "alone" ? " selected" : ""}>one alone</option></select></label>`}
          <button type="button" data-sc="recommend">Fill in recommended numbers</button>${before !== undefined ? ` <button type="button" class="ghost" data-sc="undo">Undo</button>` : ""}</div><p class="hint" role="status">${esc(told || "Worked out from the monsters of the free rules. Change any of them.")}</p></fieldset>
        <details${s.scalableProperties.length ? "" : " open"}><summary>What may change (${s.scalableProperties.length} of ${M.IDS.length})</summary><div class="sc-props">${M.IDS.map(k => `<label><input type="checkbox" data-prop="${k}"${s.scalableProperties.includes(k) ? " checked" : ""}> ${esc(M.PROPERTIES[k])}</label>`).join("")}</div>
          <div class="sc-row"><label>From level <input data-sc="minimumLevel" value="${esc(s.minimumLevel)}" size="3" inputmode="numeric"></label><label>To level <input data-sc="maximumLevel" value="${esc(s.maximumLevel)}" size="3" inputmode="numeric"></label></div><p class="hint">A party below or above these is treated as the nearest of them.</p></details>
        <fieldset><legend>Level ${level}</legend><div class="sc-levels" role="group" aria-label="Choose a level to fill in">${Array.from({ length: 20 }, (_, i) => `<button type="button" class="mini${s.levels[i + 1] ? " filled" : ""}" data-level="${i + 1}" aria-pressed="${i + 1 === level}">${i + 1}</button>`).join("")}</div>
          <div data-sc="fields">${fields(s, b, level, at(b, ready ? r.scaling : null, level))}</div><p class="hint">Grey is what it has now. Type <i>original</i> to go back to the monster's own number from this level on.</p>${s.levels[level] ? `<button type="button" class="mini ghost" data-sc="clear">Clear level ${level}</button>` : ""}</fieldset>
        <div data-sc="out" aria-live="polite"></div>
        <p><button type="button" class="mini ghost" data-sc="save">Save this scaling as a file</button> <label class="mini creator-pick">Use a scaling file <input type="file" accept=".json,application/json" data-sc="load"></label></p>`}</div>`;
      if (s) refresh(); if (focus) { const f = q(focus); if (f) f.focus(); }
    }
    const inside = e => el.contains(e.target);
    function onChange(e) {
      const t = e.target, d = t.dataset; if (!inside(e)) return;
      if (d.path) { const row = scaling.levels[level] ||= {}, path = d.path.split("/"); write(row, path, parse(path[path.length - 1], t.value)); if (!Object.keys(row).length) delete scaling.levels[level]; refresh(); return change(); }
      if (d.prop) { scaling.scalableProperties = M.IDS.filter(k => k === d.prop ? t.checked : scaling.scalableProperties.includes(k)); const open = true; draw(); const det = q("details"); if (det) det.open = open; const again = q(`[data-prop="${d.prop}"]`); if (again) again.focus(); return change(); }
      if (d.sc === "method") { if (t.value === "fixed") { if (scaling) scaling = { ...scaling, enabled: false }; if (scaling && !Object.keys(scaling.levels).length) scaling = null; } else scaling = { ...(scaling || fresh()), enabled: true, method: t.value }; draw("[data-sc=method]"); return change(); }
      if (d.sc === "minimumLevel" || d.sc === "maximumLevel") { scaling[d.sc] = parse("", t.value) ?? (d.sc === "minimumLevel" ? 1 : 20); refresh(); return change(); }
      if (d.sc === "challenge" || d.sc === "meets") { asked[d.sc] = t.value; return; }
      if (d.sc === "load" && t.files[0]) return void t.files[0].text().then(text => {
        let raw; try { raw = JSON.parse(text); } catch { raw = null; } const r = M.validate(raw, base()); if (!r.scaling) { told = "That file was not used: " + r.findings.find(f => f.severity === "error").message; return draw("[data-sc=load]"); }
        before = scaling; scaling = plainLevels(r.scaling); told = "The file's scaling is filled in."; draw("[data-sc=load]"); change();
      });
    }
    function onClick(e) {
      const t = e.target.closest("button"); if (!t || !el.contains(t)) return; const d = t.dataset;
      if (d.level) { level = Number(d.level); return draw(`[data-level="${level}"]`); }
      if (d.sc === "recommend") {
        const text = String(asked.challenge || "").trim(), m = /^(\d+)(?:\/(\d+))?$/.exec(text), c = m ? Number(m[1]) / Number(m[2] || 1) : text ? Number(text) : undefined;
        const made = M.recommend(base(), { ...(Number.isFinite(c) ? { challenge: c } : {}), ...(asked.meets ? { meets: asked.meets } : {}) });
        if (!made) { told = "Type its challenge first, so that there is something to go by."; return draw("[data-sc=challenge]"); }
        before = scaling; scaling = { ...made, method: scaling.method, scalableProperties: M.IDS.filter(k => made.scalableProperties.includes(k) || scaling.scalableProperties.includes(k)) }; told = "Levels 1 to 20 are filled in. Try them at your table: they are a start, not a rule."; draw("[data-sc=undo]"); return change();
      }
      if (d.sc === "undo") { scaling = before; before = undefined; told = ""; draw("[data-sc=recommend], [data-sc=method]"); return change(); }
      if (d.sc === "clear") { delete scaling.levels[level]; draw(`[data-level="${level}"]`); return change(); }
      if (d.sc === "save") { const u = URL.createObjectURL(new Blob([JSON.stringify(scaling, null, 2) + "\n"], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = M.slug((base() || {}).name || "monster") + "-scaling.json"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
    }
    // Enter in a box takes the value; it does not send the form around it
    function onKey(e) { if (e.key === "Enter" && e.target.matches("input:not([type=file])")) { e.preventDefault(); e.target.dispatchEvent(new Event("change", { bubbles: true })); } }
    el.addEventListener("change", onChange); el.addEventListener("click", onClick); el.addEventListener("keydown", onKey);
    draw();
    return { value: () => (scaling ? copy(scaling) : null), draw };
  }

  // ---------- how many come ----------
  const simple = () => ({ schemaVersion: Spawn.SCHEMA, spawn: { mode: "dice", dice: { count: 1, sides: 4 }, rollPer: "hero", divisor: 2, rounding: "floor", minimum: 1, maximum: { type: "perHero", count: 1 } } });
  const opts = (list, v) => list.map(([k, t]) => `<option value="${k}"${String(k) === String(v) ? " selected" : ""}>${t}</option>`).join("");
  // The boxes for a rule, or for none ("" = what the campaign says). none: the words for no rule.
  function spawnHtml(rule, none) {
    const s = rule ? rule.spawn : null, d = (s && s.dice) || { count: 1, sides: 4 }, m = (s && s.maximum) || { type: "none" }, n = 'inputmode="numeric" size="3"';
    return `<div class="sc-row sc-spawn"><label>How many <select data-sp="mode">${none ? opts([["", none]], s ? s.mode : "") : ""}${opts([["dice", "by dice"], ["fixed", "exactly"]], s ? s.mode : "")}</select></label>
      ${!s ? "" : s.mode === "fixed" ? `<label>Number <input data-sp="count" value="${esc(s.count)}" ${n}></label>` : `<label>Dice <input data-sp="dice" value="${esc(d.count + "d" + d.sides)}" size="5"></label><label>Rolled <select data-sp="rollPer">${opts([["hero", "for each hero"], ["group", "once for the group"]], s.rollPer)}</select></label>
      <label>Divided by <input data-sp="divisor" value="${esc(s.divisor)}" ${n}></label><label>Dividing <select data-sp="divide">${opts([["total", "the total"], ["each", "each die"]], s.divide || "total")}</select></label><label>Rounded <select data-sp="rounding">${opts([["floor", "down"], ["ceil", "up"], ["round", "to the nearest"]], s.rounding)}</select></label>`}
      ${!s || s.mode === "fixed" ? "" : `<label>At least <input data-sp="minimum" value="${esc(s.minimum)}" ${n}></label><label>At most <select data-sp="maxType">${opts([["none", "no limit"], ["perHero", "so many per hero"], ["fixed", "so many in all"]], m.type)}</select></label>${m.type === "none" ? "" : `<label>Limit <input data-sp="maxCount" value="${esc(m.count)}" inputmode="decimal" size="4"></label><label>Other limits by level <input data-sp="maxLevels" value="${esc(Object.entries(m.levels || {}).map(([k, v]) => k + ": " + v).join(", "))}" placeholder="5: 2, 11: 3" size="12"></label>`}`}</div>`;
  }
  // The rule in the boxes of el, raw: EncounterSpawn.validate says whether it will do. Null for none.
  function readSpawn(el) {
    const v = k => { const i = el.querySelector(`[data-sp="${k}"]`); return i ? i.value.trim() : ""; }, num = (k, d) => (v(k) === "" ? d : Number(v(k))), mode = v("mode"); if (!mode) return null;
    if (mode === "fixed") return { schemaVersion: Spawn.SCHEMA, spawn: { mode, count: num("count", 1) } };
    if (!v("dice")) return simple(); // it was something else until now
    const m = /^(\d+)\s*d\s*(\d+)$/i.exec(v("dice")), type = v("maxType") || "none", levels = v("maxLevels") ? Object.fromEntries(v("maxLevels").split(",").map(x => x.split(":").map(y => y.trim())).map(([k, x]) => [k, Number(x)])) : null;
    return { schemaVersion: Spawn.SCHEMA, spawn: { mode, dice: m ? { count: Number(m[1]), sides: Number(m[2]) } : {}, rollPer: v("rollPer"), divisor: num("divisor", 1), divide: v("divide") || "total", rounding: v("rounding"), minimum: num("minimum", 0), maximum: type === "none" ? { type } : { type, count: num("maxCount", 1), ...(levels ? { levels } : {}) } } };
  }
  const percent = c => (c > 0 && c < 0.001 ? "under 0.1%" : (c * 100).toFixed(1) + "%");
  // The chances in words and bars, or what is wrong with the rule
  function spawnPreview(rule, { heroes, level, times, most }) {
    if (!rule) return ""; const r = Spawn.validate(rule); if (!r.spawn) return `<p class="bad">${esc(r.findings.find(f => f.severity === "error").message)}</p>`;
    const p = Spawn.preview(r.spawn, { heroes, level, times, most }); if (p.minimum === p.maximum) return `<p class="hint">${heroes} ${heroes === 1 ? "hero" : "heroes"}: always ${p.minimum}.</p>`;
    return `<div class="sc-chances"><p class="hint">${heroes} ${heroes === 1 ? "hero" : "heroes"}, level ${level}: ${p.minimum} to ${p.maximum}, on average ${p.average.toFixed(2)}.</p><ul>${p.chances.map(([n, c]) => `<li><span>${n}</span><meter min="0" max="1" value="${c}">${percent(c)}</meter><span>${percent(c)}</span></li>`).join("")}</ul></div>`;
  }
  return Object.freeze({ mount, table, parse, share, perHero, shown, write, plainLevels, spawnHtml, readSpawn, spawnPreview, simple, percent });
});
