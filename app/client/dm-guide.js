// Diabolic VTT - the DM's step-by-step guide (content/dm-guide.json, engine/dm-guide.js; docs/dm-guide.md). With a guide the
// DM's left panel shows one short step at a time and folds the rest under "More". Every button, and every feature named in a
// line (Combat, Map, Tokens...), goes to that feature, marks it for a moment and leaves "Back to the guide" on screen. Each
// group keeps its own place, saved with the game. Players see nothing of it.
const DmGuide = (() => {
  let group = 0, drawn = "", more = false;
  const byId = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const button = (text, cls, act) => { const b = el("button", cls, text); b.type = "button"; b.onclick = act; return b; };
  const guide = () => (isDM() && typeof catalog === "object" && catalog && catalog.guide) || null;
  const heroes = () => (state.sheets || []).filter(s => !s.role);
  const teams = () => [...new Set(heroes().map(s => (state.teams || {})[s.id] || 1))].sort((a, b) => a - b);
  const members = () => heroes().filter(s => ((state.teams || {})[s.id] || 1) === group);
  const indexOf = g => Math.max(0, g.steps.findIndex(s => s.id === (state.guideAt || {})[group]));
  const go = id => send({ type: "guide", group, step: id });
  const mapName = url => ((catalog.maps || []).find(m => m.url === url) || {}).name || "";

  // mark what a button led to, and offer the way back
  function show(target) {
    for (const old of document.querySelectorAll(".guide-mark")) old.classList.remove("guide-mark");
    byId("guideBack").hidden = false;
    if (!target) return;
    target.classList.add("guide-mark");
    if (target.scrollIntoView) target.scrollIntoView({ block: "nearest" });
    setTimeout(() => target.classList.remove("guide-mark"), 3500);
  }
  // a section of the Scene panel: the other tools are unfolded and the panel is opened there
  function section(id) { more = true; drawn = ""; render(); if (typeof UiNav === "object") UiNav.openScene(id); show(byId(id)); }
  function sideTab(name, target) {
    showTab(name);
    if (phone()) drawer(true); else if (document.body.classList.contains("menu-closed")) menuOpen(true);
    show((target && byId(target)) || document.querySelector(`#tabs button[data-tab="${name}"]`));
  }
  function back() {
    byId("guideBack").hidden = true; more = false; drawn = "";
    for (const d of document.querySelectorAll("dialog[open]")) d.close();
    if (typeof dismissMonsterPanel === "function") dismissMonsterPanel(); // the monster card lies over the map
    sceneOpen(true); render(); byId("dmGuide").scrollIntoView({ block: "start" });
  }
  const lookAt = url => { if (url && url !== viewMap()) jumpTo(url); };
  function follow(b, step) {
    if (b.type === "travel") { VillageTravelPanel.open(); show(byId("villageBody")); }
    else if (b.type === "map") { lookAt(b.ref); sideTab("map", "maps"); }
    else if (b.type === "event") { lookAt(step.map); more = true; drawn = ""; render(); AreaEventsPanel.open(b.ref); show(byId("areaEventsBox")); }
    else if (b.type === "monsters") {
      lookAt(step.map); sideTab("tokens", "palette");
      const pick = byId("monsters");
      if (pick && [...pick.options].some(o => o.value === b.ref)) { pick.value = b.ref; pick.dispatchEvent(new Event("change")); }
      const token = [...document.querySelectorAll("#palette .pal")].find(p => p.title === b.ref);
      if (token) { token.hidden = false; show(token); }
    } else if (b.type === "combat") { lookAt(step.map); sideTab("combat", "initAsk"); }
    else if (b.type === "attacks") { lookAt(step.map); section("monsterCombat"); }
    else if (b.type === "roll") { lookAt(step.map); section("encounterControls"); }
    else if (b.type === "sheets") sideTab("party");
    else if (b.type === "give") { Given.choose("item", b.ref, "Give " + b.ref + " to..."); show(byId("audienceBody")); }
    else if (b.type === "picture") { Given.choose("picture", b.ref, b.label); show(byId("audienceBody")); }
    else if (b.type === "note") { section("referenceBox"); openRefNote(b.ref); }
  }
  // The features a line may name, each with where it is. Written with a capital they are links ("initiative" either way).
  function features() {
    const list = [
      [/Travel map/, () => follow({ type: "travel" }), () => !!state.travel],
      [/Monster combat|Monster attacks/, step => follow({ type: "attacks" }, step)],
      [/Ask a hero to roll|Roll request/, step => follow({ type: "roll" }, step)],
      [/[Ii]nitiative|Combat/, step => follow({ type: "combat" }, step)],
      [/Characters|Character sheets?/, () => sideTab("party")],
      [/Tokens/, () => sideTab("tokens", "palette")],
      [/Chat/, () => sideTab("chat", "log")],
      [/Dice/, () => { UiNav.openDice(); show(byId("diceBtn")); }],
      [/Map/, step => follow(step.map ? { type: "map", ref: step.map } : { type: "map" }, step)],
      [/Events/, () => section("areaEventsBox")],
      [/Notes/, () => section("referenceBox")],
      [/Groups/, () => section("lairGroups")]
    ];
    return list.filter(f => !f[2] || f[2]());
  }
  // a line as text and links: feature names, and the creatures of the step's fight
  function line(tag, text, step) {
    const node = el(tag);
    const list = [...(step.fight?.creatures || []).map(c => [new RegExp(c.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "s?"), () => follow({ type: "monsters", ref: c.name }, step)]), ...features()];
    const re = new RegExp("\\b(" + list.map(f => f[0].source).join("|") + ")\\b", "g");
    let from = 0;
    for (const m of text.matchAll(re)) {
      const f = list.find(x => new RegExp("^(?:" + x[0].source + ")$").test(m[0]));
      if (!f) continue;
      node.append(text.slice(from, m.index), button(m[0], "guide-link", () => f[1](step)));
      from = m.index + m[0].length;
    }
    node.append(text.slice(from));
    return node;
  }
  // the fight: the monsters of the step's map as they stand now, and what the DM does with them
  function fight(step) {
    const box = el("div", "guide-fight"), f = step.fight;
    box.append(el("h4", "", "Fight"));
    if (f.when) box.append(line("p", f.when, step));
    const here = step.map ? (state.tokens || []).filter(t => t.map === step.map && !t.sheetId && (t.kind === "monster" || t.kind === "villain")) : [];
    if (here.length) {
      const count = new Map();
      for (const t of here) { const k = t.name + (t.hidden ? " (hidden)" : ""); count.set(k, (count.get(k) || 0) + 1); }
      box.append(el("p", "", "On this map: " + [...count].map(([n, c]) => c + " × " + n).join(", ") + "."));
      const hidden = here.filter(t => t.hidden);
      if (hidden.length) box.append(button("Show the monsters to the players", "mini", () => { lookAt(step.map); for (const t of hidden) send({ type: "update", id: t.id, hidden: false }); show(byId("map")); }));
    }
    for (const c of f.creatures) box.append(button("Place " + c.name, "mini", () => follow({ type: "monsters", ref: c.name }, step)));
    box.append(line("p", "Stats lock when you roll initiative.", step));
    box.append(button("Go to initiative", "mini enc", () => follow({ type: "combat" }, step)));
    const level = SheetRoles.partyLevel(members()); // the average, as the monsters are built
    for (const c of f.creatures) {
      const powers = c.powers.filter(p => p.level <= level);
      if (c.attacks.length || powers.length) box.append(line("p", c.name + " on its turn: " + c.attacks.join(" or ") + (powers.length ? ". Or: " + powers.map(p => p.name + (p.once ? " (once)" : "")).join(", ") : "") + ".", step));
    }
    for (const t of f.turn) box.append(line("p", t, step));
    box.append(button("Monster attacks", "mini", () => follow({ type: "attacks" }, step)));
    if (f.end.length) { box.append(el("h4", "", "When it ends")); const ul = el("ul"); for (const t of f.end) ul.append(line("li", t, step)); box.append(ul); }
    return box;
  }
  function body(g) {
    const i = indexOf(g), step = g.steps[i], out = [];
    const groups = teams();
    if (groups.length > 1) {
      const tabs = el("div", "guide-row");
      for (const n of groups) { const b = button("Group " + n, "mini" + (n === group ? " on" : ""), () => { group = n; drawn = ""; render(); }); b.setAttribute("aria-pressed", String(n === group)); tabs.append(b); }
      out.push(tabs);
    }
    const jump = el("select"); jump.setAttribute("aria-label", "Go to a step");
    let part = null, list = jump;
    g.steps.forEach((s, n) => {
      if (s.part !== part) { part = s.part; list = document.createElement("optgroup"); list.label = part; jump.append(list); }
      const o = el("option", "", (n + 1) + ". " + s.title); o.value = s.id; o.selected = n === i; list.append(o);
    });
    jump.onchange = () => { jump.blur(); go(jump.value); };
    out.push(jump, el("h3", "", step.title));
    const at = members().length ? members()[0].room : null;
    if (step.mapName) out.push(el("p", "guide-where", "Where: " + step.mapName + "." + (at && at !== step.map && mapName(at) ? " The heroes are on " + mapName(at) + "." : "")));
    if (step.map) out.push(button("Show this map", "mini", () => follow({ type: "map", ref: step.map }, step)));
    if (step.map && at !== step.map && members().length) out.push(button((groups.length > 1 ? "Send group " + group : "Send the party") + " there", "mini enc", async () => { if (!mayMeet(step.map, members().map(s => s.id))) return; const r = await sendTold({ type: "teamRoom", group, url: step.map }); if (r.ok) lookAt(step.map); }));
    if (step.say) { out.push(el("h4", "", "Read aloud")); out.push(el("blockquote", "guide-say", step.say)); }
    if (step.do.length) { out.push(el("h4", "", "Do")); const ul = el("ul"); for (const t of step.do) ul.append(line("li", t, step)); out.push(ul); }
    for (const b of step.buttons) out.push(button(b.label, "mini guide-go", () => follow(b, step)));
    if (step.fight) out.push(fight(step));
    const nav = el("div", "guide-row guide-nav");
    const prev = button("Back", "mini", () => go(g.steps[i - 1].id)); prev.disabled = i === 0;
    const next = button(i === g.steps.length - 1 ? "Done" : "Next step", "enc", () => go(g.steps[i + 1].id)); next.disabled = i === g.steps.length - 1;
    nav.append(prev, el("span", "", "Step " + (i + 1) + " of " + g.steps.length), next);
    out.push(nav, button(more ? "Hide the other tools" : "More", "mini guide-more", () => { more = !more; drawn = ""; render(); }));
    return out;
  }
  // with a guide, the panel is the guide alone until the DM asks for more (the map builder's mode keeps its tools)
  function fold() {
    const scene = byId("scene");
    if (scene) scene.classList.toggle("guide-only", !!guide() && !more && scene.dataset.dmMode !== "build");
  }
  function render() {
    const box = byId("dmGuide");
    if (!box) return;
    const g = guide();
    box.hidden = !g;
    fold();
    if (!g) { byId("guideBack").hidden = true; return; }
    if (!teams().includes(group)) group = teams()[0] || 1;
    const step = g.steps[indexOf(g)];
    const key = JSON.stringify([group, more, step, teams(), state.guideAt, !!state.travel, members().map(s => [s.room, s.level]), (state.tokens || []).filter(t => t.map === step.map && !t.sheetId).map(t => [t.name, t.hidden])]);
    if (key === drawn || (box.contains(document.activeElement) && document.activeElement.tagName === "SELECT")) return;
    drawn = key;
    box.replaceChildren(...body(g));
  }
  if (typeof document === "object" && byId("guideBack")) byId("guideBack").onclick = back;
  // a button that opens a place in the Scene panel (ui-navigation.js) shows the tools the guide keeps folded away
  function unfold() { if (more) return; more = true; drawn = ""; render(); }
  return { render, back, unfold };
})();
// drawn with everything else a state update redraws (app.js renderAll), after the DM's modes have set theirs
if (typeof renderAll === "function") renderAll = (base => function () { base(); DmGuide.render(); })(renderAll);
