// Diabolic VTT - DM monster panel, scaled to the highest hero level (Lair Scaling / Umbraeth Scaling)
let monster = null, monsterMd = "", lairMd = "", present = 3;
const fl = Math.floor;
function partyLevel() { const s = state.sheets || []; return s.length ? Math.max(...s.map(x => x.level)) : 1; }

function bossStats(L) {
  const H = Math.ceil(L / 2), T = L <= 4 ? 1 : L <= 10 ? 2 : 3;
  return { L, H, T, hp: Math.ceil((15 + 10 * L) * present / 3), ac: 12 + fl(L / 3), atk: 3 + H, dc: 10 + fl(L / 2),
    dmg: `${1 + fl(L / 4)}d8+${H}`, attacks: T, special: `${H}d10`, big: `${2 * H}d10`, heal: present === 3 ? 2 * L : L,
    minion: { hp: 5 * H, ac: 11 + fl(L / 4), atk: 2 + H, dmg: `1d6+${H}`, count: ["1d4", "1d4+2", "1d6+4"][T - 1] } };
}
function umbraethStats(L) {
  const H = Math.ceil(L / 2), T = L <= 4 ? 1 : L <= 10 ? 2 : 3;
  return { L, H, T, hp: 20 + 15 * L, ac: 13 + fl(L / 3), atk: 3 + H, dc: 11 + fl(L / 2), saves: 1 + H,
    claw: `${1 + fl(L / 3)}d8+${2 + fl(L / 4)}`, claws: T, grasp: `${L + 1}d6`, graspSize: [10, 20, 30][T - 1],
    legendary: T, resist: L <= 4 ? 0 : L <= 8 ? 1 : L <= 12 ? 2 : 3 };
}

$("#monsters").onchange = async e => {
  const m = catalog.monsters.find(m => m.name === e.target.value);
  if (!m) { monster = null; $("#mpanel").hidden = true; return; }
  monster = m; monsterMd = ""; lairMd = "";
  $("#mpanel").hidden = false; renderMonster();
  monsterMd = await fetch(m.note).then(r => r.text()).catch(() => "");
  if (m.lair) lairMd = await fetch(m.lair).then(r => r.text()).catch(() => "");
  renderMonster();
};

