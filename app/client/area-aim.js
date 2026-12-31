"use strict";
// Aiming a spell or a breath on the map (client/fight.js opens it): the shape is drawn where it would go and everybody it
// catches has a ring; a tap on the map puts it somewhere else, a drag moves the map. It is drawn on this screen only. The server decides who is
// caught (the action fightAim); this file draws what it answers.
const AreaAim = (() => {
  const node = typeof module === "object" && module && module.exports;
  // The shape as corners (or a circle) in picture pixels. shape: { kind, size, width, from }; from, at: { x, y } in picture pixels; foot: pixels.
  function outline(shape, from, at, foot) {
    const size = shape.size * foot;
    if (shape.kind === "sphere" || shape.kind === "cylinder") { const c = shape.from === "self" ? from : at; return { circle: { x: c.x, y: c.y, r: size } }; }
    if (shape.kind === "cube" && shape.from === "point") { const h = size / 2; return { points: [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => ({ x: at.x + x, y: at.y + y })) }; }
    if (shape.kind === "wall") {
      const wide = Math.max(1, shape.width || 1) * foot, hot = (shape.hot || 0) * foot, side = shape.side === -1 ? -1 : 1;
      if (shape.form === "ring") return { circle: { x: at.x, y: at.y, r: size / 2 }, ring: wide, ...(hot ? { hot: { circle: { x: at.x, y: at.y, r: side > 0 ? size / 2 + hot : size / 2 } } } : {}) };
      const a = (shape.turn || 0) * Math.PI / 180, u = { x: Math.cos(a), y: Math.sin(a) }, p = (along, across) => ({ x: at.x + u.x * along - u.y * across, y: at.y + u.y * along + u.x * across }), band = (near, far) => [p(-size / 2, near), p(size / 2, near), p(size / 2, far), p(-size / 2, far)];
      return { points: band(-wide / 2, wide / 2), ...(hot ? { hot: { points: band(0, side * hot) } } : {}) };
    }
    const dx = at.x - from.x, dy = at.y - from.y, d = Math.hypot(dx, dy);
    if (!d) return { points: [] };
    // along the way it points, and across it; a cone is as wide at its end as it is long
    const u = { x: dx / d, y: dy / d }, near = shape.kind === "cone" ? 0 : (shape.kind === "cube" ? size : (shape.width || 5) * foot) / 2, far = shape.kind === "cone" ? size / 2 : near;
    const p = (along, across) => ({ x: from.x + u.x * along - u.y * across, y: from.y + u.y * along + u.x * across });
    return { points: [p(0, -near), p(size, -far), p(size, far), p(0, near)] };
  }
  if (node) { module.exports = { outline }; return module.exports; }

  const stage = $("#stage"), picture = $("#map"), NS = "http://www.w3.org/2000/svg";
  let now = null, svg = null, down = null, frame = 0;
  const make = (tag, set) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(set)) el.setAttribute(k, v); return el; };
  function draw() {
    if (!now) return;
    const r = picture.getBoundingClientRect(), s = stage.getBoundingClientRect(), width = W(), height = Hh(), grid = currentMapGrid(), scale = r.width / width;
    const place = p => ({ x: r.left - s.left + p.x * r.width, y: r.top - s.top + p.y * r.height }), foot = grid.squareSizePx / 5 * scale;
    if (!svg) { svg = make("svg", { id: "aimOverlay", "aria-hidden": "true" }); stage.appendChild(svg); }
    const aim = now.aim, body = [];
    if (aim.shape && aim.at) {
      const o = outline(aim.shape, place(aim.from), place(aim.at), foot), look = aim.off ? "aim-shape aim-no" : "aim-shape";
      const put = (o, look, more) => { if (o.circle) body.push(make("circle", { class: look, cx: o.circle.x, cy: o.circle.y, r: o.circle.r, ...more })); else if (o.points.length) body.push(make("polygon", { class: look, points: o.points.map(p => p.x + "," + p.y).join(" ") })); };
      if (o.hot) put(o.hot, "aim-hot"); // the side of a wall that burns
      // a spell that comes down in several places: the others, and the number of each
      for (const p of aim.more || []) put(outline(aim.shape, place(aim.from), place(p), foot), look + " aim-more");
      put(o, look + (o.ring ? " aim-ring" : ""), o.ring ? { "stroke-width": Math.max(4, o.ring) } : {});
      if (aim.more) for (const p of [...aim.more, { ...aim.at, n: aim.n }]) { const at = place(p), text = make("text", { class: "aim-number", x: at.x, y: at.y, "text-anchor": "middle", "dominant-baseline": "central" }); text.textContent = p.n; body.push(text); }
      for (const id of aim.ids || []) {
        const t = (state.tokens || []).find(t => t.id === id); if (!t) continue;
        const at = place(t); body.push(make("circle", { class: t.sheetId ? "aim-friend" : "aim-foe", cx: at.x, cy: at.y, r: (Number(t.size) || 1) * 2.7 * foot }));
      }
    }
    svg.replaceChildren(...body);
    frame = requestAnimationFrame(draw); // (the map may be zoomed or moved meanwhile)
  }
  // the place aimed at is brought into the part of the map nothing covers (on a phone the menu is closed first)
  function bring(aim) {
    if (typeof phone === "function" && phone() && document.body.classList.contains("drawer-open")) drawer(false);
    const r = picture.getBoundingClientRect(), s = stage.getBoundingClientRect(), c = $("#fightCard").getBoundingClientRect(), bar = $("#initBar") && !$("#initBar").hidden ? $("#initBar").getBoundingClientRect() : null;
    const wide = c.width > s.width * 0.6, free = { left: s.left, right: !wide && c.left < s.right ? Math.max(s.left + 60, c.left) : s.right, top: bar && bar.height && bar.bottom < s.bottom ? Math.max(s.top, bar.bottom) : s.top, bottom: wide && c.top > s.top ? c.top : s.bottom };
    const x = r.left + aim.at.x * r.width, y = r.top + aim.at.y * r.height;
    if (x > free.left + 30 && x < free.right - 30 && y > free.top + 30 && y < free.bottom - 30) return;
    view.x += (free.left + free.right) / 2 - x; view.y += (free.top + free.bottom) / 2 - y; apply();
  }
  function show(aim, pick) { const fresh = !now; now = { aim, pick }; if (fresh) { cancelAnimationFrame(frame); if (aim.at) bring(aim); draw(); } stage.classList.toggle("aiming", !!aim.movable); }
  function clear() { now = down = null; cancelAnimationFrame(frame); if (svg) svg.replaceChildren(); stage.classList.remove("aiming"); }
  const point = e => { const p = RulerCore.picturePoint(picture.getBoundingClientRect(), W(), Hh(), e.clientX, e.clientY); return p ? { x: p.x / W(), y: p.y / Hh() } : null; };
  // before the map's own handlers and the tokens': while aiming, a tap puts the shape there and nothing else
  const mine = e => now && now.aim.movable && !(e.target && e.target.closest && e.target.closest("#initBar,#tokCard,#roomJump,#drawerBtn,.door-marker")) && !(e.pointerType === "mouse" && e.button !== 0);
  stage.addEventListener("pointerdown", e => { if (!mine(e)) return; e.preventDefault(); e.stopImmediatePropagation(); if (!down) down = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; }, true);
  stage.addEventListener("pointermove", e => {
    if (!now || !down || down.id !== e.pointerId) return;
    e.stopImmediatePropagation();
    if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10) return;
    down.moved = true; view.x = down.vx + e.clientX - down.x; view.y = down.vy + e.clientY - down.y; apply();
  }, true);
  stage.addEventListener("pointerup", e => {
    if (!now || !down || down.id !== e.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation(); const moved = down.moved; down = null;
    const p = !moved && point(e); if (p) now.pick(p);
  }, true);
  stage.addEventListener("pointercancel", () => { down = null; }, true);
  stage.addEventListener("click", e => { if (mine(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  return { show, clear, outline };
})();
