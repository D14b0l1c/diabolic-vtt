// Diabolic VTT - the guided character builder: equipment. What can be carried, worn, wielded and attuned, and how each toggle
// changes the build record. Pure helpers: no page, no network. Armor Class and attacks are never worked out here: they are
// read from the derived sheet after every change.
(function (root) {
  "use strict";
  const node = typeof module === "object" && module && module.exports;
  const Core = node ? require("./builder-core.js") : root.BuilderCore;
  const nodeEngine = node ? { options: require("../engine/class-options-2014.js"), derive: require("../engine/derive-sheet.js") } : null;
  const E = () => nodeEngine || root.DiabolicEngine;
  const { esc, title, refOf, signed, withManual } = Core;
  const arr = v => (Array.isArray(v) ? v : []);
  const obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const clone = v => JSON.parse(JSON.stringify(v));
  const MAX_ATTUNED = 3;
  const coins = c => (c && c.amount != null ? c.amount + " " + c.unit : "");

  // ---------- the lists to pick from ----------
  // context.options: the rules catalog's lists by kind (GET /api/rules-catalog?kind=...), SRD, campaign and custom together.
  const PICKERS = [["weapon", "Weapons", "weapon"], ["armor", "Armor and shields", "armor"], ["gear", "Adventuring gear and tools", "item"], ["pack", "Equipment packs", "item"], ["magic", "Magic items", "magic-item"]];
  function hint(kind, o, context) {
    if (kind === "weapon") return [o.damage ? o.damage + " " + (o.damageType || "") : "", o.versatile ? "two-handed " + o.versatile : "", o.category, o.weaponKind === "ranged" ? "ranged" : "",
      arr(o.properties).join(", "), o.range ? "range " + o.range.join("/") + " ft." : "", o.attackBonus ? signed(o.attackBonus) + " to hit" : "", coins(o.cost)].filter(Boolean).join(" · ");
    if (kind === "armor") return [o.category === "shield" ? "+" + (o.baseAc ?? 2) + " Armor Class" : "Armor Class " + (o.baseAc ?? "?") + (o.dex === "full" ? " + Dexterity" : o.dex === "max2" ? " + Dexterity (at most 2)" : ""), o.category,
      o.strength ? "needs Strength " + o.strength : "", o.stealthDisadvantage ? "makes sneaking harder" : "", o.acBonus ? signed(o.acBonus) + " magic" : "", coins(o.cost)].filter(Boolean).join(" · ");
    if (kind === "pack") { const names = new Map(arr(obj(obj(context).options).item).map(x => [x.id, x.name])); return arr(o.contents).map(c => (c.quantity > 1 ? c.quantity + " x " : "") + (names.get(c.id) || title(String(c.id).split(":").pop()))).join(", "); }
    if (kind === "magic") return [arr(o.rarity).join(" or "), o.attunement ? "needs attunement" : "", o.acBonus ? signed(o.acBonus) + " Armor Class" : "", o.saveBonus ? signed(o.saveBonus) + " to saving throws" : "",
      o.bonusChoices ? "comes as +" + o.bonusChoices.join(", +") : "", o.baseItem ? "made from a " + (o.baseItem.restriction || o.baseItem.kind) : "", o.consumable ? "used up" : ""].filter(Boolean).join(" · ");
    return [o.group, o.tool ? "tool" : "", o.mountOrVehicle ? "mount or vehicle" : "", coins(o.cost), o.weight ? o.weight + " lb." : ""].filter(Boolean).join(" · ");
  }
  function pickers(context) {
    const lists = obj(obj(context).options);
    return PICKERS.map(([id, label, kind]) => ({ id, label, custom: id === "pack" ? null : kind,
      options: arr(lists[kind]).filter(o => !o.replaced && (id === "pack" ? o.pack === true : id === "gear" ? !o.pack : true)).map(o => ({ id: o.id, name: o.name, source: o.source, by: o.by, hint: withManual(hint(id, o, context), o), entry: o })) }));
  }
  // the weapons or armor a "+1 weapon" style magic item can be made from
  function baseOptions(baseItem, context) {
    const b = obj(baseItem), cat = obj(obj(context).catalogs), pool = b.kind === "weapon" ? arr(cat.weapons) : b.kind === "armor" ? arr(cat.armor).filter(a => a.category !== "shield") : b.kind === "shield" ? arr(cat.armor).filter(a => a.category === "shield") : [];
    return pool.filter(x => (!arr(b.ids).length || b.ids.includes(x.id)) && (!arr(b.categories).length || b.categories.includes(x.category)) && !arr(b.exclude).includes(x.id)).map(x => ({ id: x.id, name: x.name }));
  }

  // ---------- what the character carries ----------
  const entries = build => arr(build.equipment).map(e => (typeof e === "string" ? { id: e } : obj(e)));
  // One row per carried thing, with the derived sheet's view of it: { index, id, name, kind, quantity, equipped, attuned,
  // requiresAttunement, active, wearable, bonusChoices, bonus, baseOptions, baseItemId, offHand, note }
  function rows(build, derived, context) {
    const cat = obj(obj(context).catalogs), magic = new Map(arr(cat.magicItems).map(m => [m.id, m]));
    const said = new Map([...arr(cat.weapons), ...arr(cat.armor), ...arr(cat.magicItems)].filter(o => arr(o.manual).length).map(o => [o.id, withManual("", o)]));
    const whose = new Map([...arr(cat.weapons), ...arr(cat.armor), ...arr(cat.magicItems), ...arr(cat.gear), ...arr(cat.tools), ...arr(cat.packs)].filter(o => o.by).map(o => [o.id, o.by]));
    return entries(build).map((e, index) => {
      const d = derived.equipment[index] || { name: e.name || title(String(e.id || "item").split(":").pop()), kind: "item", quantity: 1, equipped: e.equipped !== false, attuned: false, requiresAttunement: false, active: false };
      const def = magic.get(e.id), bases = def && def.baseItem && arr(def.baseItem.ids).length !== 1 ? baseOptions(def.baseItem, context) : [];
      const wearable = d.kind !== "item" || !!def;
      return { index, id: e.id, name: d.name, kind: d.kind, quantity: d.quantity, equipped: d.equipped, attuned: d.attuned, requiresAttunement: d.requiresAttunement, active: d.active, wearable,
        bonusChoices: def && Array.isArray(def.bonusChoices) ? def.bonusChoices : null, bonus: e.bonus ?? null, baseOptions: bases, baseItemId: e.baseItemId || "", offHand: e.offHand === true, manual: said.get(e.id) || "", by: whose.get(e.id) || "",
        note: d.requiresAttunement && d.equipped && !d.attuned ? "Its magic does nothing until you attune to it." : d.handsFull ? "No free hand: carried, not held. Tick it to take it in hand instead." : !d.equipped && wearable ? "Carried, not in use." : "" };
    });
  }
  // ---------- hands ----------
  // A hero has two hands (the engine's heldHands, the same count the derived sheet uses): a worn shield takes one, a weapon in
  // hand one, a two-handed weapon (bows and crossbows included) both. {used, max, entries: [{name, need, held, over}]}
  const hands = (b, list, context) => E().derive.heldHands(list, obj(obj(context).catalogs), obj(b.custom));
  // The build with every weapon or shield that has no free hand (a hero saved before the rule) marked carried, not held; the
  // same build when everything fits.
  function settleHands(build, context) {
    const h = hands(obj(build), entries(obj(build)), context);
    if (!h.entries.some(x => x.over)) return build;
    const b = clone(build), list = b.equipment = entries(b);
    h.entries.forEach((x, i) => { if (x.over) { list[i].equipped = false; delete list[i].offHand; } });
    return b;
  }

  // Adds one rules-catalog option. A second suit of armor or shield starts out carried, not worn; so does a weapon or shield
  // with no free hand for it; an item that needs attunement starts unattuned; plain gear already carried just counts one more.
  function addItem(build, option, context) {
    const b = clone(build), id = refOf(option), list = b.equipment = entries(b), kind = option.kind;
    // gear, and weapons that are not light (javelins, darts), are counted; two light weapons stay two rows, one for each hand
    if (kind === "item" || (kind === "weapon" && !arr(option.properties).includes("light") && list.some(e => e.id === id))) {
      const same = list.find(e => e.id === id && !e.name);
      if (same) { same.quantity = (same.quantity || 1) + 1; return b; }
      list.push({ id }); return b;
    }
    const e = { id };
    if (kind === "armor") { const shield = option.category === "shield", cat = obj(obj(context).catalogs), isShield = x => (arr(cat.armor).find(a => a.id === x.id) || {}).category === "shield";
      if (list.some(x => x.equipped !== false && arr(cat.armor).some(a => a.id === x.id) && isShield(x) === shield)) e.equipped = false; }
    if (kind === "magic-item") {
      if (Array.isArray(option.bonusChoices) && option.bonusChoices.length) e.bonus = option.bonusChoices[0];
      const bases = option.baseItem && arr(option.baseItem.ids).length !== 1 ? baseOptions(option.baseItem, context) : [];
      if (bases.length) e.baseItemId = bases[0].id;
    }
    if (e.equipped !== false) { const need = hands(b, [e], context).entries[0].need, h = hands(b, list, context);
      if (need && h.used + need > h.max) e.equipped = false; }
    list.push(e);
    return b;
  }
  // patch: { equipped, attuned, quantity, bonus, baseItemId, offHand }. Returns { build, warning }: a warning never stops the change.
  // Taking a weapon or shield in hand when both hands are full puts away the first other held items in the list until it fits.
  function setItem(build, index, patch, context) {
    const b = clone(build), list = b.equipment = entries(b), e = list[index], cat = obj(obj(context).catalogs);
    if (!e) return { build };
    let warning = "";
    const armorOf = x => arr(cat.armor).find(a => a.id === x.id || a.id === x.baseItemId);
    for (const [k, v] of Object.entries(obj(patch))) {
      if (k === "equipped") {
        if (v) { delete e.equipped; const mine = armorOf(e); // one suit of armor and one shield at a time: putting one on takes the other off
          if (mine) list.forEach((x, i) => { const other = armorOf(x); if (i !== index && other && (other.category === "shield") === (mine.category === "shield")) x.equipped = false; });
          const h = hands(b, list, context), holding = h.entries.map((x, i) => (x.held || x.over ? x.need : 0)), away = [];
          let total = holding.reduce((n, x) => n + x, 0);
          for (let i = 0; i < list.length && total > h.max; i++) if (i !== index && holding[i]) { list[i].equipped = false; delete list[i].offHand; total -= holding[i]; away.push(h.entries[i].name); }
          if (away.length) warning = "A hero has two hands: " + away.join(" and ") + (away.length > 1 ? " are" : " is") + " now carried, not held."; }
        else { e.equipped = false; delete e.attuned; delete e.offHand; }
      } else if (k === "attuned") {
        if (v) { e.attuned = true; delete e.equipped;
          const n = list.filter(x => x.attuned === true).length;
          if (n > MAX_ATTUNED) warning = "You can be attuned to " + MAX_ATTUNED + " magic items at a time, and this makes " + n + ". End your attunement to another one, or ask your DM."; }
        else delete e.attuned;
      } else if (k === "quantity") { const n = Math.max(1, Math.min(9999, Math.round(Number(v)) || 1)); if (n > 1) e.quantity = n; else delete e.quantity; }
      else if (k === "bonus") { const n = Number(v); if (Number.isInteger(n)) e.bonus = n; }
      else if (k === "baseItemId") { if (v) e.baseItemId = String(v); else delete e.baseItemId; }
      else if (k === "offHand") { if (v) { list.forEach(x => { delete x.offHand; }); e.offHand = true; } else delete e.offHand; }
    }
    return { build: b, warning };
  }
  function removeItem(build, index) { const b = clone(build); b.equipment = entries(b); b.equipment.splice(index, 1); return b; }

  // ---------- starting equipment of the first class ----------
  // [{ options: [{ key, label, items: [{ id | category, qty, choices }] }] }], and the fixed items every member of the class gets
  // build: the hero's, which carries the class when it is one made at home
  const starting = (classId, context, build) => Core.within(build, () => startingOf(classId, context));
  function startingOf(classId, context) {
    const cat = obj(obj(context).catalogs), kit = E().options.startingEquipment(classId), all = [...arr(cat.weapons), ...arr(cat.armor), ...arr(cat.gear), ...arr(cat.tools), ...arr(cat.packs)];
    const name = id => (all.find(x => x.id === id) || {}).name || title(id);
    const inCategory = c => { const def = E().options.equipmentCategories[c]; if (!def) return []; return arr(cat[def.catalog]).filter(x => Object.entries(def.match).every(([k, v]) => x[k] === v)).map(x => ({ id: x.id, name: x.name })); };
    const item = i => (i.category ? { category: i.category, qty: i.qty, label: (i.qty > 1 ? i.qty + " x " : "") + "any " + title(i.category).toLowerCase(), choices: inCategory(i.category) } : { id: i.id, qty: i.qty, label: (i.qty > 1 ? i.qty + " x " : "") + name(i.id) });
    const group = items => { const list = items.map(item); return { items: list, label: list.map(x => x.label).join(" and ") }; };
    return { classId, className: Core.className(classId), choices: kit.choices.map(c => ({ options: c.options.map(o => ({ key: o.key, ifProficient: o.ifProficient, ...group(o.items) })) })), fixed: group(kit.fixed) };
  }
  // selections: one per choice, { key, picks: [ids for the "any ..." items of that option, in order] }. Adds the chosen and the
  // fixed items to the build; nothing is taken away.
  function applyStarting(build, classId, selections, context) {
    const kit = starting(classId, context, build), lists = obj(obj(context).options), found = id => ["weapon", "armor", "item"].flatMap(k => arr(lists[k])).find(o => o.source === "srd" && refOf(o) === id);
    let b = clone(build);
    const give = (items, picks) => { let n = 0; for (const i of items) {
      const id = i.category ? (arr(picks)[n++] || (i.choices[0] || {}).id) : i.id, option = id && found(id);
      if (!option) continue;
      for (let q = 0; q < i.qty; q++) b = addItem(b, option, context);
    } };
    kit.choices.forEach((c, i) => { const sel = obj(arr(selections)[i]), o = c.options.find(x => x.key === sel.key) || c.options[0]; give(o.items, sel.picks); });
    give(kit.fixed.items, []);
    return b;
  }

  // ---------- drawing ----------
  function summaryHtml(derived) {
    const attacks = derived.attacks.map(a => `<div class="eq-atk"><b>${esc(a.name)}</b><span>${a.toHit == null ? "save DC " + esc(a.saveDc) + (a.save ? " " + esc(String(a.save).toUpperCase()) : "") : esc(signed(a.toHit)) + " to hit"}</span><span>${esc(a.damage)} ${esc(a.damageType || "")}</span>${
      a.notes.length ? `<small>${esc(a.notes.join("; "))}</small>` : ""}</div>`).join("");
    return `<div class="eq-sum"><div class="eq-ac"><b>Armor Class ${esc(derived.ac.value)}</b><small>${esc(derived.ac.formula)}</small></div>
      <h4>Attacks <small>${derived.attacksPerAction > 1 ? esc(derived.attacksPerAction) + " attacks each time you take the Attack action" : ""}</small></h4>${attacks}
      <p class="hint">Attuned magic items: ${esc(derived.attunement.used)} of ${esc(derived.attunement.max)}.</p></div>`;
  }
  function rowsHtml(list) {
    if (!list.length) return `<p class="hint">Nothing yet. Add what your hero carries from the lists below.</p>`;
    return list.map(r => `<div class="eq-row${r.active || !r.wearable ? "" : " off"}" data-eq="${r.index}"><span class="eq-name"><b>${r.quantity > 1 ? esc(r.quantity) + " x " : ""}${esc(r.name)}</b>${r.by ? `<small>by ${esc(r.by)}</small>` : ""}${r.note ? `<small>${esc(r.note)}</small>` : ""}${r.manual ? `<small>${esc(r.manual)}</small>` : ""}</span>
      ${r.wearable ? `<label class="bd-tog"><input type="checkbox" data-eq-equipped="${r.index}"${r.equipped ? " checked" : ""}> ${r.kind === "weapon" ? "In hand" : r.kind === "armor" || r.kind === "shield" ? "Wearing" : "Using"}</label>` : ""}
      ${r.requiresAttunement ? `<label class="bd-tog"><input type="checkbox" data-eq-attuned="${r.index}"${r.attuned ? " checked" : ""}> Attuned</label>` : ""}
      ${r.kind === "weapon" && r.equipped ? `<label class="bd-tog"><input type="checkbox" data-eq-offhand="${r.index}"${r.offHand ? " checked" : ""}> Off hand</label>` : ""}
      ${r.bonusChoices ? `<select data-eq-bonus="${r.index}" aria-label="Bonus">${r.bonusChoices.map(n => `<option value="${esc(n)}"${n === r.bonus ? " selected" : ""}>+${esc(n)}</option>`).join("")}</select>` : ""}
      ${r.baseOptions.length ? `<select data-eq-base="${r.index}" aria-label="Made from">${r.baseOptions.map(o => `<option value="${esc(o.id)}"${o.id === r.baseItemId ? " selected" : ""}>${esc(o.name)}</option>`).join("")}</select>` : ""}
      ${!r.wearable ? `<input type="number" min="1" max="9999" value="${esc(r.quantity)}" data-eq-qty="${r.index}" aria-label="How many">` : ""}
      <button type="button" class="mini" data-eq-remove="${r.index}">Remove</button></div>`).join("");
  }
  function pickersHtml(list) {
    return list.map(p => `<div class="bd-group"><h4>${esc(p.label)}</h4><select data-eq-add="${esc(p.id)}" class="bd-select"><option value="">Add from ${esc(p.label.toLowerCase())}...</option>${
      p.options.map(o => `<option value="${esc(o.id)}">${esc(o.name)}${o.source !== "srd" ? " (" + (o.source === "campaign" ? "campaign" : o.source === "homebrew" ? esc(o.by || "homebrew") : "your table") + ")" : ""}${o.hint ? " - " + esc(o.hint.slice(0, 70)) : ""}</option>`).join("")}
      ${p.custom ? `<option value="${Core.CUSTOM}">Add your own...</option>` : ""}</select></div>`).join("");
  }
  function startingHtml(kit, selections) {
    const sel = arr(selections);
    if (!kit.choices.length && !kit.fixed.items.length) return `<p class="hint">Nothing says what a new ${esc(kit.className)} sets out with. Add what your DM gives you from the lists below.</p>`; // (a homebrew class may have none)
    return `<div class="bd-group"><h4>Starting equipment for a ${esc(kit.className)}</h4><p class="hint">What a new ${esc(kit.className)} sets out with. ${kit.choices.length ? "Choose one from each list, then add it all at once." : ""}</p>${
      kit.choices.map((c, i) => { const cur = c.options.find(o => o.key === obj(sel[i]).key) || c.options[0];
        return `<select data-start="${i}" class="bd-select">${c.options.map(o => `<option value="${esc(o.key)}"${o === cur ? " selected" : ""}>${esc(o.label)}${o.ifProficient ? " (if you are trained with it)" : ""}</option>`).join("")}</select>` +
          cur.items.filter(x => x.category).map((x, n) => `<select data-start-pick="${i}" data-n="${n}" class="bd-select" aria-label="${esc(x.label)}">${x.choices.map(o => `<option value="${esc(o.id)}"${o.id === arr(obj(sel[i]).picks)[n] ? " selected" : ""}>${esc(o.name)}</option>`).join("")}</select>`).join(""); }).join("")}
      ${kit.fixed.items.length ? `<p class="hint">And always: ${esc(kit.fixed.label)}.</p>` : ""}<button type="button" data-start-go="1">Add this starting equipment</button></div>`;
  }

  const api = { MAX_ATTUNED, pickers, baseOptions, rows, addItem, setItem, removeItem, settleHands, starting, applyStarting, summaryHtml, rowsHtml, pickersHtml, startingHtml };
  if (node) module.exports = api; else root.BuilderEquipment = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
