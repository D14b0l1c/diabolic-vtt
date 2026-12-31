// Diabolic VTT - the placing board of the Campaign Creator's own page (campaign.html; docs/campaign-creator.md, Beside a game): a map's
// picture with the tokens that stand on it when a game starts, to drag where they belong. It draws nothing of the game table and knows
// nothing of a game: the Creator (creator.js) gives it the map and the tokens, and is told where one was dropped. A token can also be
// moved with the arrow keys. No inline style in the markup: places are set on the elements.
"use strict";
/* eslint-disable no-unused-vars */
const CampaignBoard = (() => {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const within = v => Math.min(1, Math.max(0, v));
  // box: the element to fill. map: { name, url }. tokens: [{ index, name, url, x, y, size, hidden }]. Pictures come through ContentKey,
  // which on this page asks the session's folder for them. moved(token, x, y): a token was put down at that place, both from 0 to 1.
  function draw(box, { map, tokens, moved }) {
    box.innerHTML = `<div class="cboard">${tokens.map((t, i) => `<button type="button" class="cboard-token${t.hidden ? " is-hidden" : ""}" data-i="${i}" title="${esc(t.name + (t.hidden ? " (hidden at the start)" : ""))}" aria-label="${esc(t.name + ", drag or use the arrow keys to move")}"></button>`).join("")}</div>`;
    const board = box.firstElementChild, picture = new Image(); picture.className = "cboard-map"; picture.alt = "Map: " + map.name; picture.draggable = false; picture.src = ContentKey.src(map.url);
    board.prepend(picture);
    const put = (el, t) => { el.style.left = within(t.x) * 100 + "%"; el.style.top = within(t.y) * 100 + "%"; };
    board.querySelectorAll(".cboard-token").forEach(el => {
      const t = tokens[Number(el.dataset.i)], face = new Image(); face.alt = ""; face.draggable = false; face.src = ContentKey.src(t.url); el.append(face); if (t.size > 1) el.classList.add("is-large"); put(el, t);
      let drag = null;
      el.addEventListener("pointerdown", e => { if (e.button) return; drag = { x: t.x, y: t.y }; el.setPointerCapture(e.pointerId); el.classList.add("is-moving"); e.preventDefault(); });
      el.addEventListener("pointermove", e => { if (!drag) return; const r = picture.getBoundingClientRect(); if (!r.width || !r.height) return; drag.x = within((e.clientX - r.left) / r.width); drag.y = within((e.clientY - r.top) / r.height); put(el, drag); drag.went = true; });
      const end = () => { if (!drag) return; const d = drag; drag = null; el.classList.remove("is-moving"); if (d.went) moved(t, d.x, d.y); };
      el.addEventListener("pointerup", end); el.addEventListener("pointercancel", () => { drag = null; el.classList.remove("is-moving"); put(el, t); });
      el.addEventListener("keydown", e => {
        const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!step) return;
        e.preventDefault(); moved(t, within(t.x + step[0] * 0.02), within(t.y + step[1] * 0.02));
      });
    });
  }
  return { draw };
})();
