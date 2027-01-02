"use strict";
// The shared parts of the new interface (docs/ui-design-system.md, Parts of the new screens): the page frame with the section
// menu, the table frame, its one panel, a list of things, the frame round an editor, a card, a question and a message. Every
// new screen is put together from these. They make elements and know nothing of the game: what a control does is handed in.
// Words are always set as text, never as markup. What a person arranged is kept in this browser only.
(function (root, factory) {
  const resize = typeof module === "object" && module.exports ? require("../panel-resize.js") : root.PanelResize;
  if (typeof module === "object" && module.exports) module.exports = factory(resize); else root.UiParts = factory(resize);
})(typeof globalThis === "object" ? globalThis : this, function (PanelResize) {
  let made = 0; const nextId = what => "ui-" + what + "-" + ++made;

  // an element: props are attributes, but text, on (its events) and false or null (left out)
  function el(tag, props = {}, ...inside) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === false || v == null) continue;
      if (k === "text") e.textContent = v; else if (k === "on") for (const [type, fn] of Object.entries(v)) e.addEventListener(type, fn);
      else e.setAttribute(k, v === true ? "" : String(v));
    }
    e.append(...inside.flat().filter(x => x != null && x !== false));
    return e;
  }
  const button = (text, press, props = {}) => el("button", { type: "button", text, on: { click: press }, ...props });
  const phone = () => matchMedia("(max-width: 900px)").matches;

  // ---------- what needs no page ----------
  // the place an arrow key goes to in a row of n: Left and Up back, Right and Down on, round the ends; null for another key
  function step(at, n, key) {
    if (!n) return null;
    if (key === "Home") return 0;
    if (key === "End") return n - 1;
    if (key === "ArrowRight" || key === "ArrowDown") return (at + 1) % n;
    if (key === "ArrowLeft" || key === "ArrowUp") return (Math.max(at, 0) - 1 + n) % n;
    return null;
  }
  // How a panel was left: { open, tab, second }; second is the tab in the lower half, or "" when the panel is whole. What is
  // kept may be from an older version or damaged: only tabs that are there count. open: what holds while nobody has chosen.
  function panelState(text, tabs, open = true) {
    let v = null; try { v = JSON.parse(text); } catch {}
    if (!v || typeof v !== "object") v = {};
    const tab = tabs.includes(v.tab) ? v.tab : tabs[0];
    return { open: typeof v.open === "boolean" ? v.open : open, tab, second: tabs.includes(v.second) && v.second !== tab ? v.second : "" };
  }
  // A tab chosen in one half. A tab is in one place at a time: the one the other half shows changes places with this half's.
  function chooseTab(state, half, tab) {
    const other = half === "tab" ? "second" : "tab";
    return state[other] === tab ? { ...state, [other]: state[half], [half]: tab } : { ...state, [half]: tab };
  }
  const splitPanel = (state, tabs) => ({ ...state, second: state.second ? "" : tabs.find(t => t !== state.tab) || "" });
  // the things that have every typed word somewhere in their name or note, and every chosen filter
  function matching(items, typed, chosen) {
    const words = String(typed || "").toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return items.filter(i => { const text = [i.name, i.note, ...Object.values(i.tags || {})].join(" ").toLocaleLowerCase();
      return words.every(w => text.includes(w)) && Object.entries(chosen).every(([k, v]) => !v || (i.tags || {})[k] === v); });
  }
  // the one order of what can be done with a thing, everywhere
  const ACTIONS = Object.freeze([["open", "Open"], ["rename", "Rename"], ["copy", "Copy"], ["file", "Save as file"], ["add", "Add to a campaign or game"], ["delete", "Delete"]].map(Object.freeze));

  // ---------- messages and questions ----------
  // A line that says what came of something: read out by a screen reader. say(text, kind): kind "ok", "warn" or "bad"; bad
  // is read at once.
  function message() {
    const box = el("p", { class: "ui-message", role: "status", hidden: true });
    const say = (text, kind = "") => { box.setAttribute("role", kind === "bad" ? "alert" : "status"); box.dataset.kind = kind; box.hidden = !text; box.textContent = text || ""; };
    return { root: box, say };
  }
  // A question over the page: resolves true or false. Escape is the answer No, and the focus goes back to where it was. For a
  // step that cannot be undone (danger) the focus begins on No.
  function ask({ title, text = "", yes = "Yes", no = "Cancel", danger = false }) {
    return new Promise(done => {
      const id = nextId("ask"), was = document.activeElement;
      const answer = v => { if (!box.isConnected) return; box.close(); box.remove(); if (was && was.isConnected && was.focus) was.focus(); done(v); };
      const go = button(yes, () => answer(true), { class: danger ? "danger" : "go" }), stay = button(no, () => answer(false));
      const box = el("dialog", { class: "ui-ask", "aria-labelledby": id, on: { cancel: e => { e.preventDefault(); answer(false); } } },
        el("h2", { id, text: title }), text && el("p", { text }), el("div", { class: "ui-row" }, stay, go));
      document.body.append(box); box.showModal(); (danger ? stay : go).focus();
    });
  }

  // ---------- the frame of a page ----------
  // sections: [{ id, label, href }]; actions: the page's main buttons. Beside the page on a wide screen, a row at the bottom
  // on a phone.
  function pageFrame({ sections, current, title, actions = [], back }) {
    const said = message(), main = el("main", { class: "ui-main", id: nextId("main"), tabindex: "-1" });
    const links = sections.map(s => el("a", { href: s.href, "aria-current": s.id === current && "page", text: s.label }));
    const root = el("div", { class: "ui-page" },
      el("a", { class: "ui-skip", href: "#" + main.id, text: "Go to the page itself", on: { click: e => { e.preventDefault(); main.focus(); } } }),
      el("nav", { class: "ui-sections", "aria-label": "Sections" }, links),
      el("div", { class: "ui-body" }, el("header", { class: "ui-head" }, back && el("a", { class: "ui-back", href: back.href, text: back.label ? "Back to " + back.label : "Back", on: back.on }),
        el("h1", { text: title }), el("div", { class: "ui-row" }, actions)), said.root, main));
    return { root, main, say: said.say };
  }

  // ---------- the panel of the table ----------
  // tabs: [{ id, label, content }]. One toggle hides and shows it (put it where the frame wants it), its edge makes it wider,
  // Split shows two tabs, one under the other. It starts closed on a
  // screen narrower than 1280 pixels, as the DM's Scene panel does today. On a phone it slides up from below and is never split.
  function panel({ id, label, tabs, store = null, changed = () => {} }) {
    const KEY = "dvtt-ui-panel-" + id, names = tabs.map(t => t.id), read = () => { try { return store && store.getItem(KEY); } catch { return null; } };
    let state = panelState(read(), names, innerWidth >= 1280), up = false; // up: a phone's panel, for now only
    const keep = () => { try { if (store) store.setItem(KEY, JSON.stringify(state)); } catch {} };
    const root = el("aside", { class: "ui-panel", id: nextId("panel"), "aria-label": label });
    const toggle = button(label, () => show(!shown()), { class: "ui-toggle", "aria-controls": root.id });
    const split = button("Split", () => { state = splitPanel(state, names); keep(); paint(); split.focus(); }, { class: "mini ui-split", title: "Show two tabs, one under the other" });
    const shown = () => (phone() ? up : state.open);
    function show(open) { if (phone()) up = open; else { state = { ...state, open }; keep(); } paint(); }
    function choose(half, tab, focus) { state = chooseTab(state, half, tab); keep(); paint(); if (focus) { const b = root.querySelector(`[data-half="${half}"] [aria-selected=true]`); if (b) b.focus(); } }
    // open a tab from somewhere else: the half that shows it, else the upper one
    function open(tab) { if (!names.includes(tab)) return false; if (!shown()) show(true); if (state.second !== tab || phone()) choose("tab", tab); return true; }
    function half(which) {
      const now = state[which], bodyId = root.id + "-" + which;
      const bar = el("div", { class: "ui-tabs", role: "tablist", "aria-label": label + (state.second && !phone() ? which === "tab" ? ", upper half" : ", lower half" : "") }, tabs.map(t =>
        button(t.label, () => choose(which, t.id, true), { role: "tab", id: bodyId + "-" + t.id, "aria-selected": String(t.id === now), "aria-controls": bodyId, tabindex: t.id === now ? "0" : "-1" })));
      bar.addEventListener("keydown", e => { const to = step(names.indexOf(now), names.length, /^Arrow(Up|Down)$/.test(e.key) ? "" : e.key); if (to == null) return; e.preventDefault(); choose(which, names[to], true); });
      return el("section", { class: "ui-half", "data-half": which }, el("div", { class: "ui-tabrow" }, bar, which === "tab" && !phone() && tabs.length > 1 && split),
        el("div", { class: "ui-panel-body", role: "tabpanel", id: bodyId, "aria-labelledby": bodyId + "-" + now, tabindex: "0" }, tabs.find(t => t.id === now).content));
    }
    // the edge: the same width, kept under the same name, as the menu of the present table
    const grip = el("div", { class: "ui-grip", role: "separator", tabindex: "0", "aria-orientation": "vertical", "aria-label": label + " width: drag, or use the arrow keys; Home for the normal width" });
    function size() {
      const w = PanelResize.widthFor(store, "menu", innerWidth, phone());
      if (w) root.style.setProperty("width", w); else root.style.removeProperty("width");
      const v = PanelResize.values(root.getBoundingClientRect().width, innerWidth);
      for (const [k, n] of [["now", v.now], ["min", v.min], ["max", v.max]]) grip.setAttribute("aria-value" + k, String(n));
    }
    const setWidth = w => { PanelResize.store(store, "menu", w == null ? null : PanelResize.clamp(w, innerWidth)); size(); changed(); };
    grip.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault(); grip.setPointerCapture(e.pointerId);
      const move = ev => setWidth(root.getBoundingClientRect().right - ev.clientX), end = () => { for (const [t, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) grip.removeEventListener(t, f); };
      for (const [t, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) grip.addEventListener(t, f);
    });
    grip.addEventListener("dblclick", () => setWidth(null));
    grip.addEventListener("keydown", e => {
      if (e.key === "Home") { e.preventDefault(); return setWidth(null); }
      const d = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (!d) return;
      e.preventDefault(); setWidth(root.getBoundingClientRect().width + d * 16);
    });
    function paint() {
      const two = !!state.second && !phone();
      root.replaceChildren(half("tab"), ...(two ? [half("second")] : []));
      root.hidden = grip.hidden = !shown(); toggle.setAttribute("aria-expanded", String(shown()));
      split.setAttribute("aria-pressed", String(two)); split.classList.toggle("on", two);
      size(); changed();
    }
    // Escape puts a phone's panel down again
    root.addEventListener("keydown", e => { if (e.key === "Escape" && phone() && up) { e.preventDefault(); show(false); toggle.focus(); } });
    matchMedia("(max-width: 900px)").addEventListener("change", paint);
    addEventListener("resize", size);
    paint();
    return { root, toggle, grip, show, open, get state() { return { ...state, open: shown() }; } };
  }

  // ---------- the frame of the table ----------
  // Slots for the top bar, the tools at the left, the strip above the map (whose turn it is), the map, the panel and the bar
  // below. What is not given takes no room: a TV has the map, and the strip in a fight.
  function tableFrame({ top = [], tools = [], strip = null, map, side = null, bottom = [] }) {
    const bar = (cls, label, inside) => el("div", { class: cls, role: "group", "aria-label": label }, inside);
    const root = el("div", { class: "ui-table" },
      (top.length > 0 || side) && el("header", { class: "ui-top" }, top, side && side.toggle),
      el("div", { class: "ui-middle" }, tools.length > 0 && bar("ui-tools", "Tools", tools),
        el("div", { class: "ui-stage" }, strip && el("div", { class: "ui-strip" }, strip), el("div", { class: "ui-map" }, map)), side && [side.grip, side.root]),
      bottom.length > 0 && bar("ui-bottom", "What you can do", bottom));
    return { root };
  }

  // ---------- a card on a thing ----------
  // Not modal: the map stays usable. Escape closes it while the focus is in it, and gives the focus back.
  function card({ title, inside = [], actions = [], closed = () => {} }) {
    const id = nextId("card"), was = document.activeElement;
    const close = () => { if (!root.isConnected) return; root.remove(); if (was && was.isConnected && was.focus) was.focus(); closed(); };
    const root = el("section", { class: "ui-card", role: "region", "aria-labelledby": id, on: { keydown: e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } } } },
      el("header", {}, el("h2", { id, text: title }), button("✕", close, { class: "mini", "aria-label": "Close " + title, title: "Close" })), inside, actions.length > 0 && el("div", { class: "ui-row" }, actions));
    return { root, close };
  }

  // ---------- a list of things ----------
  // items: [{ id, name, note, tags: { kind: "Spell" }, can: ["open", ...] }]; filters: [{ id: "kind", label: "Kind" }], each
  // with the values its things have; act(action, item): one of ACTIONS. can left out: everything.
  function itemList({ label, items, filters = [], act, empty = "Nothing here yet." }) {
    let all = items; const chosen = {}, count = el("p", { class: "hint", role: "status" }), rows = el("ul", { class: "ui-items", "aria-label": label });
    const search = el("input", { type: "search", "aria-label": "Search " + label, placeholder: "Search", autocomplete: "off", on: { input: () => paint() } });
    const picks = filters.map(f => ({ f, pick: el("select", { "aria-label": f.label, on: { change: e => { chosen[f.id] = e.target.value; paint(); } } }) }));
    const fill = () => { for (const { f, pick } of picks) {
      const values = [...new Set(all.map(i => (i.tags || {})[f.id]).filter(Boolean))].sort((a, b) => a.localeCompare(b)); if (!values.includes(chosen[f.id])) chosen[f.id] = "";
      pick.replaceChildren(el("option", { value: "", text: f.label + ": all" }), ...values.map(v => el("option", { value: v, text: v }))); pick.value = chosen[f.id]; } };
    let openMenu = null; // one at a time
    const shut = focus => { if (!openMenu) return; const m = openMenu; openMenu = null; m.menu.remove(); m.by.setAttribute("aria-expanded", "false"); if (focus) m.by.focus(); };
    function more(item, by, can) {
      const was = openMenu && openMenu.by === by; shut(); if (was) return;
      const entries = can.map(([a, words]) => button(words, () => { shut(true); act(a, item); }, { role: "menuitem", tabindex: "-1", class: a === "delete" && "danger" }));
      const menu = el("div", { class: "ui-menu", role: "menu", "aria-label": "What to do with " + item.name }, entries);
      menu.addEventListener("keydown", e => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return shut(true); }
        if (e.key === "Tab") return shut(true); // from the button the Tab goes on as usual
        const to = step(entries.indexOf(document.activeElement), entries.length, e.key); if (to != null) { e.preventDefault(); entries[to].focus(); }
      });
      by.after(menu); by.setAttribute("aria-expanded", "true"); openMenu = { menu, by }; entries[0].focus(); menu.scrollIntoView({ block: "nearest" });
    }
    function row(item) {
      const can = ACTIONS.filter(([a]) => !item.can || item.can.includes(a)), rest = can.filter(([a]) => a !== "open");
      return el("li", {}, can.length > rest.length ? button(item.name, () => act("open", item), { class: "ui-name" }) : el("span", { class: "ui-name", text: item.name }),
        el("span", { class: "hint ui-note", text: item.note || "" }), rest.length > 0 && el("span", { class: "ui-more" }, button("More", e => more(item, e.currentTarget, rest), { class: "mini", "aria-haspopup": "menu", "aria-expanded": "false", "aria-label": "More for " + item.name })));
    }
    function paint() {
      shut(); const found = matching(all, search.value, chosen);
      rows.replaceChildren(...found.map(row));
      count.textContent = !all.length ? empty : found.length === all.length ? all.length + (all.length === 1 ? " thing" : " things") : found.length ? found.length + " of " + all.length : "Nothing fits. Try fewer words, or another filter.";
    }
    const root = el("div", { class: "ui-list", on: { focusout: e => { if (openMenu && !openMenu.menu.contains(e.relatedTarget) && openMenu.by !== e.relatedTarget) shut(); } } },
      el("div", { class: "ui-row ui-search", role: "search" }, search, picks.map(p => p.pick)), count, rows);
    fill(); paint();
    return { root, set(next) { const here = root.contains(document.activeElement); all = next; fill(); paint(); if (here && !root.contains(document.activeElement)) search.focus(); } };
  }

  // ---------- the frame round an editor ----------
  // form and preview: elements. save(): a promise; what it throws is shown. check(): [{ text, field }], what is wrong now.
  // Closing with something not saved asks first.
  function editorFrame({ kind, name = "", form, preview = null, save, saveFile = null, check = () => [], close }) {
    const said = message(), state = el("span", { class: "hint", role: "status" }); let changes = 0, saved = 0, busy = false; // changes counts, so that what is typed during a save is not taken for saved
    const field = el("input", { value: name, "aria-label": "Name of the " + kind, maxlength: "120", autocomplete: "off" });
    const wrong = el("ul", { class: "ui-problems", "aria-label": "To put right", hidden: true });
    const go = button("Save", () => run(), { class: "go" });
    function paint() {
      state.textContent = busy ? "Saving" : changes > saved ? "Not saved yet" : "Saved"; go.disabled = busy;
      const list = check(); wrong.hidden = !list.length;
      wrong.replaceChildren(...list.map(p => el("li", {}, p.field ? button(p.text, () => p.field.focus(), { class: "mini" }) : p.text)));
      return list;
    }
    async function run() {
      const list = paint(); if (list.length) { said.say(list.length === 1 ? "One thing to put right first." : list.length + " things to put right first.", "warn"); if (list[0].field) list[0].field.focus(); return false; }
      const upTo = changes; busy = true; paint();
      try { await save(field.value.trim()); saved = upTo; said.say("Saved.", "ok"); return true; }
      catch (e) { said.say("Not saved: " + (e && e.message || "something went wrong") + ". Nothing you typed is lost.", "bad"); return false; }
      finally { busy = false; paint(); }
    }
    async function leave() { if (changes > saved && !await ask({ title: "Close without saving?", text: "What you changed is lost.", yes: "Close without saving", no: "Keep editing", danger: true })) return false; close(); return true; }
    const root = el("section", { class: "ui-editor", "aria-label": kind }, el("header", {}, field, state, el("div", { class: "ui-row" }, go, saveFile && button("Save as file", () => saveFile(field.value.trim())), button("Close", leave))),
      said.root, wrong, el("div", { class: "ui-edit" }, el("div", { class: "ui-form" }, form), preview && el("section", { class: "ui-preview", "aria-label": "Preview" }, preview)));
    root.addEventListener("input", () => { changes++; paint(); });
    paint();
    return { root, save: run, leave, get dirty() { return changes > saved; } };
  }

  return Object.freeze({ ACTIONS, step, panelState, chooseTab, splitPanel, matching, el, button, message, ask, pageFrame, panel, tableFrame, card, itemList, editorFrame });
});
