"use strict";
// The sample page of the shared parts (shell/parts.html; only with NEW_UI=1): each part as the new screens will use it, with
// made-up things. Nothing here is sent, and only the panel's arrangement is kept, under a name of its own.
(function () {
  const { el, button, pageFrame, tableFrame, panel, itemList, editorFrame, card, ask } = UiParts;
  const VIEWS = [["page", "A page and a list"], ["editor", "An editor"], ["dm", "The DM's table"], ["player", "A player's table"], ["tv", "A TV"]];
  const view = VIEWS.some(v => v[0] === location.hash.slice(1)) ? location.hash.slice(1) : "page";
  addEventListener("hashchange", () => location.reload());
  const store = { getItem: k => localStorage.getItem("dvtt-sample-" + k), setItem: (k, v) => localStorage.setItem("dvtt-sample-" + k, v), removeItem: k => localStorage.removeItem("dvtt-sample-" + k) };
  const others = () => el("nav", { class: "ui-row", "aria-label": "Samples" }, VIEWS.map(([id, words]) => el("a", { href: "#" + id, text: words, "aria-current": id === view && "true" })));
  const frame = (title, more = {}) => pageFrame({ title, current: "create", sections: ["Home", "Play", "Create", "Library", "Settings"].map(s => ({ id: s.toLowerCase(), label: s, href: "#page" })), ...more });

  if (view === "page") {
    const things = [["Lantern of the Deep", "Magic item", "Own"], ["Frost Lance", "Spell", "Own"], ["Goblin Tinkerer with a very long name that has to wrap somewhere on a phone", "Monster", "Shared"], ["Harbor at Night", "Map", "Own"], ["Quiet Step", "Feat", "Shared"]]
      .map(([name, kind, from], i) => ({ id: i, name, note: kind + ", " + from.toLowerCase(), tags: { kind, from }, can: from === "Shared" ? ["open", "copy", "file"] : undefined }));
    const page = frame("Homebrew", { actions: [button("Make something new", () => page.say("Here a form would open."), { class: "go" })] });
    const list = itemList({ label: "your things", items: things, filters: [{ id: "kind", label: "Kind" }, { id: "from", label: "From" }], act: async (what, item) => {
      if (what !== "delete") return page.say(what + ": " + item.name);
      if (!await ask({ title: "Delete " + item.name + "?", text: "It cannot be brought back.", yes: "Delete", danger: true })) return;
      things.splice(things.indexOf(item), 1); list.set(things); page.say(item.name + " is deleted.", "ok");
    } });
    page.main.append(others(), list.root); document.body.append(page.root);
  } else if (view === "editor") {
    const level = el("input", { type: "number", min: "0", max: "9", value: "2" }), text = el("textarea", { rows: "4" }), shown = el("p"), page = frame("Change a spell", { back: { label: "Homebrew", href: "#page" } });
    const paint = () => { shown.textContent = "Level " + level.value + ". " + text.value; };
    const editor = editorFrame({ kind: "spell", name: "Frost Lance", form: [el("label", {}, "Level (0 to 9)", level), el("label", {}, "What it does", text)], preview: [el("h3", { text: "Preview" }), shown],
      check: () => [...(level.value === "" || level.value < 0 || level.value > 9 ? [{ text: "The level is 0 to 9.", field: level }] : []), ...(text.value.trim() ? [] : [{ text: "Say what it does.", field: text }])],
      save: () => new Promise(r => setTimeout(r, 300)), saveFile: name => page.say("Here " + name + " would be saved as a file."), close: () => { location.hash = "page"; } });
    editor.root.addEventListener("input", paint); paint();
    page.main.append(others(), editor.root); document.body.append(page.root);
  } else {
    const map = el("div"), b = (words, props) => button(words, () => {}, props), text = words => el("p", { text: words });
    const thing = button("A goblin on the map", () => { if (map.querySelector(".ui-card")) return; const c = card({ title: "Goblin", inside: [text("7 of 7 hit points")], actions: [b("Attack"), b("Hide")] }); map.append(c.root); c.root.querySelector("button").focus(); });
    const strip = el("div", { role: "status", text: "Turn 2: the goblin. Next: Mira." });
    if (view === "tv") { map.append(others(), text("The map fills the screen.")); document.body.append(tableFrame({ map, strip }).root); return; }
    map.append(others(), thing);
    const dm = view === "dm", names = dm ? ["Scene", "Party", "Fight", "Map", "Chat"] : ["Journal", "Party", "Chat"];
    const side = panel({ id: view, label: "Panel", store, tabs: names.map(n => ({ id: n.toLowerCase(), label: n, content: el("div", {}, el("h3", { text: n }), Array.from({ length: 12 }, (_, i) => text(n + ", line " + (i + 1)))) })) });
    document.body.append(tableFrame({ map, strip, side,
      top: dm ? [b("Game"), b("Play"), b("Combat"), b("Find"), b("Pause")] : [el("b", { text: "Next: open the door" }), b("Find")],
      tools: dm ? ["Choose", "Measure", "Token", "Pin", "Sketch", "Reveal", "Dice"].map(n => b(n)) : [],
      bottom: dm ? [] : ["Moves", "Spells", "Things", "Dice", "Rest", "Hero"].map(n => b(n)) }).root);
  }
})();
