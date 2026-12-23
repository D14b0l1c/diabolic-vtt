"use strict";
// Diabolic VTT - the DM's view of a campaign's exits (content/map-exits.json; docs/map-exits.md): the switch for walking
// through them, and "Show exits", which outlines each on the map on screen with where it leads. A player's screen has neither.
function renderFinale() {
  const b = $("#finaleToggle"); if (!b) return;
  const f = isDM() && state.finale;
  b.hidden = !f;
  if (f) { b.textContent = f.shown ? "Hide finale controls" : "Show finale controls"; b.onclick = () => send({ type: "finale", show: !f.shown }); }
}
function renderExits() {
  renderStorySteps();
  renderFinale();
  const row = $("#exitRow"), board = $("#board");
  if (!row || !board) return;
  const exits = (isDM() && catalog && catalog.exits) || [];
  row.hidden = !exits.length;
  $("#autoTravel").checked = state.autoTravel !== false;
  let box = $("#exitMarks");
  if (!box) { box = document.createElement("div"); box.id = "exitMarks"; box.setAttribute("aria-hidden", "true"); board.appendChild(box); }
  const here = $("#showExits").checked ? exits.filter(e => e.map === viewMap()) : [];
  const to = url => (catalog.maps.find(m => m.url === url) || {}).name || "another map";
  // styles are set on the elements: the page's content policy refuses a style attribute written into the markup
  box.replaceChildren(...here.map(e => {
    const [x0, y0, x1, y1] = e.area, pct = v => +(v * 100).toFixed(3) + "%", mark = document.createElement("div"), words = document.createElement("span");
    // the words stay on the picture: an exit at the right or bottom edge writes them from that edge
    mark.className = "exit-mark" + (x0 + x1 > 1 ? " from-right" : "") + (y0 + y1 > 1 ? " from-bottom" : "");
    Object.assign(mark.style, { left: pct(x0), top: pct(y0), width: pct(x1 - x0), height: pct(y1 - y0) });
    words.textContent = e.name + " → " + to(e.to);
    mark.appendChild(words);
    return mark;
  }));
  // the words are read at the same size however far the map is zoomed
  box.style.setProperty("--exit-zoom", String(1 / (view.z || 1)));
}
// the story that plays by itself: its switch and its steps, to play one now or again. The steps are a long list, so they are a
// fold-out: open on a wide screen, folded on a narrow one, then as the DM left it.
let storySig = "", storyOpen = null;
function renderStorySteps() {
  const box = $("#storySteps"); if (!box) return;
  const s = isDM() && state.story, sig = JSON.stringify(s || null);
  box.hidden = !s;
  if (sig === storySig) return;
  storySig = sig;
  if (!s) return;
  const el = (tag, text) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; return e; };
  const head = el("label"), on = el("input"); on.type = "checkbox"; on.checked = s.on; on.onchange = () => send({ type: "autoStory", on: on.checked });
  head.append(on, document.createTextNode(" Story plays by itself"));
  const fold = el("details");
  fold.open = storyOpen === null ? !(typeof sceneNarrow === "function" && sceneNarrow()) : storyOpen;
  fold.addEventListener("toggle", () => { if (fold.isConnected) storyOpen = fold.open; });
  fold.append(el("summary", `Story scenes (${s.steps.length})`), ...s.steps.map(x => { const row = el("p"), b = el("button", x.done ? "Again" : "Play"); b.type = "button"; b.className = "mini"; b.onclick = () => send({ type: "storyPlay", id: x.id }); row.append(b, document.createTextNode(" " + (x.done ? "✓ " : "") + x.title)); return row; }));
  box.replaceChildren(head, fold);
}
$("#autoTravel").onchange = e => send({ type: "autoTravel", on: e.target.checked });
$("#showExits").onchange = renderExits;
