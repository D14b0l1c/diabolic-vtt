// Diabolic VTT - the Check step of the Homebrew panel: the things found in a PDF, in pasted text or in a file with errors, each with a box for every
// spot that is not known, to be filled in or skipped (docs/homebrew-pdf.md). Nothing here is saved or sent; workshop.js does that.
//   create({ entries, notes, how, name, ... })   a draft; entries as engine/homebrew-text.js finds them, or as the server read them from a file
//   told(draft, list)           takes the server's word on every entry: list is what it answers for the pack, in the same order
//   answer / answerAll / reread / add / skipAll   what a person does with it
//   pack(draft, ticked)         the homebrew file made of it (ticked: only what is to be added)
//   html(draft, esc)            the step as a page
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../engine/homebrew-fields.js"), require("../engine/homebrew-text.js"), require("./import-gaps.js"), require("../engine/rulesets.js"));
  else root.HomebrewDraft = factory(root.HomebrewFields, root.HomebrewText, root.ImportGaps, root.Rulesets);
})(typeof globalThis === "object" ? globalThis : this, function (Fields, Reader, Gaps, Rulesets) {
  const KINDS = ["spell", "magic-item", "item", "weapon", "armor", "monster", "npc", "feat", "background", "race", "subclass", "class", "condition", "ability", "poison", "disease", "trap", "madness", "mechanic", "lore"];
  const MANY = { spell: "Spells", "magic-item": "Magic items", item: "Items", weapon: "Weapons", armor: "Armor", monster: "Monsters", feat: "Feats", background: "Backgrounds", race: "Races", subclass: "Paths of classes", class: "Classes", ability: "Rules and features", effect: "Effects", npc: "NPCs", condition: "Conditions", poison: "Poisons", disease: "Diseases", trap: "Traps", madness: "Madness", mechanic: "Campaign rules", lore: "Story texts" };
  const isObject = v => !!v && typeof v === "object" && !Array.isArray(v), errors = e => e.findings.filter(f => f.severity === "error"), count = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);

  const entry = e => ({ raw: { kind: e.kind, id: e.id, name: e.name || "", ...(e.dmOnly ? { dmOnly: true } : {}), data: isObject(e.data) ? e.data : {}, ...(e.left ? { left: e.left } : {}) }, page: e.page, source: e.source || "", findings: e.findings || [], typed: {}, skipped: [], off: !!e.off });
  function create({ entries, notes = [], ...rest }) { const d = { notes: [], title: "", author: "", version: "1.0.0", open: null, folded: {}, ...rest, entries: entries.map(entry) }; d.notes = [...notes]; settle(d); d.open = next(d, -1); return d; }
  // no two entries of a kind may have one id; paths and classes share theirs
  function settle(d) {
    const seen = new Set(), place = e => (e.raw.kind === "subclass" ? "class" : e.raw.kind) + ":" + e.raw.id;
    for (const e of d.entries) { const base = (e.raw.id || Fields.slug(e.raw.name) || "entry").slice(0, 56).replace(/-+$/, ""); if (!e.raw.id) e.raw.id = base; for (let n = 2; seen.has(place(e)); n++) e.raw.id = base + "-" + n; seen.add(place(e)); }
  }
  function told(d, list) { d.entries.forEach((e, i) => { const said = list[i]; e.findings = said ? (said.problems || []).map(p => ({ severity: "error", ...p })) : []; e.status = said ? said.status : "unchecked"; e.changes = said && said.changeCount; }); }

  const boxes = e => Fields.gaps(e.raw, e.findings).map(g => { const wrong = e.wrong && e.wrong[g.path]; return wrong ? { ...g, optional: false, found: false, why: wrong } : Object.hasOwn(e.typed, g.path) || g.why ? { ...g, found: false, optional: g.why ? false : g.optional } : g; });
  const openIn = e => boxes(e).filter(g => !g.optional && !g.found);
  // "ready" may be added, "open" needs an answer first, "stuck" has a mistake no box can put right
  function stateOf(e) { if (Object.keys(e.wrong || {}).length) return "open"; if (!errors(e).length && e.status !== "unchecked") return "ready"; return !errors(e).length || !Fields.stuck(e.raw, e.findings).length ? "open" : "stuck"; }
  const next = (d, from) => { for (let k = 1; k <= d.entries.length; k++) { const i = (from + k) % d.entries.length, e = d.entries[i]; if (!e.off && openIn(e).length && stateOf(e) !== "stuck") return i; } return null; };

  function answer(d, i, answers) {
    const e = d.entries[i], done = Fields.fill(e.raw, e.findings, answers), wrong = done.wrong || {};
    e.wrong = wrong; e.typed = Object.fromEntries(Object.entries(answers).filter(([k]) => wrong[k])); e.raw = done.raw; e.skipped.push(...done.skipped); e.findings = e.findings.filter(f => !answered(f.path, answers, wrong)); settle(d); return !Object.keys(wrong).length;
  }
  const answered = (path, answers, wrong) => Object.keys(answers).some(k => !wrong[k] && (path === k || path.startsWith(k + "/") || k.startsWith(path + "/")));
  const skip = (d, i) => answer(d, i, Object.fromEntries(openIn(d.entries[i]).map(g => [g.path, ""])));
  const skipAll = d => d.entries.forEach((e, i) => { if (!e.off && stateOf(e) !== "stuck" && openIn(e).length) skip(d, i); });
  // the spots that several things of one kind lack: one answer for all of them
  function shared(d) {
    const found = new Map(); d.entries.forEach((e, i) => { if (!e.off && stateOf(e) !== "stuck") for (const g of openIn(e)) if (!g.value && !["/name", "/data/text", "/data/featuresByLevel", "/data/material"].includes(g.path) && (g.path.split("/").length === 3 || e.raw.kind === "npc")) { const k = e.raw.kind + " " + g.path; if (!found.has(k)) found.set(k, { kind: e.raw.kind, gap: g, at: [] }); found.get(k).at.push(i); } });
    return [...found.values()].filter(s => s.at.length > 2);
  }
  function answerAll(d, kind, path, text) {
    const s = shared(d).find(s => s.kind === kind && s.gap.path === path); if (!s) return ""; const said = Fields.of(kind).length ? (() => { try { if (text) Fields.read(kind, path.slice(6), text); return ""; } catch (e) { if (e instanceof Fields.FieldError) return e.message; throw e; } })() : ""; if (said) return said;
    for (const i of s.at) answer(d, i, { [path]: text }); return "";
  }
  // The text a thing was read from, put right by a person and read once more, as the kind they say it is.
  function reread(d, i, text, kind) {
    const lines = Reader.linesOf(text), first = Reader.find(lines, { as: kind }).entries.filter(e => e.kind === kind); if (!first.length) return false;
    const e = d.entries[i], made = first.map(x => entry({ ...x, page: e.page })); made[0].raw.dmOnly = e.raw.dmOnly; if (!made[0].raw.dmOnly) delete made[0].raw.dmOnly; if (first.length === 1) made[0].source = text; made.forEach(x => { delete x.raw.id; x.status = "unchecked"; }); d.entries.splice(i, 1, ...made); settle(d); return true;
  }
  function add(d, text, kind) { const r = Reader.find(Reader.linesOf(text), { as: kind || "" }), some = kind ? r.entries.filter(e => e.kind === kind) : r.entries; for (const e of some) { const x = entry(e); delete x.raw.id; x.status = "unchecked"; d.entries.push(x); } settle(d); return some.length; }

  const ticked = d => d.entries.filter(e => !e.off && stateOf(e) === "ready");
  function pack(d, only = false) {
    const made = (only ? ticked(d) : d.entries).map(e => {
      const { left, ...raw } = e.raw, skipped = [...new Set(e.skipped)];
      // the DM reads on the monster's page which numbers nobody knew
      if (raw.kind === "monster" && skipped.length && !(raw.data.traits || []).some(t => t && t.name === "Not read at import")) raw.data = { ...raw.data, traits: [...(raw.data.traits || []), { name: "Not read at import", text: "Check these: " + skipped.join(" ") }] };
      return raw;
    });
    const head = d.head || { source: { id: Fields.slug(d.title).slice(0, 60).replace(/-+$/, "") || "my-homebrew", ...(d.author.trim() ? { author: d.author.trim() } : {}) }, packVersion: d.version, ruleset: Rulesets.DEFAULT };
    return { format: "diabolic-vtt-homebrew", schemaVersion: 1, ...head, entries: made };
  }

  // ---------- the page ----------
  const option = (v, t, now) => `<option value="${v}"${v === now ? " selected" : ""}>${t}</option>`, kinds = now => KINDS.map(k => option(k, Fields.called(k), now)).join("");
  function facts(e) { // what was read, in a line
    const d = e.raw.data, some = e.raw.kind === "monster" ? [d.size && d.size + " " + (d.type || ""), d.ac && "AC " + d.ac, d.hp && d.hp + " hit points", d.cr !== undefined && "challenge " + d.cr] : Fields.of(e.raw.kind).filter(f => f.key !== "text" && f.key !== "page" && f.key !== "dmNotes" && Fields.at(d, f.key) !== undefined && Fields.at(d, f.key) !== false).slice(0, 5).map(f => { const v = Fields.show(e.raw.kind, f.key, Fields.at(d, f.key)); return f.options ? (f.options.find(o => o[0] === v) || [, v])[1] : v; });
    return some.filter(Boolean).map(s => String(s).replace(/\n/g, "; ")).join(" · ").slice(0, 160);
  }
  function row(d, e, i, esc) {
    const state = stateOf(e), spots = openIn(e).length, open = d.open === i, said = state === "stuck" ? "Cannot be used" : state === "open" ? count(spots, "spot") + " to fill in or skip" : spots ? "Ready. " + count(spots, "spot") + " can still be filled in" : "Ready";
    return `<li class="hd-row"><div><input type="checkbox" data-d="tick" data-i="${i}" aria-label="${esc("Add " + (e.raw.name || "this"))}"${e.off || state === "stuck" ? "" : " checked"}${state === "stuck" ? " disabled" : ""}>
      <button type="button" class="hd-name" data-d="open" data-i="${i}" aria-expanded="${open}"><b>${esc(e.raw.name || "No name")}</b> <span class="${state === "ready" ? "" : "bad"}">${esc(said)}</span><small>${esc([e.page && d.pages ? "page " + e.page : "", e.status === "changed" ? "changes what is installed" : e.status === "unchanged" ? "installed already" : "", facts(e)].filter(Boolean).join(" · "))}</small></button></div>
      ${!open ? "" : `<form data-d="answers" data-i="${i}">${state === "stuck" ? `<ul class="bad">${Fields.stuck(e.raw, e.findings).map(m => `<li>${esc(m)}</li>`).join("")}</ul><p class="hint">This one is left out. The others can still be added.</p>` : Gaps.html(boxes(e), e.typed, esc)}
        ${e.skipped.length ? `<p class="hint">Skipped. ${esc([...new Set(e.skipped)].join(" "))}</p>` : ""}
        <label class="hd-line"><input type="checkbox" data-d="secret" data-i="${i}"${e.raw.dmOnly ? " checked" : ""}> Only the DM may see it</label>
        ${state === "stuck" ? "" : `<p class="ws-row"><button type="submit" class="mini">Save answers</button>${spots ? `<button type="button" class="mini" data-d="skip" data-i="${i}">Skip all of these</button>` : ""}</p>`}
        ${e.source ? `<details data-d="source"><summary>What the ${d.how === "pdf" ? "PDF" : "text"} says</summary><p class="hint">Something wrong in here? Put it right and read it again.</p><textarea data-d="text" rows="8" aria-label="The text it was read from">${esc(e.source)}</textarea><label>It is a <select data-d="kind">${kinds(e.raw.kind)}</select></label><button type="button" class="mini" data-d="reread" data-i="${i}">Read it again</button></details>` : ""}</form>`}</li>`;
  }
  function html(d, esc) {
    const n = d.entries.length, ready = ticked(d).length, waits = d.entries.filter(e => !e.off && stateOf(e) === "open").length, groups = [...new Set([...KINDS, ...d.entries.map(e => e.raw.kind)])].map(k => [k, d.entries.map((e, i) => [e, i]).filter(([e]) => e.raw.kind === k)]).filter(([, l]) => l.length), all = shared(d);
    return `<section class="ws-file hd"><h4>2. Check <small>${esc(d.name)}</small> <button type="button" class="mini" data-d="close">Put it away</button></h4>
      <p>${n ? `Found ${esc(groups.map(([k, l]) => l.length + " " + (l.length === 1 ? Fields.called(k) : MANY[k] || k).toLowerCase()).join(", "))}. <b>${ready} ready to add</b>${waits ? `, ${count(waits, "needs", "need")} an answer first` : ""}. Fill in what you know and skip the rest.` : "Nothing was found that the game knows how to use. Paste the text of one thing below and say what it is."}</p>
      ${d.notes.length ? `<details><summary>Good to know (${d.notes.length})</summary><ul>${d.notes.map(t => `<li>${esc(t)}</li>`).join("")}</ul></details>` : ""}
      ${d.pages ? `<form data-d="pages" class="hd-line"><label>Pages <input name="from" inputmode="numeric" size="4" value="${d.from}" aria-label="First page"> to <input name="to" inputmode="numeric" size="4" value="${d.to}" aria-label="Last page"></label> <button type="submit" class="mini">Read only these</button></form>` : ""}
      ${all.length ? `<details open><summary>One answer for all</summary>${all.map((s, k) => `<form data-d="all" data-of="${esc(s.kind)}" data-path="${esc(s.gap.path)}">${Gaps.html([{ ...s.gap, label: s.gap.label + ": " + count(s.at.length, Fields.called(s.kind).toLowerCase(), (MANY[s.kind] || s.kind).toLowerCase()) + (s.at.length ? " do not say it" : ""), why: d.allWrong && d.allWrong[0] === s.kind + s.gap.path ? d.allWrong[1] : undefined }], d.allWrong && d.allWrong[0] === s.kind + s.gap.path ? { [s.gap.path]: d.allWrong[2] } : {}, esc)}<p class="ws-row"><button type="submit" class="mini">Fill it in for all</button><button type="button" class="mini" data-d="allSkip" data-of="${esc(s.kind)}" data-path="${esc(s.gap.path)}">Skip it for all</button></p></form>`).join("")}</details>` : ""}
      ${groups.map(([k, l]) => { const shut = Object.hasOwn(d.folded, k) ? d.folded[k] : l.length > 40 && !l.some(([, i]) => i === d.open); return `<details class="hd-group" data-d="group" data-of="${esc(k)}"${shut ? "" : " open"}><summary>${esc(MANY[k] || k)} (${l.length})</summary><p class="ws-row"><button type="button" class="mini" data-d="tickAll" data-of="${esc(k)}">Tick all</button><button type="button" class="mini" data-d="tickNone" data-of="${esc(k)}">Tick none</button></p><ul class="hd-list">${shut ? "" : l.map(([e, i]) => row(d, e, i, esc)).join("")}</ul></details>`; }).join("")}
      <details data-d="missed"${n ? "" : " open"}><summary>Something is missing</summary><form data-d="add"><label>Paste its text, the name first <textarea name="text" rows="5"></textarea></label><label>It is a <select name="kind">${option("", "see for yourself", "")}${kinds("")}</select></label><button type="submit" class="mini">Read it</button></form></details>
      ${!n ? "" : `<h4>3. Add</h4>${d.head || d.goal ? "" : `<form data-d="about"><label>Name of this collection <input name="title" maxlength="60" value="${esc(d.title)}"></label><label>Who made it <input name="author" maxlength="80" value="${esc(d.author)}" placeholder="not needed"></label></form>`}
      ${waits ? `<p class="ws-row"><button type="button" class="mini" data-d="skipAll">Skip every open spot</button></p>` : ""}
      <p class="ws-row"><button type="button" data-d="add"${ready && d.install ? "" : " disabled"}>Add the ${count(ready, "ticked thing")} to ${esc(d.goal || "this game")}</button> <button type="button" class="mini" data-d="file"${ready ? "" : " disabled"}>Save them as a file</button></p>
      <p class="hint">${d.install ? "Nothing is saved before you press Add." : "This server can check files and not install them (WORKSHOP_STORE is off)."}${waits ? " Things that still need an answer are left out." : ""}</p>`}</section>`;
  }
  return { create, told, boxes, openIn, stateOf, next, answer, skip, skipAll, shared, answerAll, reread, add, ticked, pack, html, KINDS };
});
