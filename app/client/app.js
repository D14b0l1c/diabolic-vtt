// Diabolic VTT v0.1 client
const $ = s => document.querySelector(s);
let me = { name: localStorage.getItem("dvtt-name") || "", role: "player" };
let catalog = { maps: [], tokens: [] }, state = { map: null, tokens: [] };
let view = { x: 0, y: 0, z: 1 };
const send = a => fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...a, who: me.name, role: me.role }) });

// ---------- join ----------
$("#name").value = me.name;
fetch("/api/catalog").then(r => r.json()).then(c => { $("#title").textContent = c.title; if (c.cover) $("#cover").src = c.cover; document.title = c.title; });
document.querySelectorAll("#join button").forEach(b => b.onclick = () => {
  me.name = $("#name").value.trim() || "Adventurer"; me.role = b.dataset.role;
  localStorage.setItem("dvtt-name", me.name);
  $("#join").hidden = true; $("#app").hidden = false;
  document.body.classList.toggle("dm", me.role === "dm");
  $("#me").textContent = `${me.name} (${me.role === "dm" ? "DM" : "Player"})`;
  connect();
});

// ---------- live connection ----------
function connect() {
  const es = new EventSource("/api/events");
  es.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === "hello") { catalog = m.catalog; state = m.state; $("#gtitle").textContent = catalog.title; renderCatalog(); renderMap(true); renderSheets(); $("#log").innerHTML = ""; m.state.chat.forEach(addLog); }
    if (m.type === "state") { const changed = m.state.map !== state.map; state = m.state; renderMap(changed); renderSheets(); }
    if (m.type === "catalog") { catalog = m.catalog; renderCatalog(); }
    if (m.type === "chat") addLog(m.entry);
  };
}

