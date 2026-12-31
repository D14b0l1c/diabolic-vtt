// Diabolic VTT - the guided character builder: spells. Which spells a character may take, how many, and the counters of
// spell slots and limited-use features. Pure helpers: no page, no network. Limits and lists come from the derived sheet and
// spellcasting-2014.js; a class picks only from its own list (plus what its subclass adds), up to the spell level its own
// class level reaches, which is also how a multiclass character picks.
(function (root) {
  "use strict";
  const node = typeof module === "object" && module && module.exports;
  const Core = node ? require("./builder-core.js") : root.BuilderCore;
  const nodeEngine = node ? { spellcasting: require("../engine/spellcasting-2014.js"), options: require("../engine/class-options-2014.js"), buildSheet: require("../engine/build-sheet.js") } : null;
  const E = () => nodeEngine || root.DiabolicEngine;
  const { esc, title } = Core;
  const arr = v => (Array.isArray(v) ? v : []);
  const obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const clone = v => JSON.parse(JSON.stringify(v));
  const ordinal = n => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
  const levelName = n => (n === 0 ? "Cantrips" : ordinal(n) + " level");
  const MODE = { known: "known", prepared: "prepared", spellbook: "prepared" };
  const entry = raw => (typeof raw === "string" ? { id: raw } : obj(raw));
  const isClassPick = (e, classId) => e.classId === classId && (e.source === undefined || e.source === "class");

  // ---------- what one class may take ----------
  // One view per spellcasting class of the character, in class order:
  // { classId, name, ability, saveDc, attackBonus, mode, maxSpellLevel, cantrips: { have, max }, spells: { have, max, label },
  //   book: { have, min } (wizard), always: [...], list: [...], bonus: [...], secrets: { have, max } }
  function casting(build, derived, context) {
    const spells = arr(obj(obj(context).catalogs).spells), byId = new Map(spells.map(s => [s.id, s])), picks = arr(build.spells).map(entry);
    return Object.entries(derived.spellcasting.classes).map(([classId, c]) => {
      const mine = derived.spells.filter(s => s.classId === classId && s.source === "class"), leveled = mine.filter(s => s.level > 0 && !s.uses);
      const always = derived.spells.filter(s => s.classId === classId && s.alwaysPrepared);
      const cls = derived.classes.find(x => x.id === classId), resources = obj(derived.resources[classId]);
      const cantrips = { have: mine.filter(s => s.level === 0).length, max: c.cantripsKnown };
      const have = c.mode === "known" ? leveled.length : leveled.filter(s => s.prepared).length, max = c.mode === "known" ? c.spellsKnown : c.prepared;
      const onList = new Set(E().spellcasting.spellListFor(classId, 9, spells, c.listSource.extraIds).map(s => s.id));
      const chosen = new Map(picks.filter(e => isClassPick(e, classId)).map(e => [e.id, e]));
      // what the picker offers: the class list up to the level this class can cast, then anything else already chosen
      const offered = E().spellcasting.spellListFor(classId, c.maxSpellLevel, spells, c.listSource.extraIds).filter(s => s.level > 0 || cantrips.max > 0);
      for (const id of chosen.keys()) if (!offered.some(s => s.id === id) && !always.some(s => s.id === id)) {
        const def = byId.get(id) || mine.find(s => s.id === id);
        if (def && !(def.level > c.maxSpellLevel && arr(c.arcanum).includes(def.level))) offered.push(def);
      }
      const row = (s, more) => ({ id: s.id, name: s.name || title(s.id), level: s.level || 0, school: s.school || "", ritual: s.ritual === true, concentration: s.concentration === true,
        castingTime: s.castingTime || "", range: s.range || "", duration: s.duration || "", custom: /:/.test(s.id), homebrew: /^hb-/.test(s.id), by: s.by || "", ...more });
      const list = offered.sort((a, b) => a.level - b.level || String(a.name).localeCompare(String(b.name)))
        .filter(s => !always.some(a => a.id === s.id))
        .map(s => { const e = chosen.get(s.id); return row(s, { chosen: !!e, prepared: !!e && (s.level === 0 || c.mode === "known" || e.prepared === true), offList: !onList.has(s.id) }); });
      // picks outside the ordinary count
      const bonus = [];
      const group = (key, label, count, test, help) => bonus.push({ key, label, count, help, chosen: picks.filter(e => e.classId === classId && e.source === key).map(e => e.id),
        options: spells.filter(test).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)).map(s => row(s, {})) });
      if (classId === "warlock" && arr(obj(obj(obj(build.choices).options).warlock)["pact-boon"])[0] === "tome" && cls.level >= 3)
        group("pact-of-the-tome", "Pact of the Tome cantrips", 3, s => s.level === 0, "Three cantrips from any class's list. They do not count against your cantrips known.");
      if (classId === "bard" && cls.subclassId === "lore" && cls.level >= 6)
        group("additional-magical-secrets", "Additional Magical Secrets", 2, s => s.level <= c.maxSpellLevel, "Two spells from any class's list. They do not count against your spells known.");
      for (const n of arr(c.arcanum)) {
        const taken = picks.filter(e => isClassPick(e, classId) && (byId.get(e.id) || {}).level === n).map(e => e.id);
        bonus.push({ key: "arcanum-" + n, label: "Mystic Arcanum (" + ordinal(n) + " level)", count: 1, chosen: taken, arcanum: n, help: "One " + ordinal(n) + " level warlock spell you can cast once between long rests, without a slot.",
          options: spells.filter(s => s.level === n && arr(s.classes).includes("warlock")).sort((a, b) => a.name.localeCompare(b.name)).map(s => row(s, {})) });
      }
      const secretsMax = classId === "bard" ? resources.magicalSecrets || 0 : 0;
      return { classId, name: cls.name, level: cls.level, ability: c.ability, saveDc: c.saveDc, attackBonus: c.attackBonus, mode: c.mode, maxSpellLevel: c.maxSpellLevel,
        cantrips, spells: { have, max, label: "spells " + MODE[c.mode] }, book: c.mode === "spellbook" ? { have: leveled.length, min: c.spellbook } : null,
        always: always.map(s => row(s, { from: s.source })), list, bonus, secrets: { have: list.filter(s => s.chosen && s.offList && !s.custom).length, max: secretsMax } };
    });
  }
  // how many picks are still open, and whether there is anything to show on the spells step
  function status(build, derived, context) {
    const views = casting(build, derived, context);
    let todo = 0;
    for (const v of views) {
      todo += Math.max(0, v.cantrips.max - v.cantrips.have) + Math.max(0, (v.spells.max || 0) - v.spells.have);
      if (v.book) todo += Math.max(0, v.book.min - v.book.have);
      for (const g of v.bonus) todo += Math.max(0, g.count - g.chosen.length);
    }
    return { todo, show: views.length > 0 || derived.spells.length > 0, views };
  }
  // every spell of the catalog that this class does not list, for Magical Secrets and for the table's own rulings
  function otherSpells(view, context) {
    const have = new Set([...view.list.map(s => s.id), ...view.always.map(s => s.id)]);
    return arr(obj(obj(context).catalogs).spells).filter(s => !have.has(s.id) && s.level <= view.maxSpellLevel && (s.level > 0 || view.cantrips.max > 0))
      .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)).map(s => ({ id: s.id, name: s.name, level: s.level, school: s.school || "", classes: arr(s.classes) }));
  }

  // ---------- choosing ----------
  // Adds or removes one spell for one class. A limit that is reached is an error with the reason in plain words; the build is
  // returned unchanged. opts.prepare: (wizard) change whether a spellbook spell is prepared. opts.anyList: take a spell that is
  // not on the class list (Magical Secrets, or a spell the DM allows).
  function toggleSpell(build, derived, context, classId, spellId, opts) {
    const o = obj(opts), view = casting(build, derived, context).find(v => v.classId === classId), b = clone(build);
    if (!view) return { build, error: "That class does not cast spells yet." };
    b.spells = arr(b.spells).map(e => (typeof e === "string" ? { id: e } : e));
    const i = b.spells.findIndex(e => e && e.id === spellId && isClassPick(e, classId));
    const def = arr(obj(obj(context).catalogs).spells).find(s => s.id === spellId) || view.list.find(s => s.id === spellId);
    if (!def) return { build, error: "That spell is not in the lists." };
    if (view.always.some(s => s.id === spellId)) return { build, error: def.name + " is always prepared for you. It does not use up a pick." };
    const level = def.level || 0, room = view.spells.have < view.spells.max, limit = "You have " + view.spells.max + " " + view.spells.label + " as a level " + view.level + " " + view.name + ". Take one off first.";
    if (i >= 0 && o.prepare && view.mode === "spellbook" && level > 0) {
      if (b.spells[i].prepared) delete b.spells[i].prepared;
      else { if (!room) return { build, error: limit }; b.spells[i].prepared = true; }
      return { build: b };
    }
    if (i >= 0) { b.spells.splice(i, 1); return { build: b }; }
    const row = view.list.find(s => s.id === spellId), offList = row ? row.offList : true, custom = /:/.test(spellId);
    if (level === 0) {
      if (view.cantrips.max === 0) return { build, error: view.name + "s do not learn cantrips." };
      if (view.cantrips.have >= view.cantrips.max) return { build, error: "You know " + view.cantrips.max + " cantrips as a level " + view.level + " " + view.name + ". Take one off first." };
    } else {
      if (level > view.maxSpellLevel) return { build, error: "A level " + view.level + " " + view.name + " casts spells up to " + ordinal(view.maxSpellLevel) + " level." };
      if (view.mode !== "spellbook" && !room) return { build, error: limit };
    }
    if (offList && !custom && !o.anyList) return { build, error: def.name + " is not on the " + view.name + " spell list." };
    if (offList && !custom && view.secrets.max && view.secrets.have >= view.secrets.max) return { build, error: "Magical Secrets gives you " + view.secrets.max + " spells from other lists, and you have chosen them." };
    b.spells.push({ id: spellId, classId, ...(view.mode === "prepared" && level > 0 ? { prepared: true } : {}), ...(offList ? { anyList: true } : {}) });
    return { build: b };
  }
  // one of the picks outside the ordinary count: Pact of the Tome cantrips, Additional Magical Secrets, a Mystic Arcanum
  function toggleBonus(build, derived, context, classId, key, spellId) {
    const view = casting(build, derived, context).find(v => v.classId === classId), g = view && view.bonus.find(x => x.key === key), b = clone(build);
    if (!g || !g.options.some(s => s.id === spellId)) return { build, error: "That spell cannot be taken there." };
    b.spells = arr(b.spells).map(e => (typeof e === "string" ? { id: e } : e));
    const same = e => e && e.id === spellId && e.classId === classId && (g.arcanum ? isClassPick(e, classId) : e.source === key);
    if (b.spells.some(same)) { b.spells = b.spells.filter(e => !same(e)); return { build: b }; }
    if (g.count === 1) b.spells = b.spells.filter(e => !(e && e.classId === classId && g.chosen.includes(e.id) && (g.arcanum ? isClassPick(e, classId) : e.source === key)));
    else if (g.chosen.length >= g.count) return { build, error: g.label + ": " + g.count + " at most. Take one off first." };
    b.spells.push(g.arcanum ? { id: spellId, classId, arcanum: true } : { id: spellId, classId, source: key });
    return { build: b };
  }

  // ---------- counters: spell slots and features that run out ----------
  function counters(derived, play) {
    const used = obj(obj(play).used);
    return E().buildSheet.trackers(derived).map(t => ({ ...t, used: Math.max(0, Math.min(t.max, Math.round(Number(used[t.key])) || 0)) }));
  }
  function useCounter(play, derived, key, delta) {
    const t = counters(derived, play).find(x => x.key === key), used = { ...E().buildSheet.cleanPlay(play, derived).used };
    if (!t) return { used };
    const n = Math.max(0, Math.min(t.max, t.used + delta));
    if (n) used[key] = n; else delete used[key];
    return { used };
  }
  const rest = (play, derived, kind) => E().buildSheet.restPlay(play, derived, kind);
  const RECHARGE = { "short-or-long-rest": "back after a short or long rest", "long-rest": "back after a long rest" };
  const restHtml = () => `<div class="trk-rest"><button type="button" class="mini" data-trk-rest="short">Short rest: get those back</button><button type="button" class="mini" data-trk-rest="long" title="A full night's sleep: full hit points too">Long rest: get everything back</button></div>`;
  // only "features": the features and spells that run out, without the spell slots (the sheet's Spells page has those)
  function countersHtml(derived, play, only) {
    const list = counters(derived, play);
    if (!list.length) return "";
    const pips = t => t.max <= 12 ? Array.from({ length: t.max }, (_, i) => `<i class="pip${i < t.max - t.used ? " ok" : ""}"></i>`).join("") : "";
    const row = t => `<div class="trk" data-trk="${esc(t.key)}"><span class="trk-name"><b>${esc(t.name)}</b><small>${esc(RECHARGE[t.recharge] || t.recharge)}</small></span>
      <span class="trk-pips">${pips(t)}</span><span class="trk-num">${esc(t.max - t.used)} of ${esc(t.max)}${t.unit ? " " + esc(t.unit) : ""} left</span>
      <button type="button" class="mini" data-trk-use="${esc(t.key)}"${t.used >= t.max ? " disabled" : ""}>Use</button><button type="button" class="mini" data-trk-back="${esc(t.key)}"${t.used <= 0 ? " disabled" : ""}>Undo</button></div>`;
    const part = (name, group) => { const rows = list.filter(t => group.includes(t.group)); return rows.length ? `<h4>${name}</h4>` + rows.map(row).join("") : ""; };
    return (only === "features" ? "" : part("Spell slots", ["slot", "pact"])) + part("Features and spells that run out", ["feature", "spell"]) + restHtml();
  }
  // The Spells page of the sheet (standard-sheet.js spellBook): cantrips, then every spell level the hero has slots or spells
  // of, with the slots it has and has spent, and pact magic as a row of its own.
  function book(derived, play) {
    const list = counters(derived, play), spells = Array.isArray(derived.spells) ? derived.spells : [], levels = [];
    const of = n => spells.filter(x => x.level === n).map(x => ({ id: x.id, name: x.name, prepared: !!(x.prepared || x.alwaysPrepared), always: !!x.alwaysPrepared }));
    if (of(0).length) levels.push({ level: 0, total: 0, used: 0, key: "", spells: of(0) });
    for (let n = 1; n <= 9; n++) {
      const t = list.find(x => x.group === "slot" && x.level === n), mine = of(n);
      if (t || mine.length) levels.push({ level: n, total: t ? t.max : 0, used: t ? t.used : 0, key: t ? t.key : "", spells: mine });
    }
    const pact = list.find(x => x.group === "pact");
    if (pact) levels.push({ level: pact.level, pact: true, total: pact.max, used: pact.used, key: pact.key, spells: [] });
    return { levels };
  }

  // ---------- drawing the picker ----------
  // ui: { filter, any } for this class. Every name is escaped.
  function castingHtml(view, ui, context) {
    const u = obj(ui), q = String(u.filter || "").trim().toLowerCase(), match = s => !q || s.name.toLowerCase().includes(q);
    const full = n => n.have >= n.max, tag = s => [s.school, s.ritual ? "ritual" : "", s.concentration ? "concentration" : "", s.castingTime, s.range].filter(Boolean).join(" · ");
    const counter = (n, label) => `<span class="bd-count${n.have < n.max ? " todo" : n.have > n.max ? " over" : ""}">${esc(n.have)} of ${esc(n.max)} ${esc(label)}</span>`;
    const head = `<div class="sp-head"><b>${esc(view.name)} spells</b> <small>spell save DC ${esc(view.saveDc)} · spell attack ${Core.signed(view.attackBonus)} · uses ${esc(Core.ABILS.find(a => a[0] === view.ability)[1])}</small>
      <div class="sp-counts">${view.cantrips.max ? counter(view.cantrips, "cantrips") : ""}${view.spells.max != null ? counter(view.spells, view.spells.label) : ""}${
      view.book ? `<span class="bd-count${view.book.have < view.book.min ? " todo" : ""}">${esc(view.book.have)} in your spellbook (your level gives ${esc(view.book.min)})</span>` : ""}${
      view.secrets.max ? counter(view.secrets, "from other lists (Magical Secrets)") : ""}</div>
      <p class="hint">${view.mode === "known" ? "You know these spells and can cast any of them with a spell slot. You can swap one when you gain a level."
      : view.mode === "prepared" ? "You can prepare any spell on your list. Tick the ones you have ready today; you can change them after a long rest."
      : "Tick a spell to write it in your spellbook, then tick Ready for the ones you prepare today."} You can take spells up to ${ordinal(view.maxSpellLevel)} level.</p></div>`;
    const always = view.always.length ? `<div class="sp-level"><h4>Always ready <small>these never use up a pick</small></h4>${view.always.map(s =>
      `<div class="sp-row on locked"><span><b>${esc(s.name)}</b>${s.by ? ` <em>${esc(s.by)}</em>` : ""}<small>${esc(levelName(s.level))} · from your ${esc(s.from === "subclass" ? "subclass" : s.from === "invocation" ? "warlock options" : s.from)}</small></span></div>`).join("")}</div>` : "";
    const levels = [...new Set(view.list.map(s => s.level))];
    const body = levels.map(level => {
      const rows = view.list.filter(s => s.level === level && match(s)), n = level === 0 ? view.cantrips : view.spells;
      if (!rows.length) return "";
      return `<div class="sp-level"><h4>${esc(levelName(level))}</h4>` + rows.map(s => {
        const blocked = !s.chosen && (view.mode === "spellbook" && level > 0 ? false : full(n));
        return `<div class="sp-row${s.chosen ? " on" : ""}${blocked ? " off" : ""}"><label><input type="checkbox" data-spell="${esc(s.id)}" data-class="${esc(view.classId)}"${s.chosen ? " checked" : ""}${blocked ? " disabled" : ""}>
          <span><b>${esc(s.name)}</b>${s.homebrew ? ` <em>${esc(s.by || "homebrew")}</em>` : s.offList ? ` <em>${s.custom ? "your table's own" : "from another list"}</em>` : ""}<small>${esc(tag(s))}</small></span></label>${
          view.mode === "spellbook" && level > 0 && s.chosen ? `<label class="sp-ready"><input type="checkbox" data-ready="${esc(s.id)}" data-class="${esc(view.classId)}"${s.prepared ? " checked" : ""}${!s.prepared && full(view.spells) ? " disabled" : ""}> Ready</label>` : ""}
          <button type="button" class="mini" data-lookup="${esc(s.id)}" title="Read the spell">?</button></div>`; }).join("") + `</div>`;
    }).join("");
    const bonus = view.bonus.map(g => `<div class="sp-level"><h4>${esc(g.label)} <span class="bd-count${g.chosen.length < g.count ? " todo" : ""}">${esc(g.chosen.length)} of ${esc(g.count)} chosen</span></h4><p class="hint">${esc(g.help)}</p>
      <select data-bonus="${esc(g.key)}" data-class="${esc(view.classId)}"><option value="">${g.count === 1 && g.chosen.length ? "Change to..." : "Add a spell..."}</option>${g.options.filter(s => !g.chosen.includes(s.id)).map(s => `<option value="${esc(s.id)}">${esc(s.name)} (${s.by ? esc(s.by) + ", " : ""}${esc(levelName(s.level))})</option>`).join("")}</select>
      ${g.chosen.map(id => { const s = g.options.find(x => x.id === id) || { id, name: title(id) }; return `<div class="sp-row on"><span><b>${esc(s.name)}</b>${s.by ? ` <em>${esc(s.by)}</em>` : ""}</span><button type="button" class="mini" data-bonus-off="${esc(id)}" data-bonus-key="${esc(g.key)}" data-class="${esc(view.classId)}">Remove</button></div>`; }).join("")}</div>`).join("");
    const others = u.any ? otherSpells(view, context) : [];
    const any = `<div class="sp-level"><h4>Something else</h4>
      <button type="button" class="mini" data-custom="spell" data-class="${esc(view.classId)}">Add your own spell...</button>
      <button type="button" class="mini" data-any="${esc(view.classId)}">${u.any ? "Hide the other classes' spells" : "Show spells from other classes' lists"}</button>
      ${u.any ? `<p class="hint">${view.secrets.max ? "Magical Secrets lets you take " + esc(view.secrets.max) + " of these." : "Only take one of these when a feature or your DM says you can."}</p>
      <select data-other="${esc(view.classId)}"><option value="">Add a spell from another list...</option>${others.map(s => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(levelName(s.level))}; ${esc(s.classes.map(title).join(", "))})</option>`).join("")}</select>` : ""}</div>`;
    return `<section class="sp-class" data-class="${esc(view.classId)}">${head}<input type="search" class="sp-filter" data-filter="${esc(view.classId)}" placeholder="Find a spell by name" value="${esc(u.filter || "")}">${always}${body || `<p class="hint">No spell matches.</p>`}${bonus}${any}</section>`;
  }

  // a class made at home is known through the hero's build (builder-core.js)
  const api = { casting: Core.scoped(casting), status: Core.scoped(status), otherSpells, toggleSpell: Core.scoped(toggleSpell), toggleBonus: Core.scoped(toggleBonus), counters, useCounter, rest, countersHtml, restHtml, book, castingHtml, levelName };
  if (node) module.exports = api; else root.BuilderSpells = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
