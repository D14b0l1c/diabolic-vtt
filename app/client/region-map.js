"use strict";
// The region map of the game (docs/region-maps.md): the places the party has found, and the map of each. The server sends only what
// this screen may know (GET /api/play/atlas). It moves nobody. chart() is also what the DM draws on (region-builder.js).
const RegionMap = (() => {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const middle = points => { const xs = points.map(p => p[0]), ys = points.map(p => p[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; };
  // The map of one place: outlines [{ place, name, points, here?, chosen? }], each a button when `press` is true
  function chart(outlines, label, { press = true, corners = [] } = {}) {
    const lines = Array.from({ length: 9 }, (_, i) => { const n = (i + 1) * 100; return `<path d="M${n} 0V1000M0 ${n}H1000"/>`; }).join("");
    return `<svg class="rm-chart" viewBox="0 0 1000 1000" role="group" aria-label="${esc(label)}"><g class="rm-lines">${lines}</g>` + outlines.map(o => {
      const [x, y] = middle(o.points), what = o.name + (o.here ? ", you are here" : "");
      return `<g class="rm-place${o.here ? " here" : ""}${o.chosen ? " chosen" : ""}" data-place="${esc(o.place)}"${press ? ` role="button" tabindex="0" aria-label="${esc(what)}"` : ""}><polygon points="${o.points.map(p => p.join()).join(" ")}"/><text x="${x}" y="${y}" text-anchor="middle">${esc(o.name)}</text>${o.here ? `<circle cx="${x}" cy="${y + 28}" r="12"/>` : ""}</g>`;
    }).join("") + (corners.length ? `<polyline class="rm-draft" points="${corners.map(p => p.join()).join(" ")}"/>${corners.map(p => `<circle class="rm-corner" cx="${p[0]}" cy="${p[1]}" r="9"/>`).join("")}` : "") + "</svg>";
  }
  if (typeof document === "undefined") return { chart };
  const button = document.getElementById("regionMapOpen"), row = document.getElementById("regionMapBox"), el = document.createElement("div");
  el.id = "regionMap"; el.hidden = true; document.body.append(el);
  let maps = [], which = 0, on = null;
  const map = () => maps[which] || { places: [], outlines: [] };
  const has = id => map().outlines.some(o => o.on === id);
  // the first map to show: the one round where the hero is, else the outermost that has one
  function start() { let p = map().places.filter(x => x.here).at(-1); for (let n = 0; p && !has(p.id) && n < 20; n++) p = map().places.find(x => x.id === p.inside); on = p && has(p.id) ? p.id : (map().places.find(x => has(x.id)) || {}).id ?? null; }
  const lasting = n => { const out = []; for (const [size, word] of [[86400, "day"], [3600, "hour"], [60, "minute"], [1, "second"]]) { const k = Math.floor(n / size); n -= k * size; if (k && out.length < 2) out.push(k + " " + word + (k > 1 ? "s" : "")); } return out.join(" and ") || "none yet"; };
  // the heroes of this screen, all of them for the DM: where they are, what they breathe, and the time that has passed for each
  function heroes(m) {
    if (!(m.heroes || []).length) return "";
    const dm = typeof isDM === "function" && isDM(), at = x => x.round === "water" ? "under water" : x.round === "vacuum" ? "without air round them" : x.support === "water" ? "in the water" : "";
    return `<h3>${dm ? "The heroes" : "Your hero"}</h3><ul>${m.heroes.map(x => `<li>${esc(x.name)}${x.place ? ", " + esc(x.place) : ""}${at(x) ? ", " + at(x) : ""}${dm && x.zone ? " <small>(a part of the room marked so)</small>" : ""}<br><small>Time passed: ${lasting(x.seconds)}${x.air !== undefined ? ". Breath left: " + (x.air ? lasting(x.air) : "none") : ""}</small>${
      dm ? [["water", "Can breathe under water"], ["vacuum", "Has a suit for empty space"]].map(([k, t]) => `<br><label><input type="checkbox" data-gear="${k}" data-hero="${esc(x.id)}" ${x.gear.includes(k) ? "checked" : ""}> ${t}</label>`).join("") : ""}</li>`).join("")}</ul>${
      dm ? `<p><label>Let time pass <select id="rmTime"><option value="10">10 minutes</option><option value="60">1 hour</option><option value="480">8 hours</option><option value="1440">1 day</option></select></label> <button type="button" id="rmPass">Let it pass</button></p>` : ""}`;
  }
  async function tell(a) {
    const r = await fetch("/api/v1/action", { method: "POST", headers: { "Content-Type": "application/json", "x-connection": connection }, body: JSON.stringify({ type: "atlasSet", connection, ...a }) }), out = r.status === 204 ? {} : await r.json().catch(() => ({}));
    const said = r.ok ? out.message : (out.error && out.error.message) || "That did not work."; await load(); render(true); if (said) el.querySelector("#rmSay").textContent = said;
  }
  function render(again) {
    const m = map(), names = new Map(m.places.map(p => [p.id, p])), here = names.get(on), up = here && here.inside !== undefined && has(here.inside) ? here.inside : null;
    const list = m.places.map(p => { const around = names.get(p.inside); return `<li>${has(p.id) && p.id !== on ? `<button type="button" data-open="${p.id}">${esc(p.name)}</button>` : esc(p.name)}${around ? ` <small>in ${esc(around.name)}</small>` : ""}${p.here ? " <b>You are here</b>" : ""}${p.about ? `<br><small>${esc(p.about)}</small>` : ""}</li>`; }).join("");
    el.innerHTML = `<div class="tm-card"><h2>Region map</h2>${maps.length > 1 ? `<label>Map <select id="rmWhich">${maps.map((x, i) => `<option value="${i}" ${i === which ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : ""}
      ${here ? `<h3>${esc(here.name)}</h3>${up !== null ? `<button type="button" data-open="${up}">Back to ${esc(names.get(up).name)}</button>` : ""}${chart(m.outlines.filter(o => o.on === on).map(o => ({ ...o, name: names.get(o.place).name, here: names.get(o.place).here })), "Map of " + here.name)}` : ""}
      <h3>Places you know</h3>${list ? `<ul>${list}</ul>` : "<p>None yet.</p>"}${heroes(m)}<p id="rmSay" role="status"></p><p><button type="button" id="rmClose">Close</button></p></div>`;
    if (again) { const b = el.querySelector("[data-open], [data-place], #rmClose"); if (b) b.focus(); }
  }
  async function load() {
      const r = await fetch("/api/v1/play/atlas", { cache: "no-store", headers: { "x-connection": connection } }); if (!r.ok) throw new Error();
      maps = (await r.json()).maps;
  }
  async function open() {
    try {
      await load(); which = Math.max(0, maps.findIndex(m => m.places.some(p => p.here))); start(); el.hidden = false; render(true);
    } catch { toast("The region map could not be loaded. Try again."); }
  }
  function pick(id) { const n = Number(id); if (has(n)) { on = n; render(true); } else { const p = map().places.find(x => x.id === n); el.querySelector("#rmSay").textContent = p ? p.name + ": there is no closer map of it." : ""; } }
  el.addEventListener("click", e => { const b = e.target.closest("[data-open]"), p = e.target.closest("[data-place]"); if (e.target.id === "rmClose") el.hidden = true; else if (e.target.id === "rmPass") tell({ op: "time", minutes: Number(el.querySelector("#rmTime").value) }).catch(() => toast("That did not work.")); else if (b) pick(b.dataset.open); else if (p) pick(p.dataset.place); });
  el.addEventListener("keydown", e => { const p = e.target.closest("[data-place]"); if (p && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(p.dataset.place); } });
  el.addEventListener("change", e => { const g = e.target.dataset; if (g.gear) return void tell({ op: "gear", heroId: g.hero, medium: g.gear, on: e.target.checked }).catch(() => toast("That did not work.")); if (e.target.id === "rmWhich") { which = Number(e.target.value); start(); render(true); } });
  if (button) button.addEventListener("click", open);
  return { chart, offered: s => { if (row) row.hidden = !(s && s.regionMap); if (!(s && s.regionMap)) el.hidden = true; } };
})();
if (typeof module === "object" && module.exports) module.exports = RegionMap;
