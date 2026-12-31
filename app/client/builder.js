// Diabolic VTT - the guided character builder: the screen. A character is built step by step from drop-down lists and
// checklists; every list also offers "Add your own", which stores a custom entry in the rules catalog and selects it. The
// numbers shown are derived in the page with the same engine the server uses when the sheet is saved (/engine/bundle.js).
// Nothing is saved until "Save character" is tapped. What can be chosen lives in builder-core.js, builder-spells.js and
// builder-equipment.js; this file only draws and listens. Everything written into the page goes through esc, numbers too: a
// derived sheet is worked out from a build that any screen may have sent.
const Builder = (() => {
  const C = BuilderCore, S = BuilderSpells, Q = BuilderEquipment, esc = C.esc;
  const SRD_FILES = ["weapons", "armor", "gear", "tools", "packs", "magic-items", "spells", "feats", "conditions"];
  const LIST_KINDS = ["weapon", "armor", "item", "magic-item", "spell", "feat", "race", "class", "background"];
  let data = null, loading = null; // the rule lists, fetched once: { srd, options: { kind: [...] }, ctx }
  let B = null;                    // the open draft: { sheet, build, derived, step, steps, ui, ... }
  const engine = () => (typeof DiabolicEngine === "undefined" ? null : DiabolicEngine);
  const STORY_KEYS = Object.keys(SheetSync.STORY).filter(k => k !== "background" && k !== "profs"); // the story boxes somebody types; those two come from the build
  // the screen's connection goes with it: on a table with a DM passphrase, only the DM's screen is given the DM's own entries
  const json = async url => { const r = await fetch(url, { headers: typeof connection === "string" && connection ? { "X-Connection": connection } : {} }); if (!r.ok) throw new Error(url + " answered " + r.status); return r.json(); };
  // (what a homebrew spell does is read from its text, as with those of the free rules: build-sheet.js spellOf)
  const listUrl = kind => `/api/rules-catalog?kind=${kind}&replaced=1${kind === "spell" ? "&text=own" : ""}${isDM() ? "&role=dm" : ""}`;
  // The option lists and entries: the server's, or on a page with no game the page's own (characters-host.js BuilderLists).
  const lists = typeof BuilderLists === "undefined" ? null : BuilderLists;
  const optionsOf = async kind => (lists ? lists.options(kind) : (await json(listUrl(kind))).options);
  const entryOf = id => (lists ? lists.entry(id) : json(`/api/rules-catalog/entry?id=${encodeURIComponent(id)}${isDM() ? "&role=dm" : ""}`));
  function recontext() {
    const extras = engine().buildSheet.EXTRA_KINDS.flatMap(k => data.options[k].filter(o => o.source !== "srd"));
    data.ctx = { catalogs: engine().buildSheet.catalogsFor(data.srd, extras), lists: data.options, options: data.options };
  }
  function load() {
    if (data) return Promise.resolve(data);
    if (!loading) loading = (async () => {
      if (!engine()) throw new Error("The rules engine did not load.");
      const [files, lists] = await Promise.all([Promise.all(SRD_FILES.map(f => json("/srd/" + f + ".json"))), Promise.all(LIST_KINDS.map(optionsOf))]);
      data = { srd: Object.fromEntries(SRD_FILES.map((f, i) => [f, files[i]])), options: Object.fromEntries(LIST_KINDS.map((k, i) => [k, lists[i]])) };
      recontext();
      return data;
    })().catch(e => { loading = null; throw e; });
    return loading;
  }
  // somebody added, changed or removed a custom entry: fetch that list again, here and on every other screen
  async function catalogChanged(kind) {
    if (!data || !LIST_KINDS.includes(kind)) return;
    try { data.options[kind] = await optionsOf(kind); recontext(); } catch { return; }
    if (B && !document.querySelector("#bdForm")) render();
  }
  let lastDerived = { key: "", ctx: null, derived: null }; // the sheet asks for the same build many times while it draws
  function derivedOf(sheet) {
    if (!data || !sheet) return null;
    if (!sheet.build) return quickDerived(sheet);
    const key = JSON.stringify(sheet.build);
    if (lastDerived.key !== key || lastDerived.ctx !== data.ctx) lastDerived = { key, ctx: data.ctx, derived: C.derive(sheet.build, data.ctx.catalogs).derived || null };
    return lastDerived.derived;
  }
  // A quick-made hero's spells and slots (engine/hero-spells.js): the same engine on its classes, levels and ability scores.
  // Only its magic is there; everything else on such a sheet stays hand-filled. null: a sheet without it.
  let lastQuick = { key: "", ctx: null, derived: null };
  function quickDerived(sheet) {
    if (!sheet.casting && !sheet.growth) return null;
    const build = engine().heroSpells.buildOf(sheet), key = JSON.stringify(build);
    if (lastQuick.key !== key || lastQuick.ctx !== data.ctx) { let derived = null; try { derived = engine().heroSpells.derivedOf(sheet, data.ctx.catalogs); } catch {} lastQuick = { key, ctx: data.ctx, derived }; }
    return lastQuick.derived;
  }
  // What a hero can cast now, for the buttons under My hero. null: no magic on the sheet, or the lists are not here yet (load()).
  function spellsOf(sheet) {
    const derived = derivedOf(sheet); if (!derived) return null;
    return { counters: S.counters(derived, sheet.play).filter(t => t.group !== "feature"), spells: engine().heroSpells.list(derived, sheet.play, data.ctx.catalogs), open: sheet.build ? 0 : S.status(quickBuild(sheet), derived, data.ctx).todo };
  }
  const quickBuild = sheet => engine().heroSpells.buildOf(sheet);
  const spellText = id => { const s = data && data.ctx.catalogs.spells.find(x => x.id === id); return s ? [...(s.description || []), ...(s.higherLevels ? ["At higher levels: " + s.higherLevels] : [])] : []; };

  // ---------- opening ----------
  // Quick or guided: asked whenever a new character is started. `quick` runs the flow that was there before, unchanged.
  // A server that offers no guided builder (capabilities.js) goes straight to the quick way, so nobody is left without a hero.
  const offered = () => typeof Capabilities !== "object" || Capabilities.on("characters");
  function choose(quick, guided) {
    if (!offered()) return quick();
    const box = document.createElement("div"); box.id = "wiz";
    box.innerHTML = `<div class="tm-card"><h2>New character</h2>
      <button type="button" class="mh-big go" data-how="quick">Quick<small>Pick a class and play in a minute. The numbers are filled in for a level 1 hero.</small></button>
      <button type="button" class="mh-big" data-how="guided">Guided<small>Choose race, class, background, skills, equipment and spells step by step, at any level. Everything is worked out for you.</small></button>
      <button type="button" class="ghost" data-how="cancel">Cancel</button></div>`;
    document.body.appendChild(box);
    box.onclick = e => { const b = e.target.closest("[data-how]"); if (!b) return; box.remove(); if (b.dataset.how === "quick") quick(); if (b.dataset.how === "guided") create(guided); };
  }
  function create(opts = {}) {
    const dm = isDM();
    const sheet = { id: newId(), name: dm ? "" : me.name, level: 1, hp: 10, hpMax: 10, ac: 10, speed: 30, abil: {}, saves: {}, skills: {}, attacks: [], death: { s: 0, f: 0 } };
    return open(sheet, { isNew: true, ...opts });
  }
  async function open(sheet, opts = {}) {
    if (B) return;
    try { await load(); } catch (e) { return toast("The character builder could not load its lists. " + e.message, "bad"); }
    B = { sheet: structuredClone(sheet), build: sheet.build ? structuredClone(sheet.build) : C.newBuild(), isNew: !!opts.isNew, rebuild: !sheet.build && !opts.isNew, step: opts.step || "race",
      ui: { spells: {}, start: [] }, message: "", story: {} };
    const box = document.createElement("div"); box.id = "bd";
    box.innerHTML = `<div class="bd-card"><header class="bd-top"><input id="bdName" maxlength="40" placeholder="Character name" aria-label="Character name" value="${esc(sheet.name || "")}">
      <button type="button" id="bdClose" title="Close without saving" aria-label="Close the builder without saving">✕</button><div id="bdSum"></div></header>
      <nav id="bdSteps" aria-label="Steps"></nav><div id="bdMsg" role="status"></div><main id="bdBody"></main>
      <footer class="bd-foot"><button type="button" id="bdBack">Back</button><button type="button" id="bdNext">Next</button><button type="button" id="bdSave" class="go">Save character</button></footer></div>`;
    document.body.appendChild(box);
    box.addEventListener("change", onChange); box.addEventListener("click", onClick); box.addEventListener("input", onInput);
    render();
  }
  function close() { const box = document.querySelector("#bd"); if (box) box.remove(); B = null; }

  // ---------- drawing ----------
  function change(fn) {
    try {
      const out = fn(B.build), next = out && out.build ? out.build : out;
      B.message = (out && (out.error || out.warning)) || "";
      if (next && next !== B.build) { const check = C.derive(next, data.ctx.catalogs); if (check.error) B.message = "That cannot be chosen (" + check.error + ")."; else B.build = next; }
    } catch (e) { B.message = e.message; }
    render();
  }
  function render() {
    if (!B) return;
    const body = document.querySelector("#bdBody"), scroll = body.scrollTop, active = document.activeElement, refocus = active && active.dataset && active.dataset.filter ? `[data-filter="${active.dataset.filter}"]` : active && active.id === "bdInv" ? "#bdInv" : "";
    const { derived, error } = C.derive(B.build, data.ctx.catalogs);
    if (error) { body.innerHTML = `<p class="bd-warn">That choice cannot be worked out (${esc(error)}).</p>`; return; }
    B.derived = derived;
    const card = document.querySelector("#bd .bd-card"); card?.classList?.toggle?.("wide", B.step === "review"); // the last step shows the whole sheet: room for its three columns
    const sp = S.status(B.build, derived, data.ctx);
    B.views = sp.views;
    B.steps = C.steps(B.build, derived, data.ctx, { spells: sp.todo, showSpells: sp.show }).filter(s => s.show);
    if (!B.steps.some(s => s.id === B.step)) B.step = "review";
    const at = B.steps.findIndex(s => s.id === B.step);
    document.querySelector("#bdSteps").innerHTML = B.steps.map((s, i) => `<button type="button" data-step="${s.id}" class="${s.id === B.step ? "on" : ""}"${s.id === B.step ? ' aria-current="step"' : ""}><span>${i + 1}. ${esc(s.label)}</span>${
      s.id !== "review" && s.todo ? `<i class="bd-badge" title="Choices still to make">${esc(s.todo)}</i>` : s.warnings.length ? `<i class="bd-badge warn" title="Something to check">!</i>` : ""}</button>`).join("");
    document.querySelector("#bdSum").innerHTML = `<b>Level ${esc(derived.level)} ${esc(derived.race.name)} ${esc(derived.classes.map(c => c.name + (derived.classes.length > 1 ? " " + c.level : "")).join(" / "))}</b>
      <span>Hit points ${esc(derived.hp.max)}</span><span>Armor Class ${esc(derived.ac.value)}</span><span>Speed ${esc(derived.speed)}</span><span>Proficiency ${C.signed(derived.proficiencyBonus)}</span>`;
    // Save pressed with steps still open: what is missing, and one button that fills it in with the class's usual choices
    document.querySelector("#bdMsg").innerHTML = B.needs && B.needs.length ? `<div class="bd-warn bd-needs" role="alert"><p><b>Your hero still needs:</b> ${esc(B.needs.join(", "))}.</p><p><button type="button" id="bdFinish" class="go">Finish for me</button>${isDM() ? ` <button type="button" id="bdAsIs">Save as it is</button>` : ""} <span class="hint">Or go back to the steps marked above and choose yourself.</span></p></div>` : B.message ? `<p class="bd-warn">${esc(B.message)}</p>` : "";
    const step = B.steps[at];
    body.innerHTML = `<h3>${esc(step.label)}</h3>` + DRAW[B.step]() + (B.step !== "review" && step.warnings.length ? `<div class="bd-warn"><b>To check</b>${step.warnings.map(w => `<p>${esc(w)}</p>`).join("")}</div>` : "");
    document.querySelector("#bdBack").disabled = at === 0;
    document.querySelector("#bdNext").hidden = at === B.steps.length - 1;
    body.scrollTop = scroll;
    const again = refocus && document.querySelector("#bd " + refocus);
    if (again) { again.focus(); const n = again.value.length; try { again.setSelectionRange(n, n); } catch {} }
  }
  // The sheet this build makes, as the open sheet of a game shows it (client/standard-sheet.js): the same drawing, with nothing
  // to roll yet. Only the story boxes can be typed in here; they are saved with the character.
  function sheetPreview() {
    const d = B.derived, legacy = engine().derive.toLegacySheet(d, B.build), typed = (document.querySelector("#bdName") || {}).value;
    const s = { ...B.sheet, ...B.story, ...legacy, name: (typed || "").trim() || B.sheet.name || "", hp: legacy.hpMax, temp: 0, death: { s: 0, f: 0 },
      classes: d.classes.map(c => ({ classId: c.id, level: c.level })), build: B.build };
    const pages = StandardSheet.pages(s, d.spells.length > 0);
    return StandardSheet.html(s, { esc, preview: true, storyKeys: storyKeys(), page: B.ui.page, pageList: pages, prof: d.proficiencyBonus,
      bonus: key => { const [kind, arg] = key.split(":"); return HeroCues.derivedBonus(s, kind, arg); },
      slots: { player: B.sheet.owner || (isDM() ? "" : me.name), picture: typeof heroPic === "function" ? heroPic(s, "ss-pic") : "",
        castClass: d.classes.filter(c => d.spellcasting.classes[c.id]).map(c => c.name).join(" / "), spellBook: StandardSheet.spellBook(S.book(d, {}), esc, false) } });
  }
  const storyKeys = () => (B.rebuild ? STORY_KEYS : [...STORY_KEYS, "notes"]); // a rebuild copies the old sheet into the notes itself
  const groupsOf = step => C.groups(B.build, B.derived, data.ctx).filter(g => g.step === step);
  const drawGroups = step => groupsOf(step).map(C.groupHtml).join("");
  const select = (attrs, options, value) => `<select ${attrs} class="bd-select">${options.map(([v, label]) => `<option value="${esc(v)}"${String(v) === String(value) ? " selected" : ""}>${esc(label)}</option>`).join("")}</select>`;
  function nextLevel(classId) {
    try {
      const up = engine().derive.deriveLevelUp(B.build, classId, data.ctx.catalogs), gains = [...up.features, ...(up.subclassFeature ? ["a subclass feature"] : [])];
      return `Level ${up.classLevel} gives: ${gains.join(", ") || "more hit points"}.`;
    } catch { return ""; }
  }
  const DRAW = {
    race: () => drawGroups("race"),
    class() {
      const rows = C.classRows(B.build, B.derived), all = C.classOptions(B.build, B.derived, data.ctx), single = rows.length === 1, total = B.build.advancement.length;
      return `<div class="bd-group"><h4>${single ? "Your class" : "Your classes"}</h4><p class="hint">Your class is what your hero does: it sets hit points, what you are trained with and the features you gain at each level.</p>
        ${single ? select(`data-first-class="${esc(rows[0].classId)}"`, all.map(c => [c.id, c.name]), rows[0].classId) + `<p class="bd-gives"><b>${esc(rows[0].name)} gives:</b> ${esc(C.classHint(rows[0].classId, B.build))}</p>` : ""}
        ${rows.map(r => `<div class="bd-level"><span><b>${esc(r.name)}</b> level ${esc(r.level)}${r.subclassName ? ` <small>${esc(r.subclassName)}</small>` : r.level < r.subclassAt ? ` <small>subclass at level ${esc(r.subclassAt)}</small>` : ""}<small>${esc(nextLevel(r.classId))}</small></span>
          <button type="button" data-level-down="${esc(r.classId)}"${total <= 1 ? " disabled" : ""} aria-label="One level less">−</button><button type="button" data-level-up="${esc(r.classId)}"${total >= 20 ? " disabled" : ""} aria-label="One level more">+</button></div>`).join("")}
        <p class="hint">Character level ${total}. Use + and − to set the level.</p></div>
        ${drawGroups("class")}
        ${all.some(c => c.alone && c.taken) ? `<p class="hint">This class is homebrew. The game works out its numbers; what its features do, you play out with your DM. It cannot be combined with another class yet.</p>` : `<div class="bd-group"><h4>Another class (multiclass)</h4><p class="hint">Optional, and best left until you know the game. A new class starts at level 1 and adds to your total level.</p>
        ${select(`data-add-class="1"`, [["", "Add a class..."], ...all.filter(c => !c.taken && !c.alone).map(c => [c.id, c.name + (c.warning ? " (check with your DM)" : "")])], "")}</div>`}`;
    },
    background: () => drawGroups("background"),
    abilities() {
      const method = B.build.abilityMethod || "manual", rows = C.abilityRows(B.build, B.derived), issues = C.abilityIssues(B.build), cost = C.pointCost(B.build.baseAbilities);
      const control = r => method === "standard" ? select(`data-abil="${r.key}"`, C.STANDARD.map(v => [v, v]), r.base)
        : method === "point-buy" ? `<button type="button" data-pb="${r.key}" data-d="-1" aria-label="Lower">−</button><b class="bd-score">${esc(r.base)}</b><button type="button" data-pb="${r.key}" data-d="1" aria-label="Raise">+</button>`
        : `<input type="number" min="1" max="20" value="${esc(r.base)}" data-abil="${r.key}" aria-label="${esc(r.name)}">`;
      return `<div class="bd-group"><h4>How do you set your scores?</h4>${select(`id="bdMethod"`, [["standard", "Standard set: 15, 14, 13, 12, 10, 8"], ["point-buy", "Point buy: 27 points to spend"], ["manual", "Type them in (rolled dice, or the DM's numbers)"]], method)}
        <p class="hint">${method === "standard" ? "Put each number on one ability. Choosing a number swaps it with the ability that had it." : method === "point-buy" ? `Every score starts at 8. Points left: <b>${cost === null ? "?" : C.POINTS - cost}</b> of ${C.POINTS}.` : "Roll four six-sided dice, drop the lowest, six times, and type the totals here. Or type what your DM gives you."}
        ${method === "standard" ? ` <button type="button" class="mini" data-suggest="1">Place them for my class</button>` : ""}</p>
        ${issues.map(i => `<p class="bd-warn">${esc(i)}</p>`).join("")}
        ${rows.map(r => `<div class="bd-abil"><b>${esc(r.name)}</b><span class="bd-abil-in">${control(r)}</span><small>${r.bonus ? C.signed(r.bonus) + " from race and improvements" : ""}</small><span class="bd-total">${esc(r.score)} <i>(${C.signed(r.mod)})</i></span></div>`).join("")}
        <p class="hint">The last number is your score with everything added; the one in brackets is the modifier you add to rolls.</p></div>`;
    },
    skills: () => drawGroups("skills"),
    options: () => drawGroups("options") || `<p class="hint">Nothing to choose yet.</p>`,
    improvements() {
      const feats = C.featOptions(data.ctx), abil = [["", "Choose..."], ...C.ABILS];
      return `<p class="hint">At some levels you make two ability scores one point better (or one score two points better), or take a feat instead. A score cannot go above 20 this way.</p>` + C.improvementSlots(B.build).map(s => {
        const picks = s.asi ? Object.entries(s.asi).flatMap(([k, n]) => (n === 1 || n === 2 ? Array(n).fill(k) : [])).slice(0, 2) : [], feat = typeof s.feat === "string" ? s.feat : "";
        return `<div class="bd-group" data-imp="${esc(s.index)}"><h4>${esc(s.className)} level ${esc(s.classLevel)} ${s.done ? "" : `<span class="bd-count todo">${s.asi ? "one more point to place" : "not chosen"}</span>`}</h4>
          <label>+1 to ${select(`data-imp-a="${s.index}"`, abil, picks[0] || "")}</label><label>and +1 to ${select(`data-imp-b="${s.index}"`, abil, picks[1] || "")}</label>
          <label>or a feat ${select(`data-imp-feat="${s.index}"`, [["", "No feat"], ...feats.map(f => [f.id, f.name + (f.source === "custom" ? " (your table)" : f.source === "homebrew" ? " (" + (f.by || "homebrew") + ")" : "")]), [C.CUSTOM, "Add your own..."]], feat)}</label>
          ${feat && feats.find(f => f.id === feat) ? `<p class="bd-gives"><b>${esc(feats.find(f => f.id === feat).name)}:</b> ${esc(feats.find(f => f.id === feat).hint)}</p>` : ""}</div>`; }).join("");
    },
    hp() {
      const d = B.derived;
      return `<p class="hint">At level 1 you get the most your hit die can give. For every level after that, take the average, or roll the die and type what you rolled. Your Constitution modifier (${C.signed(d.abilities.con.mod)}) is added to each level.</p>` +
        C.hpRows(B.build, d).map(r => `<div class="bd-abil"><b>Level ${r.index + 1}</b><small>${esc(r.name)} d${esc(r.die)}</small>${r.fixed ? `<span class="bd-total">${esc(r.die)} <i>(full die)</i></span>`
          : `<span class="bd-abil-in"><input type="number" min="1" max="${esc(r.die)}" value="${esc(r.roll ?? "")}" placeholder="${esc(r.average)}" data-hp="${r.index}" aria-label="Roll for level ${r.index + 1}"></span><small>${r.roll == null ? "average " + esc(r.average) : "rolled"}</small>`}</div>`).join("") +
        `<div class="bd-gives"><b>Hit points: ${esc(d.hp.max)}</b> ${esc(d.hp.sources.map(s => s.source + " " + s.value).join(" + "))} · hit dice ${esc(d.hp.hitDiceText)}</div>`;
    },
    equipment() {
      const first = B.build.advancement[0].classId, kit = Q.starting(first, data.ctx, B.build);
      return Q.summaryHtml(B.derived) + `<div class="bd-group"><h4>What you carry</h4>${Q.rowsHtml(Q.rows(B.build, B.derived, data.ctx))}</div>
        <details class="bd-start"${(B.build.equipment || []).length ? "" : " open"}><summary>Starting equipment</summary>${Q.startingHtml(kit, B.ui.start)}</details>
        ${Q.pickersHtml(Q.pickers(data.ctx))}
        <div class="bd-group"><h4>Coins and anything else</h4><textarea id="bdInv" maxlength="1500" placeholder="15 gp, a lucky coin, candy...">${esc(B.build.inventoryNotes || "")}</textarea></div>`;
    },
    spells() {
      const d = B.derived, sc = d.spellcasting, slots = sc.slots.length ? "Spell slots: " + sc.slots.map((n, i) => S.levelName(i + 1) + " " + n).join(", ") + "." : "";
      const others = d.spells.filter(s => !s.classId || (s.source !== "class" && s.source !== "subclass" && !B.views.some(v => v.bonus.some(g => g.key === s.source))));
      return `<p class="bd-gives">${esc(slots)}${sc.pact ? ` Pact slots: ${esc(sc.pact.count)} of ${esc(S.levelName(sc.pact.slotLevel))}, back after a short rest.` : ""}${sc.table === "multiclass" ? " Your classes share these slots; each class still picks its own spells." : ""}</p>` +
        B.views.map(v => S.castingHtml(v, B.ui.spells[v.classId], data.ctx)).join("") +
        (others.length ? `<div class="sp-level"><h4>From your race and other features</h4>${others.map(s => `<div class="sp-row on locked"><span><b>${esc(s.name)}</b><small>${esc(S.levelName(s.level))} · from your ${esc(s.source)}${s.uses ? " · " + esc(s.uses.max) + " a day" : ""}</small></span></div>`).join("")}</div>` : "") +
        (B.views.length ? "" : `<p class="hint">Your class does not cast spells${d.spells.length ? "; these come from elsewhere" : ""}.</p>`);
    },
    review() {
      const d = B.derived;
      const open = B.steps.filter(s => s.id !== "review" && s.todo), over = B.build.overrides || {};
      const field = (key, label, derivedValue) => `<label>${label} <input type="number" data-override="${esc(key)}" value="${esc(over[key] ?? "")}" placeholder="${esc(derivedValue)}"></label>`;
      return (open.length ? `<div class="bd-warn"><b>Still to choose</b>${open.map(s => `<p><button type="button" class="mini" data-step="${esc(s.id)}">${esc(s.label)}</button> ${esc(s.todo)} to pick</p>`).join("")}<p>You can save now and finish later.</p></div>` : `<p class="bd-gives"><b>Everything is chosen.</b> Tap Save character.</p>`) +
        (d.warnings.length ? `<div class="bd-warn"><b>To check</b>${d.warnings.map(w => `<p>${esc(w.message)}</p>`).join("")}</div>` : "") +
        `<p class="hint">This is your hero's sheet. The numbers come from your choices. You can type who your hero is (personality, looks, backstory) now or later on the sheet.</p>
        <div class="bd-sheet">${sheetPreview()}</div>
        <details class="bd-group"><summary>Change a number by hand</summary><p class="hint">Only when your DM says so. Leave a box empty to use the number worked out from your choices (shown in grey).</p>
        ${field("ac", "Armor Class", d.overridden.find(o => o.field === "ac")?.derived ?? d.ac.value)}${field("hpMax", "Maximum hit points", d.overridden.find(o => o.field === "hpMax")?.derived ?? d.hp.max)}${field("speed", "Speed", d.overridden.find(o => o.field === "speed")?.derived ?? d.speed)}</details>`;
    },
  };

  // ---------- "Add your own" ----------
  // A small form for one rules-catalog kind. Saving sends customAdd; the new entry then comes back in that kind's list and
  // is handed to `done` to be selected.
  function customForm(kind, preset, done) {
    const fields = C.formFields(kind), names = { class: "subclass", "magic-item": "magic item", armor: "armor", item: "item" };
    const box = document.createElement("div"); box.id = "bdForm";
    box.innerHTML = `<div class="tm-card"><h2>Add your own ${esc(names[kind] || kind)}</h2><p class="hint">For things from your campaign that are not in the lists. Everyone at the table can pick it afterwards. Only the name is needed.</p>
      ${fields.map(f => `<label class="bd-field${f.type === "check" ? " chk" : ""}">${f.type === "check" ? `<input type="checkbox" data-f="${esc(f.key)}"> ${esc(f.label)}` : esc(f.label) + (
        f.type === "select" ? `<select data-f="${esc(f.key)}">${f.options.map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join("")}</select>`
        : f.type === "area" || f.type === "lines" ? `<textarea data-f="${esc(f.key)}" placeholder="${esc(f.placeholder || "")}"></textarea>`
        : `<input data-f="${esc(f.key)}" type="${f.type === "number" ? "number" : "text"}" ${f.min !== undefined ? `min="${f.min}" max="${f.max}"` : ""} value="${esc(f.value ?? "")}" maxlength="200">`)}</label>`).join("")}
      <p class="bd-warn" id="bdFormErr" role="alert" hidden></p>
      <div class="tm-row"><span></span><button type="button" class="ghost" data-form="cancel">Cancel</button><button type="button" class="go" data-form="save">Add it</button></div></div>`;
    document.querySelector("#bd").appendChild(box);
    const fail = text => { const p = box.querySelector("#bdFormErr"); p.textContent = text; p.hidden = false; };
    box.onclick = async e => {
      const b = e.target.closest("[data-form]"); if (!b) return;
      e.stopPropagation();
      if (b.dataset.form === "cancel") { box.remove(); return render(); }
      const values = {};
      box.querySelectorAll("[data-f]").forEach(el => { values[el.dataset.f] = el.type === "checkbox" ? el.checked : el.value; });
      const entry = C.customEntry(kind, values, preset);
      if (!entry.name) return fail("Give it a name first.");
      b.disabled = true;
      try {
        const r = await send({ type: "customAdd", entry });
        if (!r.ok) { b.disabled = false; return fail(await (typeof refusalText==="function"?refusalText:x=>x.text())(r)); }
        data.options[kind] = await optionsOf(kind); recontext();
        const made = data.options[kind].filter(o => o.source === "custom" && o.name.toLowerCase() === entry.name.toLowerCase().trim()).pop();
        box.remove();
        if (made) done(made); else render();
      } catch { b.disabled = false; fail("Could not save it. Try again."); }
    };
    box.addEventListener("change", e => e.stopPropagation()); box.addEventListener("input", e => e.stopPropagation());
    box.querySelector("[data-f]").focus();
  }
  const groupByKey = key => C.groups(B.build, B.derived, data.ctx).find(g => g.key === key);
  function customForGroup(g) {
    customForm(g.custom, g.preset, made => change(b => (g.count === 1 ? C.setChoice(b, g.key, [made.id], data.ctx) : C.toggle(b, groupByKey(g.key) || g, made.id, true, data.ctx))));
  }
  async function lookup(id) { // read a spell: its text from the rules catalog
    const full = /:/.test(id) ? id : "srd-5-1:spell:" + id;
    try {
      const e = await entryOf(full), box = document.createElement("div"); box.id = "bdForm";
      box.innerHTML = `<div class="tm-card"><h2>${esc(e.name)}</h2><p class="hint">${esc([S.levelName(e.level || 0), e.school, e.castingTime, e.range, e.duration, (e.components || []).join(" ")].filter(Boolean).join(" · "))}</p>
        ${esc(e.text || "No description.").split("\n\n").map(p => `<p>${p}</p>`).join("")}<button type="button" class="go">Close</button></div>`;
      box.onclick = ev => { ev.stopPropagation(); if (ev.target.tagName === "BUTTON" || ev.target === box) box.remove(); };
      (document.querySelector("#bd") || document.body).appendChild(box);
    } catch { toast("That spell's text could not be loaded.", "bad"); }
  }

  // ---------- listening ----------
  function onChange(e) {
    const t = e.target, d = t.dataset;
    if (!B || t.id === "bdName" || d.k) return; // a box of the sheet on the last step is taken as it is typed (onInput)
    if (d.group) {
      const g = groupByKey(d.group); if (!g) return render();
      if (t.tagName === "SELECT") return t.value === C.CUSTOM ? customForGroup(g) : change(b => C.setChoice(b, g.key, t.value ? [t.value] : [], data.ctx));
      return change(b => C.toggle(b, g, t.value, t.checked, data.ctx));
    }
    if (d.firstClass) return change(b => C.changeClass(b, d.firstClass, t.value, data.ctx));
    if (d.addClass) { const o = C.classOptions(B.build, B.derived).find(c => c.id === t.value); if (!o) return;
      return change(b => ({ build: C.addLevel(b, o.id), warning: o.warning })); }
    if (t.id === "bdMethod") return change(b => C.setAbilityMethod(b, t.value));
    if (d.abil) return change(b => C.setAbility(b, d.abil, t.value));
    if (d.impA !== undefined || d.impB !== undefined) { const i = d.impA ?? d.impB, box = t.closest("[data-imp]"), a = box.querySelector("[data-imp-a]").value, c = box.querySelector("[data-imp-b]").value, asi = {};
      for (const k of [a, c]) if (k) asi[k] = (asi[k] || 0) + 1;
      return change(b => C.setImprovement(b, Number(i), a || c ? { asi } : null)); }
    if (d.impFeat !== undefined) { const i = Number(d.impFeat);
      if (t.value === C.CUSTOM) return customForm("feat", null, made => change(b => C.setImprovement(b, i, { feat: C.refOf(made) })));
      return change(b => C.setImprovement(b, i, t.value ? { feat: t.value } : null)); }
    if (d.hp !== undefined) return change(b => C.setHpRoll(b, Number(d.hp), t.value));
    if (d.override) return change(b => C.setOverride(b, d.override, t.value));
    if (t.id === "bdInv") { B.build = { ...B.build, inventoryNotes: t.value.slice(0, 1500) }; if (!t.value) delete B.build.inventoryNotes; return; }
    // equipment
    if (d.eqAdd) { if (!t.value) return;
      const picker = Q.pickers(data.ctx).find(p => p.id === d.eqAdd);
      if (t.value === C.CUSTOM) return customForm(picker.custom, null, made => change(b => Q.addItem(b, made, data.ctx)));
      const o = picker.options.find(x => x.id === t.value); return o ? change(b => Q.addItem(b, o.entry, data.ctx)) : render(); }
    for (const [key, field] of [["eqEquipped", "equipped"], ["eqAttuned", "attuned"], ["eqOffhand", "offHand"], ["eqBonus", "bonus"], ["eqBase", "baseItemId"], ["eqQty", "quantity"]])
      if (d[key] !== undefined) return change(b => Q.setItem(b, Number(d[key]), { [field]: t.type === "checkbox" ? t.checked : field === "bonus" ? Number(t.value) : t.value }, data.ctx));
    if (d.start !== undefined) { B.ui.start[Number(d.start)] = { key: t.value, picks: [] }; return render(); }
    if (d.startPick !== undefined) { const i = Number(d.startPick), kit = Q.starting(B.build.advancement[0].classId, data.ctx, B.build), sel = B.ui.start[i] = B.ui.start[i] || { key: kit.choices[i].options[0].key, picks: [] }; sel.picks[Number(d.n)] = t.value; return; }
    // spells
    if (d.spell) return change(b => S.toggleSpell(b, B.derived, data.ctx, d.class, d.spell));
    if (d.ready) return change(b => S.toggleSpell(b, B.derived, data.ctx, d.class, d.ready, { prepare: true }));
    if (d.bonus) return t.value ? change(b => S.toggleBonus(b, B.derived, data.ctx, d.class, d.bonus, t.value)) : null;
    if (d.other) return t.value ? change(b => S.toggleSpell(b, B.derived, data.ctx, d.other, t.value, { anyList: true })) : null;
  }
  function onInput(e) {
    const d = e.target.dataset;
    if (B && d.k && storyKeys().includes(d.k)) { B.story[d.k] = e.target.value; return; }
    if (B && d.filter) { (B.ui.spells[d.filter] = B.ui.spells[d.filter] || {}).filter = e.target.value; render(); }
  }
  function onClick(e) {
    const t = e.target.closest("button, [data-step]"), d = t ? t.dataset : {};
    if (!B || !t) return;
    if (t.id === "bdClose") { if (confirm("Close the builder? Choices you have not saved are lost.")) close(); return; }
    if (t.id === "bdSave") return saveAsked(t);
    if (t.id === "bdFinish" || t.id === "bdAsIs") { // the unfinished hero: filled in with the usual choices (or, by the DM, saved as it is)
      if (t.id === "bdFinish") B.build = C.finishBuild(B.build, data.ctx, finishers());
      B.needs = null; render();
      return save(document.querySelector("#bdSave")); // what "Finish for me" could not fill is not asked again
    }
    if (B.needs) B.needs = null; // anything else pressed: the list goes, and is worked out again at the next Save
    if (t.id === "bdBack" || t.id === "bdNext") { const at = B.steps.findIndex(s => s.id === B.step), to = B.steps[at + (t.id === "bdNext" ? 1 : -1)]; if (to) { B.step = to.id; B.message = ""; render(); document.querySelector("#bdBody").scrollTop = 0; } return; }
    if (d.secPick) { B.ui.page = d.secPick; return SheetSections.show(document.querySelector("#bdBody .ss"), d.secPick); } // a page of the sheet on the last step
    if (d.step) { B.step = d.step; B.message = ""; render(); document.querySelector("#bdBody").scrollTop = 0; return; }
    if (d.levelUp) return change(b => C.addLevel(b, d.levelUp));
    if (d.levelDown) return change(b => C.removeLevel(b, d.levelDown));
    if (d.pb) return change(b => C.setAbility(b, d.pb, b.baseAbilities[d.pb] + Number(d.d)));
    if (d.suggest) return change(b => ({ ...b, baseAbilities: C.suggestAbilities(b.advancement[0].classId, b) }));
    if (d.custom && d.for) { const g = groupByKey(d.for); return g ? customForGroup(g) : null; }
    if (d.custom === "spell") return customForm("spell", { classes: [d.class] }, made => change(b => S.toggleSpell(b, B.derived, data.ctx, d.class, C.refOf(made), { anyList: true })));
    if (d.any) { const u = B.ui.spells[d.any] = B.ui.spells[d.any] || {}; u.any = !u.any; return render(); }
    if (d.bonusOff) return change(b => S.toggleBonus(b, B.derived, data.ctx, d.class, d.bonusKey, d.bonusOff));
    if (d.lookup) return lookup(d.lookup);
    if (d.eqRemove !== undefined) return change(b => Q.removeItem(b, Number(d.eqRemove)));
    if (d.startGo) return change(b => Q.applyStarting(b, b.advancement[0].classId, B.ui.start, data.ctx));
  }
  const finishers = () => ({ spells: S, equipment: Q, starter: engine() && engine().heroSpells ? engine().heroSpells.starter : null });
  // A hero with steps left open is not saved without a word: the list of what it still needs, and "Finish for me".
  function saveAsked(button) {
    const needs = C.unfinished(B.build, B.derived, data.ctx, finishers());
    if (needs.length) { B.needs = needs; B.message = ""; return render(); }
    return save(button);
  }
  async function save(button) {
    // The builder changes the build and nothing else. Everything else on the sheet (notes, picture, a name changed elsewhere, the
    // play state with its revision) is taken from the sheet as it is now, not from the copy made when the builder was opened:
    // see BuilderCore.saveSheet. The server can still tell (and say) when the play state has changed since.
    const live = B.isNew ? null : (state.sheets || []).find(x => x.id === B.sheet.id) || null;
    const moved = B.rebuild ? C.rebuildNotes(live || B.sheet) : null; // what was typed on the hand-filled sheet, as text for its Notes
    if (B.rebuild && !confirm("Rebuild this sheet with the guided builder?\n\nClass, race, level, ability scores, Armor Class, maximum hit points, attacks, features, spells and inventory will be replaced by what you chose here. The old text, attack rows included, is copied into Notes. Current hit points, notes and the picture stay." +
      (moved.cut ? "\n\nThe old text is too long to fit in Notes whole: your notes stay, and the copy is cut where the room ends (marked \"cut: too long\"). Copy what you need from the sheet before you go on." : ""))) return;
    const play = live ? Object.fromEntries(["rev", ...SheetSync.PLAY_FIELDS].filter(k => live[k] !== undefined).map(k => [k, structuredClone(live[k])])) : {};
    const sheet = C.saveSheet({ opened: B.sheet, live, play, typed: document.querySelector("#bdName").value.trim(), fallback: isDM() ? "New character" : me.name,
      build: Q.settleHands(B.build, data.ctx), isNew: B.isNew, rebuild: B.rebuild }), name = sheet.name;
    Object.assign(sheet, B.story); // what was typed into the story boxes of the sheet on the last step // a weapon with no free hand is saved as carried
    button.disabled = true; let told = ""; // what the server says about the save, when it says anything
    try {
      const r = await send({ type: "sheet", sheet, ...(B.isNew ? {} : { buildRev: B.sheet.rev }) }); // the revision this build began from: things that came from the party since are kept
      if (!r.ok) { B.message = await (typeof refusalText==="function"?refusalText:x=>x.text())(r); button.disabled = false; return render(); }
      if (typeof sheetReply === "function") sheetReply(r);
      if (r.status === 200) told = (await r.clone().json().catch(() => ({}))).message || "";
    } catch { B.message = "Could not save. Check the connection and try again."; button.disabled = false; return render(); }
    const isNew = B.isNew; close();
    toast(told || (isNew ? `${name} is ready.` : `${name} is saved.`), "good");
    if (isNew && !isDM()) { addSheetOnce(state.sheets = state.sheets || [], { ...sheet, owner: me.name }); switchHero(sheet.id); }
    else if (isNew) toast(`${name} is saved. Open the sheet to choose who it is for.`, "good");
  }

  // ---------- on the character sheet ----------
  // A built sheet shows a button into the builder and its counters, and takes typed numbers as overrides; a hand-filled
  // sheet shows "Rebuild with the guided builder", which does nothing until it is tapped and confirmed.
  const OVERRIDE = SheetSync.OVERRIDE; // the boxes whose typed number is kept as an override: one list, shared with the patch paths
  const FREE = new Set(["name", "hp", "temp", "insp", "conditions", "notes", "death.s", "death.f", ...Object.keys(OVERRIDE), ...STORY_KEYS]);
  function decorateSheet(s) {
    const body = document.querySelector("#sheetBody"), tools = body && body.querySelector(".sh-tools");
    if (!tools || !engine()) return;
    if (offered()) tools.insertAdjacentHTML("afterbegin", s.build ? `<button type="button" id="bdOpen" class="edit" title="Change race, class, level, skills, equipment and spells">Guided builder</button>`
      : `<button type="button" id="bdRebuild" class="edit" title="Choose everything from lists and have the numbers worked out. Nothing changes until you save there.">Rebuild with the guided builder</button>`);
    if (!s.build) return drawQuick(s);
    body.querySelectorAll("[data-k]").forEach(el => { if (!FREE.has(el.dataset.k)) { el.disabled = true; el.classList.add("ro"); } });
    body.querySelectorAll("#addAtk, [data-del], #addCasting" + (offered() ? "" : ", #editClasses")).forEach(el => el.remove()); // "Edit classes" stays: here it opens the builder's class step
    const head = body.querySelector(".sh-head");
    head.insertAdjacentHTML("afterend", `<p class="hint bd-note">This sheet is filled in by the guided builder. ${offered() ? "To change a choice, tap Guided builder." : "The builder is switched off on this server, so its choices stay as they are; the hero plays and gains levels as ever."} A number you type into Armor Class, Max HP, Speed or an ability score is kept as your own; empty the box to get the worked-out number back.</p>`);
    drawCounters(s);
    if (!data) load().then(() => { if (typeof cur !== "undefined" && cur && cur.id === s.id) { drawCounters(cur); computed(); } }).catch(() => {});
  }
  function drawCounters(s) {
    if (!s.build) return drawQuick(s);
    drawBook(s, derivedOf(s));
  }
  // What runs out, in the two places the standard sheet layout has for it: features with a number of uses under Features &
  // Traits (#shTrack), and the spell slots on the Spells page with the spells of each level (#shSpellBook).
  function drawBook(s, d) {
    const box = document.querySelector("#sheetBody #shTrack"), book = document.querySelector("#sheetBody #shSpellBook"), cls = document.querySelector('#sheetBody [data-c="castClass"]');
    if (box) box.innerHTML = d ? S.countersHtml(d, s.play, "features") : "";
    if (book) book.innerHTML = d ? StandardSheet.spellBook(S.book(d, s.play), esc, true) + (S.counters(d, s.play).some(t => t.group === "slot" || t.group === "pact") ? S.restHtml() : "") : "";
    if (cls && d && Object.keys(d.spellcasting.classes).length) cls.textContent = d.classes.filter(c => d.spellcasting.classes[c.id]).map(c => c.name).join(" / ");
  }
  // ----- the Spells section of a quick-made hero: slots with Use and Undo, and the spells, chosen with the builder's own picker -----
  let quickPick = "", quickUi = {}, quickSaid = ""; // the sheet whose picker is open, its filters, and the last answer
  function drawQuick(s) {
    // a hand-filled hero that has grown or added from the rulebooks: its features that run out are counted like a built one's
    if (s.growth) {
      const d = derivedOf(s), box = document.querySelector("#sheetBody #shTrack"); if (box) box.innerHTML = d ? S.countersHtml(d, s.play, "features") : "";
      if (!data) load().then(() => { if (typeof cur !== "undefined" && cur && cur.id === s.id) drawQuick(cur); }).catch(() => {}); // the lists arrive: drawn then
    }
    const sec = document.querySelector('#sheetBody [data-sec="spells"]'); if (!sec || !engine().heroSpells.canCast(s)) return;
    let box = sec.querySelector("#quickSpells");
    if (!box) { sec.querySelector("#shSpellBook").insertAdjacentHTML("afterend", `<div id="quickSpells"></div>`); box = sec.querySelector("#quickSpells");
      box.addEventListener("input", e => { const f = e.target.dataset.filter; if (f && cur) { (quickUi[f] = quickUi[f] || {}).filter = e.target.value; drawQuick(cur); const again = box.querySelector(`[data-filter="${f}"]`); if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); } } });
      box.addEventListener("change", e => quickChange(e.target)); }
    // a hero saved before quick-made heroes had spell buttons: nothing changes until this is tapped
    if (!s.casting) { box.innerHTML = `<button type="button" class="mini" data-quick="start">Add spell slots and spell buttons</button><p class="hint">Fills in good spells for this hero's classes and levels. You can change them. Nothing else on the sheet changes.</p>`; return; }
    const derived = derivedOf(s);
    if (!derived) { box.innerHTML = `<p class="hint">${data ? "The spells could not be worked out." : "Loading the spells..."}</p>`; if (!data) load().then(() => { if (typeof cur !== "undefined" && cur && cur.id === s.id) drawQuick(cur); }).catch(() => { box.innerHTML = `<p class="hint">The spell lists could not be loaded.</p>`; }); return; }
    const st = S.status(quickBuild(s), derived, data.ctx), picking = quickPick === s.id;
    if (!st.views.length) { box.innerHTML = `<p class="hint">This hero casts no spells yet. Spells come at a higher level.</p>`; return; }
    drawBook(s, derived); // the slots and the chosen spells, level by level
    box.innerHTML = `${st.todo ? `<p class="hint"><b>You can still choose ${esc(st.todo)}.</b></p><button type="button" class="mini" data-quick="fill">Choose for me</button>` : ""}
      <button type="button" class="mini" data-quick="pick" aria-expanded="${picking}">${picking ? "Done choosing" : "Choose spells"}</button>
      <p class="hint">The Cast buttons are under <b>My hero</b>.</p>${quickSaid ? `<p class="bd-warn" role="status">${esc(quickSaid)}</p>` : ""}
      ${picking ? `<div class="qs-pick">${st.views.map(v => S.castingHtml(v, quickUi[v.classId], data.ctx)).join("")}</div>` : ""}`;
    box.querySelectorAll("[data-custom]").forEach(b => b.remove()); // a spell of the table's own needs the guided builder's form
  }
  function quickSet(out) {
    quickSaid = (out && out.error) || "";
    if (out && out.build && !out.error) { cur.casting = { spells: out.build.spells }; changed("casting"); }
    drawQuick(cur);
  }
  function quickChange(t) {
    const d = t.dataset || {}, derived = cur && derivedOf(cur); if (!derived) return;
    const b = quickBuild(cur), id = d.class;
    if (d.spell) return quickSet(S.toggleSpell(b, derived, data.ctx, id, d.spell));
    if (d.ready) return quickSet(S.toggleSpell(b, derived, data.ctx, id, d.ready, { prepare: true }));
    if (d.bonus && t.value) return quickSet(S.toggleBonus(b, derived, data.ctx, id, d.bonus, t.value));
    if (d.other && t.value) return quickSet(S.toggleSpell(b, derived, data.ctx, d.other, t.value, { anyList: true }));
  }
  function quickClick(t, s) {
    const d = t.dataset || {};
    if (d.quick === "start") { s.casting = { auto: true }; changed("casting"); if (typeof flush === "function") flush(); s.casting = { spells: [] }; load().then(() => drawQuick(cur || s)).catch(() => {}); return true; }
    if (!s.casting) return false;
    if (d.quick === "pick") { quickPick = quickPick === s.id ? "" : s.id; quickSaid = ""; drawQuick(s); return true; }
    if (d.quick === "fill") { quickSet({ build: { spells: engine().heroSpells.starter(s, data.ctx.catalogs, s.casting.spells || []) } }); return true; }
    if (d.any) { const u = quickUi[d.any] = quickUi[d.any] || {}; u.any = !u.any; drawQuick(s); return true; }
    if (d.bonusOff) { quickSet(S.toggleBonus(quickBuild(s), derivedOf(s), data.ctx, d.class, d.bonusKey, d.bonusOff)); return true; }
    if (d.lookup) { lookup(d.lookup); return true; }
    return false;
  }
  // typing into a derived number on a built sheet: stored as an override. True when the input was handled here.
  function sheetInput(s, k, el) {
    if (!s.build) return false;
    if (!OVERRIDE[k]) return !FREE.has(k);
    s.build = C.setOverride(s.build, OVERRIDE[k], el.value);
    return false; // the sheet's own handler still shows the typed number
  }
  // The bonus of a roll on a built sheet, with everything the derived sheet knows (items, half proficiency, auras). null: not
  // a built sheet, or the lists are not loaded yet, and the sheet's own sum is used.
  // The numbers are the ones the server stores with the sheet (rollBonuses in engine/derive-sheet.js), read the same way
  // (HeroCues.derivedBonus), so the sheet, the hero panel and the initiative tracker agree.
  function bonus(s, kind, arg) {
    const d = derivedOf(s); if (!d) return null;
    return HeroCues.derivedBonus({ build: s.build, rolls: engine().derive.rollBonuses(d) }, kind, arg);
  }
  function sheetClick(t, s) {
    const d = t.dataset || {};
    if (t.id === "bdOpen" || t.id === "bdRebuild") { if (typeof flush === "function") flush(); open(s); return true; }
    // on a built sheet the class levels live in the build: "Edit classes" opens the builder at its class step
    if (t.id === "editClasses" && s.build) { if (typeof flush === "function") flush(); open(s, { step: "class" }); return true; }
    if (d.lookup && s.build) { lookup(d.lookup); return true; } // "What does it do?" next to a spell on the Spells page
    if (!s.build && quickClick(t, s)) return true;
    if (!(s.build || s.casting || s.growth) || !(d.trkUse || d.trkBack || d.trkRest)) return false;
    // A long rest is the hero panel's long rest: full hit points, no temporary ones, death saves cleared and every counter
    // back. Sent as the rest itself, and worked out by the server on the sheet as it is at that moment.
    if (d.trkRest === "long") {
      if (typeof isDM === "function" && !isDM() && typeof state === "object" && state && state.restOff && state.restOff.long) { if (typeof toast === "function") toast(state.restOff.long, "bad"); return; }
      if (typeof isDM === "function" && !isDM() && typeof state === "object" && state && (state.tokens || []).some(t => t.sheetId === s.id && (state.init || {})[t.map])) { if (typeof toast === "function") toast("You can rest when the fight is over.", "bad"); return; }
      if (typeof flush === "function") flush();
      SheetSync.longRest(s); send({ type: "sheetRest", id: s.id });
      if (typeof drawSheet === "function") drawSheet(); else drawCounters(s);
      return true;
    }
    const derived = derivedOf(s); if (!derived) return true;
    const was = (s.play || {}).used || {};
    s.play = d.trkRest ? S.rest(s.play, derived, d.trkRest) : S.useCounter(s.play, derived, d.trkUse || d.trkBack, d.trkUse ? 1 : -1);
    // only the counters that moved are sent, each as its new count
    const now = s.play.used || {}, moved = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(k => (was[k] || 0) !== (now[k] || 0));
    drawCounters(s); changed(...moved.map(k => "play.used." + k));
    return true;
  }

  // ---------- "New character": Quick or Guided ----------
  // (the Character Builder page has neither: it opens the builder itself)
  if (typeof heroWizard === "function") {
    const quickNew = document.querySelector("#newChar").onclick;
    document.querySelector("#newChar").onclick = () => choose(quickNew, {});
    const quickWizard = heroWizard;
    heroWizard = function (opts) { choose(() => quickWizard(opts), {}); }; // "Make a new hero" and the DM's "Build a character"
  }

  const canCast = s => !!engine() && !!s && !s.build && engine().heroSpells.canCast(s); // a quick-made hero whose classes cast spells
  return { load, open, create, choose, close, catalogChanged, decorateSheet, canCast, sheetInput, sheetClick, derivedOf, spellsOf, spellText, bonus, refreshCounters: drawCounters };
})();
