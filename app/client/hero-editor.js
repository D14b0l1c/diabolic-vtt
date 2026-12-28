// Diabolic VTT - a hand-filled hero opened on the Character Builder page (docs/character-builder.md): the standard sheet with every
// box open, its attacks, skills, classes and levels, and its spells chosen from lists. A hero made in the guided builder opens
// there instead (builder.js), and a hand-filled one can be rebuilt with it. Nothing is kept before "Save hero" is pressed.
"use strict";
// The names builder.js knows the open sheet by; in a game they are sheet.js.
let cur = null;
const HeroEditor = (() => {
  const esc = BuilderCore.esc, A = StandardSheet.ABILS.map(a => a[0]);
  const TEXT = ["name", "background", "race", "alignment", "profs", "ac", "speed", "hpMax", "inventory", "traits", "ideals", "bonds", "flaws", "features", "age", "height", "weight", "eyes", "skin", "hair", "allies", "backstory",
    "features2", "treasure", "notes", "spellAbil", "spells", ...A.map(k => "abil." + k), ...A.map(k => "saves." + k)];
  const Legacy = () => DiabolicEngine.legacyLevel;
  let was = "", page = "sheet", spells = false, save = null;
  const box = () => document.querySelector("#sheet");
  const rows = () => Legacy().rowsOf(cur);
  // The sheet with other classes or levels: the class line, the level and the hit dice follow, and the hit point maximum and the
  // attacks move as they do in a game (engine/legacy-level.js). Answers the new sheet, or words for the person.
  function withClasses(sheet, list) {
    const { legacyLevel, classText } = DiabolicEngine, names = legacyLevel.NAMES, total = list.reduce((n, c) => n + c.level, 0);
    if (!list.length || list.some(c => !Number.isInteger(c.level) || c.level < 1) || total > 20) return { error: "Use whole levels of at least 1, and 20 together at most." };
    if (new Set(list.map(c => c.classId)).size < list.length) return { error: "That class is already in the list." };
    const keep = classText.keepText(sheet, list, names); if (!keep) return { error: "There is no room left to keep the old class text. Shorten Features & Traits or Notes first." };
    const next = { ...structuredClone(sheet), classes: list.map(c => ({ classId: c.classId, level: c.level })), level: total }, dice = {};
    if (keep.field) next[keep.field] = keep.value;
    next.cls = next.classes.map(c => c.classId[0].toUpperCase() + c.classId.slice(1) + " " + c.level).join(" / ");
    for (const c of next.classes) { const d = legacyLevel.hpFor([{ classId: c.classId, level: 1 }], 10); dice[d] = (dice[d] || 0) + c.level; }
    next.hitDice = Object.entries(dice).sort((a, b) => b[0] - a[0]).map(([d, n]) => n + "d" + d).join(" + ");
    const casts = { bard: "cha", cleric: "wis", druid: "wis", paladin: "cha", ranger: "wis", sorcerer: "cha", warlock: "cha", wizard: "int" };
    if (!next.spellAbil) { const c = next.classes.find(c => casts[c.classId]); if (c) next.spellAbil = casts[c.classId]; }
    legacyLevel.relevel(sheet, next); delete next.hp;
    return { sheet: next };
  }
  const mod = v => Math.floor(((Number(v) || 10) - 10) / 2), prof = s => 2 + Math.floor((Math.max(1, Number(s.level) || 1) - 1) / 4);
  function bonus(s, key) {
    const [kind, arg] = key.split(":"), p = prof(s);
    if (kind === "abil") return mod(s.abil[arg]);
    if (kind === "save") return mod(s.abil[arg]) + (s.saves[arg] ? p : 0);
    if (kind === "skill") return mod(s.abil[(StandardSheet.SKILLS.find(x => x[0] === arg) || [])[1]]) + (s.skills[arg] || 0) * p;
    if (kind === "init") return HeroCues.initMod(s);
    if (kind === "spell") return s.spellAbil ? p + mod(s.abil[s.spellAbil]) : 0;
    return null;
  }

  function classes() {
    const list = rows(), names = Legacy().NAMES;
    const pick = (value, i) => `<select data-cls="${i}" aria-label="Class">${names.map(n => `<option value="${n.toLowerCase()}"${n.toLowerCase() === value ? " selected" : ""}>${n}</option>`).join("")}</select>`;
    return `<section class="ss-box he-classes"><h4>Classes and levels</h4>${list ? list.map((c, i) => `<div class="he-class">${pick(c.classId, i)}<label>Level <input type="number" min="1" max="20" data-lvl="${i}" value="${esc(c.level)}"></label>${
      list.length > 1 ? `<button type="button" class="mini" data-cls-off="${i}" aria-label="Remove this class">✕</button>` : ""}</div>`).join("") : `<p class="hint">The class of this hero is typed text${cur.cls ? `: <b>${esc(cur.cls)}</b>` : ""}.</p>`}
      <button type="button" class="mini" data-cls-add>${list ? "Add a class" : "Choose the class from a list"}</button><p class="hint">Hit points and the attacks of a new level follow. New features and spells are yours to add below.</p><p id="heClassMsg" role="alert"></p></section>`;
  }
  function draw() {
    const body = document.querySelector("#sheetBody"), top = box().scrollTop;
    const pages = StandardSheet.pages(cur, spells), keys = [...TEXT, ...(cur.classes ? [] : ["cls", "level", "hitDice"]), ...cur.attacks.flatMap((a, i) => ["name", "hit", "dmg"].map(k => `attacks.${i}.${k}`))];
    body.innerHTML = StandardSheet.html(cur, { esc, preview: true, storyKeys: keys, page, pageList: pages, prof: prof(cur), bonus: k => bonus(cur, k),
      slots: { player: "", picture: heroPic(cur, "ss-pic"), note: classes() } });
    // what belongs to play is not on this sheet: lost and temporary hit points, conditions, inspiration and death saves
    for (const k of ["hp", "temp", "conditions", "insp"]) { const e = body.querySelector(`[data-k="${k}"]`); if (e) e.closest("label").remove(); }
    body.querySelectorAll(".ss-hp .bar, .ss-death").forEach(e => e.remove());
    // what the drawing leaves out when nothing is played: adding and removing attacks, and the way to the Spells page
    const atks = body.querySelector('[data-box="attacks"]');
    atks.querySelectorAll(".atk").forEach((row, i) => row.insertAdjacentHTML("beforeend", `<button type="button" class="mini" data-atk-off="${i}" aria-label="Remove this attack">✕</button>`));
    atks.querySelector(".ss-under").insertAdjacentHTML("afterbegin", `<button type="button" class="mini" data-atk-add>Add an attack</button> ${pages.some(p => p[0] === "spells") ? "" : `<button type="button" class="mini" data-casts>This hero casts spells</button>`}`);
    body.querySelectorAll(".ss-dot, .dot").forEach(e => { if (e.dataset.skill) { e.tabIndex = 0; } });
    Builder.refreshCounters(cur); box().scrollTop = top;
  }
  const say = text => { document.querySelector("#heMsg").textContent = text; };
  function close(sure) {
    if (!cur) return;
    if (!sure && JSON.stringify(cur) !== was && !confirm("Close without saving? What you changed is lost.")) return;
    cur = null; const b = box(); b.hidden = true; b.innerHTML = "";
  }
  // sheet: a hand-filled hero. onSave(sheet) keeps it, and throws in words for the person when it was not kept.
  function open(sheet, onSave) {
    cur = structuredClone(sheet); cur.attacks = cur.attacks || []; cur.abil = cur.abil || {}; cur.saves = cur.saves || {}; cur.skills = cur.skills || {};
    was = JSON.stringify(cur); page = "sheet"; spells = false; save = onSave;
    const b = box(); b.hidden = false;
    b.innerHTML = `<div class="sheet-card he-card"><div class="he-top"><button type="button" id="heSave" class="go">Save hero</button> <button type="button" class="ghost" id="heRebuild">Rebuild with the guided builder</button> <button type="button" class="ghost" id="closeSheet">Close</button><p id="heMsg" role="alert"></p></div><div id="sheetBody"></div></div>`;
    draw(); Builder.load().then(() => { if (cur) Builder.refreshCounters(cur); }).catch(() => {});
  }
  function classRows(change) {
    const list = rows() || [], next = change(list.map(c => ({ ...c }))), out = withClasses(cur, next);
    if (out.error) { document.querySelector("#heClassMsg").textContent = out.error; return; }
    cur = out.sheet; draw();
  }
  function start() {
    const b = box();
    b.addEventListener("input", e => {
      const t = e.target, k = t.dataset.k; if (!cur || !k) return;
      const v = t.type === "checkbox" ? t.checked : t.type === "number" ? Number(t.value) : t.value, path = k.split(".");
      if (t.type === "number" && t.value === "") return;
      if (path.length === 1) cur[k] = v; else if (path.length === 2) cur[path[0]] = { ...cur[path[0]], [path[1]]: v }; else cur.attacks[Number(path[1])][path[2]] = v;
    });
    b.addEventListener("change", e => {
      const t = e.target, d = t.dataset; if (!cur) return;
      if (d.cls !== undefined) return classRows(l => l.map((c, i) => (i === Number(d.cls) ? { ...c, classId: t.value } : c)));
      if (d.lvl !== undefined) return classRows(l => l.map((c, i) => (i === Number(d.lvl) ? { ...c, level: Number(t.value) } : c)));
      if (/^(abil|saves)\.|^(spellAbil|level)$/.test(d.k || "")) draw(); // the bonuses follow
    });
    b.addEventListener("click", async e => {
      const t = e.target.closest("button, [data-skill]"), d = t ? t.dataset : {}; if (!cur || !t) return;
      if (t.id === "closeSheet") return close();
      if (t.id === "heRebuild") { const s = cur; if (JSON.stringify(cur) !== was) return say("Save the hero first, then rebuild it."); close(true); return Builder.open(s); }
      if (t.id === "heSave") {
        t.disabled = true; say("");
        try { if (!String(cur.name || "").trim()) throw new Error("Give your hero a name first."); await save(structuredClone(cur)); close(true); } catch (x) { say(x.message); t.disabled = false; }
        return;
      }
      if (d.secPick) { page = d.secPick; return SheetSections.show(document.querySelector("#sheetBody .ss"), page); }
      if (d.skill) { cur.skills = { ...cur.skills, [d.skill]: ((cur.skills[d.skill] || 0) + 1) % 3 }; draw(); const again = b.querySelector(`[data-skill="${d.skill}"]`); if (again) again.focus(); return; }
      if (d.atkAdd !== undefined) { if (cur.attacks.length >= 12) return say("A sheet holds 12 attacks."); cur.attacks.push({ name: "", hit: 0, dmg: "" }); return draw(); }
      if (d.atkOff !== undefined) { cur.attacks.splice(Number(d.atkOff), 1); return draw(); }
      if (d.casts !== undefined) { spells = true; page = "spells"; return draw(); }
      if (d.clsOff !== undefined) return classRows(l => l.filter((c, i) => i !== Number(d.clsOff)));
      if (d.clsAdd !== undefined) return classRows(l => { const free = Legacy().NAMES.map(n => n.toLowerCase()).find(n => !l.some(c => c.classId === n)); return l.length ? [...l, { classId: free, level: 1 }] : [{ classId: free, level: Math.min(20, Math.max(1, Number(cur.level) || 1)) }]; });
      Builder.sheetClick(t, cur);
    });
    b.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.dataset && e.target.dataset.skill) { e.preventDefault(); e.target.click(); } });
  }
  return { open, close, start, draw, withClasses };
})();
const changed = () => {}, drawSheet = () => HeroEditor.draw(), computed = () => {}, flush = () => Promise.resolve();
