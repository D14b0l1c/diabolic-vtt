"use strict";
// Diabolic VTT - the DM's view of a campaign's exits (content/map-exits.json; docs/map-exits.md): the switch for walking
// through them, and "Show exits", which outlines each on the map on screen with where it leads. A player's screen has neither.
function renderExits() {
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
$("#autoTravel").onchange = e => send({ type: "autoTravel", on: e.target.checked });
$("#showExits").onchange = renderExits;
