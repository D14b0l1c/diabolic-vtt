// Diabolic VTT - the monster builder and the monster import of the Campaign Creator (docs/monster-builder.md). The Creator panel
// (creator.js) shows these two views on its Monsters and NPCs tab and sends what they hold; every reading, check and preview is
// engine/monster-statblock.js, the code the server checks with again when it saves. No inline style or handler.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/monster-statblock.js"), require("./import-gaps.js"), () => require("./scaling-form.js"), () => require("../engine/creature-profiles.js"), () => require("../engine/monster-scaling.js"));
  else root.MonsterBuilder = factory(root.MonsterStatblock, root.ImportGaps, () => root.ScalingForm, () => root.CreatureProfiles, () => root.MonsterScaling);
})(typeof globalThis === "object" ? globalThis : this, function (S, Gaps, Form, Profiles, Scaling) {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const SRD = Object.freeze({ name: "System Reference Document 5.1", license: "CC-BY-4.0",
    attribution: 'This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.' });
  const SECTIONS = [["traits", "Traits", "Add a trait"], ["actions", "Actions", "Add an action"], ["reactions", "Reactions", "Add a reaction"], ["legendaryActions", "Legendary actions", "Add a legendary action"]];
  const DAMAGE = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
  const PLAYS = { attack: "Button: rolls the attack and its damage", save: "Button: names the saving throw and rolls the damage, if there is any", text: "The DM reads and applies it" };
  const num = v => (String(v ?? "").trim() === "" || !Number.isFinite(Number(v)) ? undefined : Number(v));
  const blank = () => ({ name: "", size: "Medium", type: "", speed: "30 ft.", abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, cr: "1", actions: [{ name: "", attack: { mode: "melee", toHit: 4, reach: 5, target: "one target", damage: "1d6+2", damageType: "slashing", after: "" } }] });

  // An entry as a row of the form: { name, text } or { name, attack }. An attack is shown as fields only when the fields say all of its text.
  function entryRow(e) {
    if (e.attack) return e;
    const row = S.attackRow(e.text), id = e.id ? { id: e.id } : {}; return row && row.damage && S.attackText(row) === S.clean(e.text) ? { ...id, name: e.name, attack: row } : { ...id, name: e.name, text: e.text };
  }
  const rowsOf = data => Object.fromEntries(SECTIONS.map(([k]) => [k, (data[k] || []).map(entryRow)]));

  // What the form holds, as rows (for drawing it again) and as the stat block to check and save. Pure.
  function readForm(v) {
    const get = k => String(v[k] ?? "").trim(), out = {};
    for (const k of ["name", "size", "type", "tags", "alignment", "acNote", "hitDice", "speed", "saves", "skills", "vulnerabilities", "resistances", "immunities", "conditionImmunities", "senses", "languages", "legendaryIntro", "cr"]) if (get(k)) out[k] = get(k);
    for (const k of ["ac", "hp", "xp"]) if (get(k)) out[k] = num(get(k)) ?? get(k);
    out.abilities = Object.fromEntries(S.ABIL.map(k => [k, num(get(k)) ?? ""]));
    const rows = {};
    for (const [s] of SECTIONS) {
      const at = [...new Set(Object.keys(v).map(k => k.split(":")).filter(p => p[0] === s && p.length === 3).map(p => Number(p[1])))].sort((a, b) => a - b);
      rows[s] = at.map(i => {
        const f = k => get(s + ":" + i + ":" + k), name = f("name"), id = f("id") ? { id: f("id") } : {};
        if (f("as") !== "attack") return { ...id, name, text: f("text") };
        const mode = ["ranged", "both"].includes(f("mode")) ? f("mode") : "melee";
        return { ...id, name, attack: { mode, spell: f("spell") === "on", toHit: num(f("toHit")) ?? 0, ...(mode !== "ranged" ? { reach: num(f("reach")) ?? 5 } : {}), ...(mode !== "melee" ? { range: num(f("range")) ?? 60, ...(num(f("long")) ? { long: num(f("long")) } : {}) } : {}),
          target: f("target") || "one target", damage: f("damage"), damageType: f("damageType"), ...(f("extraDamage") ? { extraDamage: f("extraDamage"), extraType: f("extraType") } : {}), after: f("after") } };
      });
    }
    return { out, rows };
  }
  const DICE = /^(\d{1,2}d\d{1,3}([+-]\d{1,3})?|\d{1,3})$/;
  // The stat block the form describes and what is wrong with it: { data, findings }. A row left empty is passed over.
  function dataFromForm(v, source, base) {
    const { out, rows } = readForm(v), extra = [];
    for (const [s] of SECTIONS) {
      const list = [];
      rows[s].forEach((r, i) => {
        if (!r.attack) { if (r.name || r.text) list.push({ ...(r.id ? { id: r.id } : {}), name: r.name, text: r.text }); return; }
        const path = s + "[" + i + "]", bad = (k, m) => extra.push({ severity: "error", code: "BAD_VALUE", path: S.pointer(path + "." + k), message: (r.name || "An attack") + ": " + m });
        for (const k of ["damage", "extraDamage"]) if ((k === "damage" || r.attack[k]) && !DICE.test(String(r.attack[k]).replace(/\s/g, ""))) bad(k, "the damage is dice and a number, like 1d8+3.");
        list.push({ ...(r.id ? { id: r.id } : {}), name: r.name, text: S.attackText(r.attack) });
      });
      if (list.length) out[s] = list;
    }
    if (source) out.source = source;
    if (base && base.xp !== undefined && base.cr === out.cr) out.xp = base.xp; // the form has no box for it: it follows the challenge unless the monster came with its own
    for (const k of ["class", "classLevel"]) if (base && base[k] !== undefined) out[k] = base[k]; // nor for these: a monster that has a class keeps it
    if (base && base.scaling) out.scaling = base.scaling; // the Scaling tab's (scalingTab)
    const checked = S.check(out), findings = [...extra, ...checked.findings];
    return { data: extra.length ? null : checked.data, findings };
  }
  // The credit a changed copy carries: the source stays named, and says that the monster was changed (CC BY asks for both).
  function creditFor(data, base) {
    if (!data.source || !base) return data;
    const bare = d => { const { source, ...rest } = d; return JSON.stringify(Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1))); };
    const mark = " Changed from the original.", a = data.source.attribution || "Source: " + (data.source.name || "not named") + ".";
    return bare(data) === bare(base) || a.endsWith(mark.trim()) ? data : { ...data, source: { ...data.source, attribution: a + mark } };
  }

  // ---------- the views, as HTML ----------
  const input = (name, label, v, extra = "") => `<label>${esc(label)} <input name="${name}" value="${esc(v ?? "")}" ${extra}></label>`;
  const select = (name, label, list, v, act = "") => `<label>${esc(label)} <select name="${name}"${act ? ` data-act="${act}"` : ""}>${list.map(x => { const [val, text] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(val)}"${val === v ? " selected" : ""}>${esc(text)}</option>`; }).join("")}</select></label>`;
  function entryHtml(s, e, i) {
    const p = s + ":" + i + ":", a = e.attack, types = v => [...new Set([...DAMAGE, ...(v ? [v] : [])])], n = 'inputmode="numeric" size="4"';
    return `<div class="monster-entry">${e.id ? `<input type="hidden" name="${p}id" value="${esc(e.id)}">` : ""}<div class="creator-row">${input(p + "name", "Name", e.name, 'maxlength="80"')}${s === "actions" ? select(p + "as", "Kind", [["attack", "attack"], ["text", "anything else"]], a ? "attack" : "text", "mbKind") : ""}
      <button type="button" class="mini danger" data-act="mbRemove" data-section="${s}" data-index="${i}" aria-label="Remove ${esc(e.name || "this entry")}">Remove</button></div>${a ? `
      <div class="creator-row">${select(p + "mode", "Made", [["melee", "in melee"], ["ranged", "at range"], ["both", "in melee or thrown"]], a.mode, "mbKind")}${input(p + "toHit", "To hit", a.toHit, n)}
      ${a.mode !== "ranged" ? input(p + "reach", "Reach (ft.)", a.reach ?? 5, n) : ""}${a.mode !== "melee" ? input(p + "range", "Range (ft.)", a.range ?? 60, n) + input(p + "long", "Long range (ft.)", a.long, n) : ""}
      <label><input type="checkbox" name="${p}spell"${a.spell ? " checked" : ""}> Spell attack</label></div>
      <div class="creator-row">${input(p + "damage", "Damage (1d8+3)", a.damage, 'maxlength="20" size="8"')}${select(p + "damageType", "Type", types(a.damageType), a.damageType || "slashing")}${input(p + "extraDamage", "Extra damage", a.extraDamage, 'maxlength="20" size="8"')}${select(p + "extraType", "Type", types(a.extraType), a.extraType || "fire")}</div>
      <input type="hidden" name="${p}target" value="${esc(a.target || "one target")}"><label>What else happens on a hit <textarea name="${p}after" rows="2" maxlength="3000">${esc(a.after)}</textarea></label>`
      : `<label>What it does <textarea name="${p}text" rows="3" maxlength="4000">${esc(e.text)}</textarea></label>`}</div>`;
  }
  function previewHtml({ data, findings }) {
    const list = severity => findings.filter(f => f.severity === severity).map(f => `<li>${esc(f.message)}</li>`).join("");
    if (!data) return `<p class="bad">Not ready to save yet:</p><ul>${list("error")}</ul>`;
    const c = S.compile(data), line = c.profile.statLines[0];
    return `<p class="hint">${esc(S.typeLine(data))}. AC ${data.ac}, ${data.hp} hit points, ${line.attacksPerAction} attack${line.attacksPerAction > 1 ? "s" : ""} an action${line.dc ? ", save DC " + line.dc : ""}.</p>
      <ul>${c.support.map(x => `<li><b>${esc(x.name)}</b> <small>${esc(PLAYS[x.plays])}</small></li>`).join("") || "<li>Nothing to roll yet: add an attack.</li>"}</ul>
      ${c.byHand.length ? `<details><summary>The DM keeps in mind (${c.byHand.length})</summary><ul>${c.byHand.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}${list("warning") ? `<ul class="hint">${list("warning")}</ul>` : ""}`;
  }
  // mb: { data, rows, role, description, editing: "Name" or "", source }; srd: the SRD's monsters once they are read
  function builderHtml(mb, srd) {
    const d = mb.data, ab = d.abilities || {}, n = 'inputmode="numeric" size="4"';
    const tab = mb.tab === "scaling", tabs = Form() ? `<div class="monster-tabs" role="tablist" aria-label="Parts of the monster"><button type="button" role="tab" id="mbTabBlock" data-mb-tab="block" aria-controls="mbBlock" aria-selected="${!tab}">Stat block</button><button type="button" role="tab" id="mbTabScaling" data-mb-tab="scaling" aria-controls="mbScaling" aria-selected="${tab}">Scaling</button></div>` : "";
    return `<form data-form="statblock" class="monster-form">${tabs}${Form() ? `<div id="mbScaling" role="tabpanel" aria-labelledby="mbTabScaling"${tab ? "" : " hidden"}></div>` : ""}<div id="mbBlock"${Form() ? ` role="tabpanel" aria-labelledby="mbTabBlock"` : ""}${tab ? " hidden" : ""}>
      <p class="hint">A whole stat block. The tabletop rolls its attacks and tells the DM its saving throws; what it cannot apply by itself is marked for the DM below.</p>
      ${mb.editing ? "" : `<div class="creator-row"><label>Start from a free rules (SRD 5.1) monster <input id="mbSrd" list="mbSrdList" placeholder="Goblin" autocomplete="off"></label><datalist id="mbSrdList">${(srd || []).map(x => `<option value="${esc(x.name)}">`).join("")}</datalist><button type="button" data-act="mbSrd">Fill in</button></div>`}
      <div class="creator-row">${select("role", "Kind", [["monster", "Monster"], ["npc", "NPC"]], mb.role)}${input("name", "Name", d.name, 'maxlength="60" required')}${select("size", "Size", S.SIZES, d.size || "Medium")}${input("type", "Type", d.type, 'maxlength="60" placeholder="undead" required')}${input("tags", "Tags", d.tags, 'maxlength="80" placeholder="goblinoid"')}${input("alignment", "Alignment", d.alignment, 'maxlength="80"')}</div>
      <div class="creator-row">${input("ac", "Armor class", d.ac, n + " required")}${input("acNote", "Armor", d.acNote, 'maxlength="120" placeholder="natural armor"')}${input("hp", "Hit points", d.hp, n + " required")}${input("hitDice", "Hit dice", d.hitDice, 'maxlength="40" size="10" placeholder="2d8 + 2"')}${input("speed", "Speed", d.speed, 'maxlength="120" placeholder="30 ft., fly 40 ft. (hover)"')}${select("cr", "Challenge", S.CRS, d.cr || "0")}</div>
      <div class="creator-row monster-scores">${S.ABIL.map(k => input(k, k.toUpperCase(), ab[k], 'inputmode="numeric" size="3" required')).join("")}</div>
      <div class="creator-row">${input("saves", "Saving throws", d.saves, 'maxlength="120" placeholder="Dex +6, Con +13"')}${input("skills", "Skills", d.skills, 'maxlength="300" placeholder="Stealth +6"')}${input("senses", "Senses", d.senses, 'maxlength="160" placeholder="darkvision 60 ft."')}${input("languages", "Languages", d.languages, 'maxlength="400"')}</div>
      <div class="creator-row">${input("vulnerabilities", "Vulnerable to", d.vulnerabilities, 'maxlength="400" placeholder="fire"')}${input("resistances", "Resists", d.resistances, 'maxlength="400" placeholder="cold, lightning"')}${input("immunities", "Immune to damage", d.immunities, 'maxlength="400"')}${input("conditionImmunities", "Immune to conditions", d.conditionImmunities, 'maxlength="400" placeholder="charmed, poisoned"')}</div>
      ${SECTIONS.map(([k, title, add]) => `<fieldset><legend>${title}</legend>${k === "legendaryActions" && (mb.rows[k] || []).length ? `<label>How they are used <textarea name="legendaryIntro" rows="2" maxlength="1000">${esc(d.legendaryIntro)}</textarea></label>` : ""}${(mb.rows[k] || []).map((e, i) => entryHtml(k, e, i)).join("")}<button type="button" class="mini" data-act="mbAdd" data-section="${k}">${add}</button></fieldset>`).join("")}
      <label>Notes for the DM <textarea name="description" maxlength="20000" rows="3">${esc(mb.description)}</textarea></label>
      ${mb.source ? `<p class="hint">Source: ${esc(mb.source.name || "named in the file")}${mb.source.license ? " (" + esc(mb.source.license) + ")" : ""}. Its credit is kept in the monster's note.</p>` : ""}
      <h4>At the table</h4><div id="monsterPreview" aria-live="polite">${previewHtml(dataFromForm(valuesOf(mb), mb.source, mb.base))}</div></div>
      <button>${mb.editing ? "Save changes" : "Add monster"}</button> <button type="button" class="ghost" data-act="mbClose">Back to the list</button></form>`;
  }
  // The form's values for a state of the builder, so that a preview can be drawn before the form is on the page.
  function valuesOf(mb) {
    const v = { ...mb.data, ...(mb.data.abilities || {}) }; for (const [s] of SECTIONS) delete v[s]; delete v.abilities; delete v.source;
    for (const [s] of SECTIONS) (mb.rows[s] || []).forEach((e, i) => { const p = s + ":" + i + ":"; v[p + "name"] = e.name; if (e.id) v[p + "id"] = e.id; if (e.attack) { v[p + "as"] = "attack"; for (const [k, x] of Object.entries(e.attack)) if (x !== false && x !== undefined) v[p + k] = x === true ? "on" : x; } else v[p + "text"] = e.text; });
    return v;
  }
  // ---------- the Scaling tab ----------
  // Every attack and other entry gets the id its scaling goes by, so that a new name for it changes nothing. Pure.
  function withIds(rows) {
    const out = {}, used = new Set(Object.values(rows).flat().map(e => e.id).filter(Boolean));
    for (const [s] of SECTIONS) out[s] = (rows[s] || []).map(e => { if (e.id || !String(e.name || "").trim()) return e; const base = Scaling().slug(e.name); let id = base, n = 1; while (used.has(id)) id = base + "-" + ++n; used.add(id); return { ...e, id }; });
    return out;
  }
  // The monster as its form says it, for the preview: its checked profile, or null while the form is not finished.
  function profileNow(v, mb) { const { scaling, ...base } = mb.base || {}, r = dataFromForm(v, mb.source, base); return r.data ? Profiles().check(S.compile(r.data).profile) || null : null; }
  // After the form is drawn: makes its two tabs work. root: where the form is; host: { get(): the state, set(state), values(form), keep(form), draw() }.
  function scalingTab(root, host) {
    const form = root.querySelector('form[data-form="statblock"]'), at = form && form.querySelector("#mbScaling"); if (!at) return;
    const show = () => Form().mount(at, { base: () => profileNow(host.values(form), host.get()), scaling: (host.get().base || {}).scaling || null, onChange: scaling => {
      const mb = host.get(), { scaling: _old, ...rest } = mb.base || {}; host.set({ ...mb, base: { ...rest, ...(scaling ? { scaling } : {}) } });
      const p = form.querySelector("#monsterPreview"); if (p) p.innerHTML = previewHtml(dataFromForm(host.values(form), mb.source, host.get().base));
    } });
    if (host.get().tab === "scaling") show();
    const turn = tab => { host.keep(form); const mb = host.get(); host.set({ ...mb, tab, ...(tab === "scaling" ? { rows: withIds(mb.rows) } : {}) }); host.draw(); const b = root.querySelector(`[data-mb-tab="${tab}"]`); if (b) b.focus(); };
    form.querySelector(".monster-tabs").addEventListener("click", e => { const b = e.target.closest("[data-mb-tab]"); if (b && b.getAttribute("aria-selected") !== "true") turn(b.dataset.mbTab); });
    form.querySelector(".monster-tabs").addEventListener("keydown", e => { if (["ArrowLeft", "ArrowRight"].includes(e.key)) { e.preventDefault(); turn(host.get().tab === "scaling" ? "block" : "scaling"); } });
    // a box of the other tab that is still empty: show it, or the browser refuses to save and nobody sees why
    form.addEventListener("invalid", e => { if (e.target.closest("#mbBlock[hidden]")) { form.querySelector("#mbBlock").hidden = false; at.hidden = true; host.set({ ...host.get(), tab: "block" }); for (const b of form.querySelectorAll("[data-mb-tab]")) b.setAttribute("aria-selected", String(b.dataset.mbTab === "block")); } }, true);
  }
  const openWith = (data, { role = "monster", description = "", editing = "" } = {}) => ({ data, rows: rowsOf(data), role, description, editing, source: data.source || null, base: data });

  // im: { text, result (S.readFile), replace, library }; here: the campaign's creatures, or with library the monsters of the builder's own list
  // one line about a monster found in a file
  function factsOf(d) {
    if (d.form !== "levels") return esc(S.typeLine(d)) + ", AC " + d.ac + ", " + d.hp + " HP" + (d.cr ? ", challenge " + esc(d.cr) : "");
    const p = d.profile, n = (p.powers || []).length;
    return (p.type ? esc(p.type) + ", " : "") + (p.statLines.length > 1 ? "numbers that change with the party's level, " : "a ready profile, ") + p.attacks.length + (p.attacks.length === 1 ? " attack" : " attacks") + " and " + n + (n === 1 ? " power" : " powers");
  }
  // The spots of a monster from a file that are still open, the standard fields it can do without among them: not those the person skipped,
  // unless the monster cannot be used without them.
  const openGaps = m => S.gaps(m.raw, m.findings).filter(g => !(m.passed || []).includes(g.path) || m.findings.some(f => f.path === g.path && f.severity === "error"));
  // The monster at this place of a read file, with the person's answers ({ path: text }) in it and checked again. An empty answer is a skipped spot.
  function answered(monsters, at, answers) {
    const m = monsters[at], open = openGaps(m), { raw, skipped } = S.fill(m.raw, m.findings.filter(f => open.some(g => f.path === g.path || g.path.startsWith(f.path + "/"))), answers);
    const empty = open.filter(g => !g.optional && !String(answers[g.path] || "").trim()).map(g => g.path);
    if (empty.includes("/name")) { const taken = new Set(monsters.filter(x => x !== m).map(x => String(x.name).toLowerCase())), base = raw.name; for (let n = 2; taken.has(raw.name.toLowerCase()); n++) raw.name = base + " " + n; }
    const next = { ...m, raw, ...S.check(raw), passed: [...(m.passed || []), ...empty], skipped: [...(m.skipped || []), ...skipped], typed: {} };
    next.name = next.data ? next.data.name : S.clean(raw.name).slice(0, 80) || m.name;
    for (const g of openGaps(next)) if (answers[g.path]) next.typed[g.path] = answers[g.path]; // an answer that will not do stays in its box
    return next;
  }
  // what the DM's notes say about the spots nobody filled in
  const skippedNote = m => (m.skipped || []).length ? "Not read at import, check these: " + m.skipped.join(" ") : "";
  const typedAt = (m, path) => String((m.typed || {})[path] || "").trim();
  const gapBoxes = (list, m) => Gaps.html(list.map(g => { const f = typedAt(m, g.path) && m.findings.find(x => x.path === g.path && x.severity === "error"); return f ? { ...g, why: f.message } : g; }), m.typed, esc);
  function foundHtml(m, i, names, library) {
    const all = openGaps(m), open = all.filter(g => !g.optional), count = open.length + (open.length === 1 ? " spot" : " spots"), covered = f => open.some(g => g.path === f.path || g.path.startsWith(f.path + "/"));
    const stuck = m.findings.filter(f => f.severity === "error" && !covered(f)), also = m.findings.filter(f => f.severity === "warning" && !covered(f) && !(m.passed || []).includes(f.path));
    const state = m.data ? (open.length ? "Ready. " + count + " can still be filled in" : "Ready") : stuck.length ? "Cannot be used" : count + " to fill in or skip";
    return `<li class="monster-found"><span><label><input type="checkbox" name="pick" value="${i}"${m.data ? (m.off ? "" : " checked") : " disabled"}> ${esc(m.name)}</label> <b class="${m.data ? "" : "bad"}">${state}</b>
      ${m.data ? `<small>${factsOf(m.data)}${names.has(m.data.name.toLowerCase()) ? (library ? ". <b>You have one of this name</b>. Ticked, this one comes in beside it" : ". <b>Already in the campaign</b>") : ""}</small>` : ""}
      ${stuck.length ? `<ul class="monster-findings">${stuck.map(f => `<li class="bad">${esc(f.message)}</li>`).join("")}</ul><p class="hint">This one is left out. The others can still be added.</p>` : ""}
      ${also.length ? `<ul class="monster-findings">${also.map(f => `<li class="hint">${esc(f.message)}</li>`).join("")}</ul>` : ""}
      ${(m.skipped || []).length ? `<p class="hint">Skipped, and written in the monster's notes. ${esc(m.skipped.join(" "))}</p>` : ""}
      ${all.length && !stuck.length ? `<details class="monster-gaps" data-gaps="${i}"${m.data ? "" : " open"}><summary>${m.data ? "Fill in more" : "Fill in what you know"}</summary>${gapBoxes(all, m)}
        <button type="button" data-act="monsterFill" data-index="${i}">Save answers</button>${open.length ? ` <button type="button" class="ghost" data-act="monsterSkip" data-index="${i}">Skip all of these</button>` : ""}</details>` : ""}</span>
      ${m.data && !m.data.form ? ` <button type="button" class="mini" data-act="monsterOpen" data-index="${i}">See or change everything</button>` : ""}</li>`;
  }
  function importHtml(im, here) {
    const names = new Set(here.map(c => c.name.toLowerCase())), r = im.result;
    return `<form data-form="monsterRead"><h4>1. Choose your monsters</h4><p class="hint">${im.library ? "Pick a monster file, one you saved here or one you were given. A PDF, a filled in sheet or plain text will do as well. Or" : "Pick a file you saved with Export, a PDF, a filled in sheet or plain text. Or"} copy a monster's text from a document and paste it. Start at its name. Use only what you are allowed to use.</p>
      <label>A file <input type="file" id="monsterFile" accept=".json,.txt,.md,.pdf,application/json,application/pdf,text/plain" data-act="monsterFile"></label>
      <label>Or paste the text here <textarea name="text" rows="8">${esc(im.text)}</textarea></label><button>Read it</button> <button type="button" class="ghost" data-act="monsterSheet">Save a blank sheet to fill in</button> <button type="button" class="ghost" data-act="mbClose">Back to the list</button></form>
      ${!r ? "" : `${r.findings.length ? `<ul class="${r.monsters.length ? "hint" : "bad"}">${r.findings.map(f => `<li>${esc(f.message)}</li>`).join("")}</ul>` : ""}${r.skipped.length ? `<p class="hint">Not monsters, passed over: ${esc(r.skipped.slice(0, 20).join(", "))}${r.skipped.length > 20 ? " and " + (r.skipped.length - 20) + " more" : ""}.</p>` : ""}
      ${r.monsters.length ? `<form data-form="monsterImport"><h4>2. Check what was found (${r.monsters.length})</h4><p class="hint">Nothing is saved yet. Untick what you do not want.</p><ul class="creator-list">${r.monsters.map((m, i) => foundHtml(m, i, names, im.library)).join("")}</ul>
      <h4>3. Add them</h4>${im.library ? "" : `<label><input type="checkbox" name="replace"${im.replace ? " checked" : ""}> Replace creatures of the same name</label>`}<button>Add the ticked monsters</button></form>` : ""}`}`;
  }
  return { withIds, scalingTab, SRD, SECTIONS, blank, readForm, rowsOf, dataFromForm, creditFor, builderHtml, previewHtml, importHtml, openGaps, answered, skippedNote, openWith, valuesOf };
});