function renderMonster() {
  if (!monster || $("#mpanel").hidden) return;
  const L = partyLevel(), m = monster, who = m.name, u = m.villain;
  const s = u ? umbraethStats(L) : bossStats(L);
  const r = (expr, label, txt) => `<button class="r" data-expr="${expr}" data-label="${esc(who + ": " + label)}">${txt || expr}</button>`;
  const heroes = (state.sheets || []).length;
  let html = `
  <div class="mp-head">
    ${m.token ? `<img src="${m.token}">` : ""}<div><h2>${esc(who)}</h2>
    <small>${heroes ? `Scaled to the highest hero: <b>L ${L}</b>` : `<b>L 1</b> (no heroes yet; updates as soon as a hero sheet exists)`} · H ${s.H} · Tier T${s.T}</small></div>
    <button id="mClose">✕</button>
  </div>
  <div class="mp-tools">
    ${u ? "" : `Heroes in this lair: <select id="mPresent">${[1, 2, 3].map(n => `<option ${n === present ? "selected" : ""}>${n}</option>`).join("")}</select>`}
    <button id="mPlace">Place token (hidden)</button>
  </div>`;
  if (u) html += `
  <table class="mp-stats">
    <tr><th>HP</th><td>${s.hp}</td><th>AC</th><td>${s.ac}</td></tr>
    <tr><th>Save DC</th><td>${s.dc}</td><th>His saves</th><td>${r("1d20+" + s.saves, "saving throw", "+" + s.saves)}</td></tr>
    <tr><th>Shadow Claw</th><td>${r("1d20+" + s.atk, "Shadow Claw to hit", "+" + s.atk)} × ${s.claws}/turn</td><th>Damage</th><td>${r(s.claw, "Shadow Claw damage")}</td></tr>
    <tr><th>Night's Grasp</th><td colspan="3">${r(s.grasp, "Night's Grasp (Dex save DC " + s.dc + ")")} ${s.graspSize}-ft circle, recharge ${r("1d6", "Night's Grasp recharge (5-6)", "5-6")}</td></tr>
    <tr><th>Legendary</th><td>${s.legendary} actions</td><th>Resistance</th><td>${s.resist}/day</td></tr>
    <tr><th>Initiative</th><td colspan="3">${r("1d20+" + s.H, "initiative", "+" + s.H)}</td></tr>
  </table>
  <p class="hint">Add his Essence powers from Umbraeth Essence Powers (damage = H dice, DC = his Save DC).</p>`;
  else html += `
  <h4>Boss</h4>
  <table class="mp-stats">
    <tr><th>HP</th><td>${s.hp}${present < 3 ? ` <small>(${present} of 3 heroes)</small>` : ""}</td><th>AC</th><td>${s.ac}</td></tr>
    <tr><th>Attack</th><td>${r("1d20+" + s.atk, "attack", "+" + s.atk)} × ${s.attacks}/turn</td><th>Damage</th><td>${r(s.dmg, "damage")}</td></tr>
    <tr><th>Save DC</th><td>${s.dc}</td><th>Initiative</th><td>${r("1d20+" + s.H, "initiative", "+" + s.H)}</td></tr>
    <tr><th>Special</th><td>${r(s.special, "special damage")}</td><th>Recharge / 1×</th><td>${r(s.big, "big special damage")}</td></tr>
    <tr><th>Healing</th><td colspan="3">${s.heal} HP per turn (if it regenerates)</td></tr>
  </table>
  <h4>Minions</h4>
  <table class="mp-stats">
    <tr><th>HP</th><td>${s.minion.hp}</td><th>AC</th><td>${s.minion.ac}</td></tr>
    <tr><th>Attack</th><td>${r("1d20+" + s.minion.atk, "minion attack", "+" + s.minion.atk)}</td><th>Damage</th><td>${r(s.minion.dmg, "minion damage")}</td></tr>
    <tr><th>How many</th><td>${r(s.minion.count, "minion count (then -" + (3 - present) + " for missing heroes, min 1)")}</td><th>Toughness</th><td>${r("1d6", "minion toughness (1-2 weak, 3-5 normal, 6 elite)", "1d6")}</td></tr>
    <tr><th>Lair twist</th><td colspan="3">${r("1d6", "lair twist", "1d6")}</td></tr>
  </table>`;
  const enc = lairMd && section(lairMd, "Encounter setup");
  if (enc) html += `<details open><summary>Lair encounter setup</summary>${md(enc)}</details>`;
  if (monsterMd) html += `<details><summary>Monster page (abilities; use the scaled numbers above)</summary>${md(monsterMd)}</details>`;
  else html += `<p class="hint">Loading the monster page...</p>`;
  $("#mpanel").innerHTML = html;
}
$("#mpanel").addEventListener("click", e => {
  const t = e.target;
  if (t.dataset.expr) return roll(t.dataset.expr, t.dataset.label);
  if (t.id === "mClose") { $("#mpanel").hidden = true; $("#monsters").value = ""; monster = null; }
  if (t.id === "mPlace" && monster && monster.token) send({ type: "add", map: viewMap(), url: monster.token, name: monster.name, kind: "monster", x: 0.5, y: 0.5, hidden: true });
});
$("#mpanel").addEventListener("change", e => { if (e.target.id === "mPresent") { present = Number(e.target.value); renderMonster(); } });

// --- tiny markdown renderer for the Obsidian notes ---
function section(text, title) {
  const lines = text.split(/\r?\n/), i = lines.findIndex(l => /^#{2,3}\s/.test(l) && l.includes(title));
  if (i < 0) return "";
  const lvl = lines[i].match(/^#+/)[0].length, out = [];
  for (let j = i + 1; j < lines.length && !(new RegExp(`^#{1,${lvl}}\\s`).test(lines[j])); j++) out.push(lines[j]);
  return out.join("\n");
}
function inline(s) {
  return esc(s).replace(/!\[\[[^\]]*\]\]/g, "").replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>$1</i>");
}
function md(text) {
  text = text.replace(/^---[\s\S]*?\n---\n/, "");
  const lines = text.split(/\r?\n/); let html = "", i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\|/.test(l)) {
      const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      html += "<table>" + rows.filter(r => !/^\|[\s|:-]+\|$/.test(r)).map((r, n) =>
        "<tr>" + r.replace(/^\||\|$/g, "").split("|").map(c => `<${n ? "td" : "th"}>${inline(c.trim())}</${n ? "td" : "th"}>`).join("") + "</tr>").join("") + "</table>";
      continue;
    }
    if (/^\s*- /.test(l)) { const it = []; while (i < lines.length && /^\s*- /.test(lines[i])) it.push(lines[i++].replace(/^\s*- /, "")); html += "<ul>" + it.map(x => `<li>${inline(x)}</li>`).join("") + "</ul>"; continue; }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) html += `<h5>${inline(h[2])}</h5>`;
    else if (/^>/.test(l)) html += `<blockquote>${inline(l.replace(/^>\s?/, ""))}</blockquote>`;
    else if (l.trim()) html += `<p>${inline(l)}</p>`;
    i++;
  }
  return html;
}
