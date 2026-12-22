// Diabolic VTT - the DM's travel view (content/village-paths.json, engine/village-travel.js; docs/village-travel.md): the
// campaign's picture with where each group is, and only the stops it can reach next. The server works it all out and sends
// it to the DM alone as state.travel; a campaign without the file sends nothing and nothing is shown.
const VillageTravelPanel = (() => {
  let group = 0, drawn = "", follow = null;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const button = (text, cls, act) => { const b = el("button", cls, text); b.type = "button"; b.onclick = act; return b; };
  const data = () => (isDM() && state.travel) || null;
  const current = t => t.groups.find(g => g.group === group) || t.groups[0];
  const label = (t, g) => (t.groups.length > 1 ? "Group " + g.group + " (" + g.heroes.join(", ") + ")" : "The party");
  const stop = (t, id) => t.stops.find(s => s.id === id);
  const where = (t, g) => g.toward ? "on the road from " + stop(t, g.at).name + " to " + stop(t, g.toward).name : g.at ? "at " + stop(t, g.at).name : "not placed";
  // one step, then the DM looks at the map the group is on: the new state may arrive before or after the answer
  async function step(op, g, extra) {
    const sheet = state.sheets.find(s => s.id === g.heroId);
    if (op !== "road") follow = { id: g.heroId, from: sheet && sheet.room };
    const r = await sendTold({ type: "travel", op, group: g.group, ...extra });
    const said = r.ok ? await r.clone().json().catch(() => null) : null;
    if (said && said.message && typeof toast === "function") toast(said.message, "bad");
    if (!r.ok || (said && said.message)) follow = null;
    else followNow();
  }
  function followNow() {
    const sheet = follow && state.sheets.find(s => s.id === follow.id);
    if (!sheet || !sheet.room || sheet.room === follow.from) return;
    follow = null;
    if (sheet.room !== viewMap()) jumpTo(sheet.room);
  }
  const mapLine = o => (Number.isFinite(o.number) ? "map " + o.number : "road map");
  function marker(t, s, cls, text, act) {
    const m = act ? button("", "vt-mark " + cls, act) : el("span", "vt-mark " + cls);
    m.style.left = (100 * s.x / t.size[0]) + "%"; m.style.top = (100 * s.y / t.size[1]) + "%";
    m.textContent = text; m.title = s.name; m.setAttribute("aria-label", s.name + (text ? " " + text : ""));
    return m;
  }
  function picture(t, g) {
    const box = el("div", "vt-picture");
    if (t.picture) { const img = el("img"); img.alt = t.title; img.src = typeof ContentKey === "object" ? ContentKey.src(t.picture) : t.picture; box.append(img); }
    else box.style.aspectRatio = t.size[0] + " / " + t.size[1];
    const reach = new Map((g.options || []).map((o, i) => [o.to, { o, n: i + 1 }]));
    for (const s of t.stops) {
      const here = t.groups.filter(x => x.at === s.id && !x.toward).map(x => t.groups.length > 1 ? "G" + x.group : "Party"), next = reach.get(s.id);
      if (next) box.append(marker(t, s, "next", String(next.n), () => step("go", g, { to: s.id })));
      else if (here.length) box.append(marker(t, s, "here" + (g.at === s.id && !g.toward ? " mine" : ""), here.join(" ")));
      else box.append(marker(t, s, "stop", ""));
    }
    for (const x of t.groups) if (x.toward) {
      const a = stop(t, x.at), b = stop(t, x.toward);
      box.append(marker(t, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, name: where(t, x) }, "here" + (x.group === g.group ? " mine" : ""), t.groups.length > 1 ? "G" + x.group : "Party"));
    }
    return box;
  }
  function controls(t, g) {
    const box = el("div", "vt-controls");
    if (t.groups.length > 1) {
      const tabs = el("div", "vt-tabs");
      for (const x of t.groups) { const b = button("Group " + x.group + ": " + x.heroes.join(", "), "mini" + (x.group === g.group ? " on" : ""), () => { group = x.group; drawn = ""; render(); }); b.setAttribute("aria-pressed", String(x.group === g.group)); tabs.append(b); }
      box.append(tabs);
    }
    const now = el("p", "vt-now"); now.append(el("b", "", label(t, g)), document.createTextNode(" is " + where(t, g) + ".")); box.append(now);
    if (g.note) box.append(el("p", "vt-warn", g.note));
    if (g.road) {
      const road = el("div", "vt-road");
      road.append(el("b", "", "Battle map in use: " + g.road.name + " · " + mapLine(g.road)));
      if (g.road.text) road.append(el("p", "", g.road.text));
      if (g.road.roll) road.append(el("p", g.road.roll.due ? "vt-due" : "", g.road.roll.words));
      const mark = el("select"); mark.setAttribute("aria-label", "Mark on this road");
      for (const [v, words] of [["", "no mark"], ["cleared", "cleared"], ["patrol", "a patrol survives"]]) { const o = el("option", "", words); o.value = v; o.selected = g.road.mark === v; mark.append(o); }
      mark.onchange = () => { mark.blur(); step("road", g, { road: g.road.map, status: mark.value }); };
      const line = el("label", "", "This road: "); line.append(mark); road.append(line);
      box.append(road);
    }
    if (g.toward) box.append(button("Arrive at " + stop(t, g.toward).name, "vt-go enc", () => step("arrive", g)));
    (g.options || []).forEach((o, i) => {
      const b = button("", "vt-go", () => step("go", g, { to: o.to }));
      b.append(el("b", "", (i + 1) + ". Go " + o.direction + " to " + o.name), el("small", "", o.road + " · " + mapLine(o)));
      if (o.text) b.append(el("small", "", o.text));
      b.append(el("small", o.roll.due ? "vt-due" : "", o.roll.words));
      box.append(b);
    });
    if (g.back) box.append(button(g.back, "mini vt-back", () => step("back", g)));
    const pick = el("select"); pick.setAttribute("aria-label", "Set where this group is");
    pick.append(el("option", "", g.at ? "Move them without travelling..." : "Choose where they are..."));
    for (const s of t.stops) { const o = el("option", "", s.name); o.value = s.id; pick.append(o); }
    pick.onchange = () => { if (!pick.value) return; const to = pick.value; pick.blur(); step("set", g, { to }); };
    box.append(pick);
    if (t.rule) box.append(el("p", "hint", t.rule));
    return box;
  }
  function render() {
    const section = document.getElementById("villageTravel"), dialog = document.getElementById("villageDialog");
    if (!section || !dialog) return;
    followNow();
    const t = data();
    section.hidden = !t || !t.groups.length;
    if (section.hidden) { if (dialog.open) dialog.close(); return; }
    const g = current(t); group = g.group;
    document.getElementById("villageHead").textContent = document.getElementById("villageTitle").textContent = t.title;
    document.getElementById("villageWhere").textContent = t.groups.map(x => label(t, x) + ": " + where(t, x)).join(" · ");
    if (!dialog.open) return;
    const key = JSON.stringify([group, t]);
    if (key === drawn || (dialog.contains(document.activeElement) && document.activeElement.tagName === "SELECT")) return;
    drawn = key;
    document.getElementById("villageBody").replaceChildren(picture(t, g), controls(t, g));
  }
  function open() { const dialog = document.getElementById("villageDialog"); if (!dialog.open) dialog.showModal(); drawn = ""; render(); }
  const bind = () => {
    const o = document.getElementById("villageOpen"), c = document.getElementById("villageClose");
    if (o) o.onclick = open;
    if (c) c.onclick = () => document.getElementById("villageDialog").close();
  };
  if (typeof document === "object") bind();
  return { render, open };
})();