// ---------- map + tokens ----------
const isDM = () => me.role === "dm";
function renderMap(newMap) {
  const img = $("#map");
  if (newMap || img.getAttribute("src") !== state.map) {
    img.onload = () => { fit(); renderTokens(); };
    img.src = state.map || "";
    $("#maps").value = state.map;
  } else renderTokens();
}
function fit() {
  const s = $("#stage"), img = $("#map");
  view.z = Math.min(s.clientWidth / img.naturalWidth, s.clientHeight / img.naturalHeight);
  view.x = (s.clientWidth - img.naturalWidth * view.z) / 2; view.y = (s.clientHeight - img.naturalHeight * view.z) / 2;
  apply();
}
function apply() { $("#board").style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`; }
const cell = () => ($("#map").naturalWidth || 1500) / 30; // maps are about 30 squares wide

function renderTokens() {
  const box = $("#tokens"), img = $("#map");
  box.innerHTML = "";
  for (const t of state.tokens) {
    if (t.hidden && !isDM()) continue;
    const el = document.createElement("div");
    el.className = "token" + (t.hidden ? " hidden" : "");
    const px = cell() * t.size;
    Object.assign(el.style, { left: t.x * img.naturalWidth + "px", top: t.y * img.naturalHeight + "px", width: px + "px", height: px + "px" });
    el.innerHTML = `<img src="${t.url}"><span></span>`;
    el.querySelector("span").textContent = t.name;
    const sh = t.sheetId && (state.sheets || []).find(s => s.id === t.sheetId);
    if (sh) { const b = document.createElement("div"); b.className = "tbar"; b.innerHTML = `<i style="width:${Math.max(0, Math.min(100, 100 * sh.hp / sh.hpMax))}%"></i>`; el.appendChild(b); el.ondblclick = () => openSheet(sh.id); }
    el.onpointerdown = e => dragToken(e, t, el);
    el.oncontextmenu = e => { e.preventDefault(); tokenMenu(e, t); };
    box.appendChild(el);
  }
}
const canMove = t => isDM() || t.owner === me.name || t.kind === "player";
function dragToken(e, t, el) {
  if (e.button !== 0 || !canMove(t)) return;
  e.stopPropagation(); el.setPointerCapture(e.pointerId);
  const img = $("#map"); let last = 0;
  el.onpointermove = ev => {
    const r = $("#map").getBoundingClientRect();
    t.x = Math.min(Math.max((ev.clientX - r.left) / r.width, 0), 1); t.y = Math.min(Math.max((ev.clientY - r.top) / r.height, 0), 1);
    el.style.left = t.x * img.naturalWidth + "px"; el.style.top = t.y * img.naturalHeight + "px";
    if (Date.now() - last > 80) { last = Date.now(); send({ type: "move", id: t.id, x: t.x, y: t.y }); }
  };
  el.onpointerup = () => { el.onpointermove = null; send({ type: "move", id: t.id, x: t.x, y: t.y }); };
}
function tokenMenu(e, t) {
  const m = $("#menu"); m.innerHTML = ""; m.hidden = false;
  Object.assign(m.style, { left: e.clientX + "px", top: e.clientY + "px" });
  const item = (label, fn) => { const b = document.createElement("button"); b.textContent = label; b.onclick = () => { m.hidden = true; fn(); }; m.appendChild(b); };
  item("Bigger", () => send({ type: "update", id: t.id, size: t.size + 0.5 }));
  item("Smaller", () => send({ type: "update", id: t.id, size: t.size - 0.5 }));
  if (isDM()) item(t.hidden ? "Show to players" : "Hide from players", () => send({ type: "update", id: t.id, hidden: !t.hidden }));
  if (canMove(t)) item("Remove", () => send({ type: "remove", id: t.id }));
}
document.addEventListener("click", () => $("#menu").hidden = true);

// pan + zoom
$("#stage").onpointerdown = e => {
  if (e.button !== 0) return;
  const sx = e.clientX - view.x, sy = e.clientY - view.y, s = $("#stage");
  s.setPointerCapture(e.pointerId); s.style.cursor = "grabbing";
  s.onpointermove = ev => { view.x = ev.clientX - sx; view.y = ev.clientY - sy; apply(); };
  s.onpointerup = () => { s.onpointermove = null; s.style.cursor = ""; };
};
$("#stage").onwheel = e => {
  e.preventDefault();
  const f = e.deltaY < 0 ? 1.15 : 1 / 1.15, r = $("#stage").getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  view.x = mx - (mx - view.x) * f; view.y = my - (my - view.y) * f; view.z *= f; apply();
};
window.onresize = () => fit();

// ---------- palette, maps, upload ----------
function renderCatalog() {
  $("#maps").innerHTML = catalog.maps.map(m => `<option value="${m.url}">${m.name}</option>`).join("");
  $("#maps").value = state.map;
  $("#maps").onchange = e => send({ type: "map", url: e.target.value });
  const pal = $("#palette"); pal.innerHTML = "";
  for (const t of catalog.tokens) {
    if (!isDM() && t.kind !== "player") continue; // monsters are the DM's
    const i = document.createElement("img"); i.src = t.url; i.title = t.name;
    i.onclick = () => send({ type: "add", url: t.url, name: t.name, kind: t.kind, x: 0.5, y: 0.5, hidden: isDM() && t.kind !== "player" && t.kind !== "npc" });
    pal.appendChild(i);
  }
  if (!pal.children.length) pal.innerHTML = `<span class="hint" style="grid-column:1/-1">Upload a picture to make your token.</span>`;
}
$("#upload").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const r = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": f.type, "X-Name": me.name }, body: f });
  if (!r.ok) return alertLog(await r.text());
  const t = await r.json();
  send({ type: "add", url: t.url, name: me.name, kind: "player", x: 0.5, y: 0.5 });
  e.target.value = "";
};

// ---------- dice + chat ----------
document.querySelectorAll(".dice button").forEach(b => b.onclick = () => send({ type: "roll", expr: "1" + b.textContent }));
$("#say").onsubmit = e => {
  e.preventDefault(); const v = $("#msg").value.trim(); if (!v) return;
  const r = v.match(/^\/r(oll)?\s+(.+)$/i);
  send(r ? { type: "roll", expr: r[2] } : { type: "chat", text: v }); $("#msg").value = "";
};
function alertLog(text) { addLog({ sys: true, text }); }
function addLog(m) {
  const d = document.createElement("div");
  if (m.sys) { d.className = "sys"; d.textContent = m.text; }
  else if (m.roll) {
    const r = m.roll, nat = r.nat ?? (r.dice.length === 1 && /d20/.test(r.expr) ? r.dice[0] : 0);
    d.className = "roll" + (nat === 20 ? " crit" : nat === 1 ? " fumble" : "");
    d.innerHTML = `<i></i> <em></em>${r.expr}: [${r.dice.join(", ")}]${r.adv ? ` (${r.adv === "adv" ? "advantage" : "disadvantage"}, dropped ${r.dropped})` : ""} = <b>${r.total}</b>`;
    d.querySelector("em").textContent = m.label ? m.label + " " : "rolled ";
    d.querySelector("i").textContent = m.who;
  } else { d.innerHTML = "<i></i>: <span></span>"; d.querySelector("i").textContent = m.who; d.querySelector("span").textContent = m.text; }
  $("#log").appendChild(d); $("#log").scrollTop = 1e9;
}
