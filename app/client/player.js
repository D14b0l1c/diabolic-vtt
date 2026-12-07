// Diabolic VTT - the player's "My hero" panel: pick a hero, then everything is one big, plainly worded button
const HIT_DIE = { Barbarian: 12, Fighter: 10, Paladin: 10, Ranger: 10, Bard: 8, Cleric: 8, Druid: 8, Monk: 8, Rogue: 8, Warlock: 8, Sorcerer: 6, Wizard: 6 };
let mhSave = false, mhMore = false, mhChoosing = false, mhAmt = 1;
const heroTok = s => state.tokens.find(t => t.sheetId === s.id);
function heroPic(s, cls) {
  const t = heroTok(s), url = s.token || (t && t.url);
  return url ? `<img class="${cls}" src="${esc(url)}" alt="">` : `<span class="${cls} mh-letter">${esc((s.name.match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase())}</span>`;
}
const dmNames = () => new Set(users.filter(u => u.dm).map(u => u.name));

function renderMyHero() {
  const box = $("#myHero"); if (!box || isDM()) return;
  document.body.classList.toggle("more-open", mhMore);
  if (box.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return; // typing a number
  const s = mhChoosing ? null : playing(), sheets = state.sheets || [];
  if (!s) {
    const dms = dmNames(), mine = sheets.filter(x => !dms.has(x.owner));
    box.innerHTML = `<h2 class="mh-title">Who is your hero?</h2>
      <p class="hint">${mine.length ? "Tap your hero. If you do not have one yet, make a new one." : "Nobody has a hero yet. Make yours!"}</p>
      <div class="mh-pick">${mine.map(x => `<button data-pick="${esc(x.id)}">${heroPic(x, "mh-pic")}<span><b>${esc(x.name)}</b><small>${esc(x.cls || "Hero")} · Level ${x.level}</small></span></button>`).join("")}</div>
      <button class="mh-big go" data-a="new">＋ Make a new hero</button>`;
    return;
  }
  const pct = Math.max(0, Math.min(100, 100 * s.hp / s.hpMax)), it = (state.init || {})[viewMap()];
  box.innerHTML = `
    <div class="mh-card">${heroPic(s, "mh-pic")}<div><b class="mh-name">${esc(s.name)}</b><small>${esc(s.cls || "Hero")} · Level ${s.level} · Armor ${s.ac}</small></div></div>
    <div class="mh-hp"><b>Health: ${s.hp} of ${s.hpMax}</b>${s.hp <= 0 ? ` <span class="mh-down">You are down!</span>` : ""}
      <div class="bar big"><i style="width:${pct}%"></i></div>
      <div class="mh-hprow"><button data-a="hurt" class="danger">− I got hurt</button><input id="mhAmt" type="number" min="1" value="${mhAmt}" title="How many points"><button data-a="heal">＋ I got healed</button></div>
      <p class="hint">Type how many points, then tap hurt or healed.</p></div>
    <h3>Roll a die</h3>
    <div class="mh-dice"><button class="d20" data-die="d20">d20</button>${["d4", "d6", "d8", "d10", "d12"].map(d => `<button data-die="${d}">${d}</button>`).join("")}</div>
    <p class="hint">The d20 is the one you roll most. Your roll pops up on the map.</p>
    <h3>Try something</h3>
    <div class="mh-toggle"><button data-a="modeCheck" class="${mhSave ? "" : "on"}">Check</button><button data-a="modeSave" class="${mhSave ? "on" : ""}">Saving throw</button></div>
    <div class="mh-abils">${ABILS.map(([k, n]) => `<button data-abil="${k}">${n} <b>${sg(mod(s.abil[k]) + (mhSave && s.saves[k] ? prof(s) : 0))}</b></button>`).join("")}</div>
    <p class="hint">The DM says which one, like "roll a Dexterity ${mhSave ? "saving throw" : "check"}". Tap it.</p>
    <h3>Fight</h3>
    <button class="mh-big" data-a="init">Roll initiative${it ? "" : " <small>(who goes first)</small>"}</button>
    ${(s.attacks || []).filter(a => a.name || a.dmg).map((a, i) => `<div class="mh-atk"><b>${esc(a.name || "Attack")}</b>
      <button data-atk="${i}">Attack ${sg(Number(a.hit) || 0)}</button><button data-dmg="${i}">Damage ${esc((a.dmg || "").split(" ")[0])}</button></div>`).join("")
      || `<p class="hint">No attacks yet. Tap "My hero sheet" to add your weapons and spells.</p>`}
    ${(s.attacks || []).some(a => a.name || a.dmg) ? `<p class="hint">Tap Attack first. If the DM says it hits, tap Damage.</p>` : ""}
    <h3>My hero</h3>
    <div class="mh-grid"><button data-a="find">Show me on the map</button><button data-a="sheet">My hero sheet</button>
      <label class="btn">Change my picture<input type="file" id="mhPic" accept="image/*" hidden></label><button data-a="switch">Play a different hero</button></div>
    <p class="hint">To move: drag your hero on the map, or tap your hero and then tap where to go.</p>
    <button class="mini" data-a="more">${mhMore ? "Hide extra options" : "More options"}</button>`;
}

function heroSave(s) { send({ type: "sheet", sheet: s }); }
$("#myHero").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset, a = d.a;
  if (d.pick) { localStorage.setItem("dvtt-play", d.pick); mhChoosing = false; renderMap(true); renderSheets(); const s = playing(); if (s && !heroTok(s)) send({ type: "place", id: s.id }); return; }
  if (a === "new") return heroWizard();
  const s = playing(); if (!s) return;
  if (a === "more") { mhMore = !mhMore; return renderMyHero(); }
  if (a === "switch") { mhChoosing = true; return renderMyHero(); }
  if (a === "modeCheck" || a === "modeSave") { mhSave = a === "modeSave"; return renderMyHero(); }
  if (d.die) return send({ type: "roll", expr: "1" + d.die });
  if (d.abil) { const n = ABILS.find(x => x[0] === d.abil)[1];
    return send({ type: "roll", expr: "1d20" + sg(mod(s.abil[d.abil]) + (mhSave && s.saves[d.abil] ? prof(s) : 0)), label: `${s.name}: ${n} ${mhSave ? "save" : "check"}` }); }
  if (a === "init") return send({ type: "roll", expr: "1d20" + sg(mod(s.abil.dex)), label: `${s.name}: Initiative` });
  if (d.atk) { const x = s.attacks[d.atk]; return send({ type: "roll", expr: "1d20" + sg(Number(x.hit) || 0), label: `${s.name}: ${x.name || "Attack"} to hit` }); }
  if (d.dmg) { const x = s.attacks[d.dmg], expr = ((x.dmg || "").match(/^[\dd+\-\s]+/i) || [""])[0].replace(/\s/g, "").replace(/[+-]$/, "");
    return expr ? send({ type: "roll", expr, label: `${s.name}: ${x.name || "Attack"} damage` }) : alertLog("That attack has no damage dice yet. Add them on your hero sheet, like 1d8+3."); }
  if (a === "hurt" || a === "heal") {
    const n = Math.max(1, Math.abs(Number($("#mhAmt").value) || 1)), c = structuredClone(s);
    if (a === "heal") c.hp = Math.min(c.hpMax, Math.max(c.hp, 0) + n);
    else { const fromTemp = Math.min(c.temp || 0, n); c.temp = (c.temp || 0) - fromTemp; c.hp -= n - fromTemp; }
    Object.assign(s, c); heroSave(c); toast(a === "heal" ? `＋${n} health` : `−${n} health`, a === "heal" ? "good" : "bad"); return renderMyHero();
  }
  if (a === "sheet") return openSheet(s.id);
  if (a === "find") {
    let t = heroTok(s);
    if (!t || t.map !== viewMap()) { send({ type: "place", id: s.id }); return toast("Putting your hero on the map…"); }
    sel = t.id; const st = $("#stage"), z = Math.max(view.z, 0.6);
    view.z = z; view.x = st.clientWidth / 2 - t.x * W() * z; view.y = st.clientHeight / 2 - t.y * Hh() * z; apply(); renderTokens();
    if (phone()) drawer(false);
  }
});
$("#myHero").addEventListener("input", e => { if (e.target.id === "mhAmt") mhAmt = Math.max(1, Number(e.target.value) || 1); });
$("#myHero").addEventListener("change", async e => {
  if (e.target.id !== "mhPic") return;
  const file = e.target.files[0], s = playing(); e.target.value = ""; if (!file || !s) return;
  const blob = await makeToken(file); if (!blob) return;
  const url = await uploadToken(blob, s.name); if (!url) return;
  const now = (state.sheets || []).find(x => x.id === s.id); if (!now) return;
  heroSave({ ...structuredClone(now), token: url }); toast("New picture saved!", "good");
});

// three questions, then you are playing
function heroWizard() {
  const box = document.createElement("div"); box.id = "wiz"; let cls = "";
  box.innerHTML = `<div class="tm-card"><h2>Make a new hero</h2>
    <label class="wz">1. What is your hero's name?<input id="wzName" maxlength="40" value="${esc(me.name)}"></label>
    <div class="wz">2. What kind of hero?<div class="wz-cls">${Object.keys(HIT_DIE).map(c => `<button type="button" data-cls="${c}">${c}</button>`).join("")}</div></div>
    <div class="wz">3. Your token on the map
      <div class="wz-tok"><span id="wzPrev" class="mh-pic mh-letter">?</span>
        <div class="wz-tokbtns"><label class="btn" id="wzPicBtn">Use a picture<input type="file" id="wzPic" accept="image/*" hidden></label><button type="button" id="wzLetter" class="on">Use a letter</button></div></div></div>
    <p class="hint">Then tap Start playing. You can change the picture and fill in your hero sheet any time.</p>
    <div class="tm-row"><span></span><button type="button" id="wzCancel" class="ghost">Cancel</button><button type="button" id="wzGo" class="go">Start playing</button></div></div>`;
  document.body.appendChild(box);
  let blob = null, blobUrl = "";
  const prev = () => { // show the picture token, or the first letter of the name
    const p = box.querySelector("#wzPrev"), n = box.querySelector("#wzName").value.trim();
    if (blob) { p.className = "mh-pic"; p.style.backgroundImage = `url(${blobUrl})`; p.textContent = ""; }
    else { p.className = "mh-pic mh-letter"; p.style.backgroundImage = ""; p.textContent = (n.match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase(); }
    box.querySelector("#wzLetter").classList.toggle("on", !blob); box.querySelector("#wzPicBtn").classList.toggle("on", !!blob);
  };
  box.querySelector("#wzName").oninput = prev;
  box.querySelector("#wzPic").onchange = async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    const b = await makeToken(f); if (!b) return;
    if (blobUrl) URL.revokeObjectURL(blobUrl); blob = b; blobUrl = URL.createObjectURL(b); prev();
  };
  prev();
  box.onclick = async e => {
    const t = e.target;
    if (t.id === "wzLetter") { blob = null; prev(); }
    if (t.dataset.cls) { cls = t.dataset.cls; box.querySelectorAll("[data-cls]").forEach(b => b.classList.toggle("on", b === t)); }
    if (t.id === "wzCancel") box.remove();
    if (t.id === "wzGo") {
      const name = box.querySelector("#wzName").value.trim() || me.name, hp = HIT_DIE[cls] || 8;
      t.disabled = true; const token = blob ? await uploadToken(blob, name) : "";
      const s = { id: newId(), name, cls, level: 1, hp, hpMax: hp, ac: 10, speed: 30, hitDice: "1d" + hp, ...(token ? { token } : {}),
        abil: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, saves: {}, skills: {}, attacks: [], death: { s: 0, f: 0 } };
      (state.sheets = state.sheets || []).push({ ...s, owner: me.name });
      localStorage.setItem("dvtt-play", s.id); mhChoosing = false;
      send({ type: "sheet", sheet: s }); box.remove(); renderSheets(); toast(`Welcome, ${name}!`, "good");
    }
  };
  box.querySelector("#wzName").select();
}

// a big pop-up on the map for my own rolls, and a banner when it is my turn
function toast(text, cls) {
  const t = $("#toast"); t.textContent = text; t.className = cls || ""; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 3200);
}
const addLogBase = addLog;
addLog = function (m, old) {
  addLogBase(m, old);
  if (old || isDM() || !m.roll || m.who !== me.name) return;
  const r = m.roll, nat = r.nat ?? (r.dice.length === 1 && /d20/.test(r.expr) ? r.dice[0] : 0);
  const t = $("#toast"); t.innerHTML = `<small></small><b>${r.total}</b><i>${nat === 20 ? "Natural 20!" : nat === 1 ? "Natural 1…" : esc(r.expr)}</i>`;
  t.querySelector("small").textContent = m.label ? m.label.replace(/^[^:]+: /, "") : "You rolled";
  t.className = "rollpop" + (nat === 20 ? " good" : nat === 1 ? " bad" : ""); t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 3200);
};
const renderInitBase = renderInit;
renderInit = function () {
  renderInitBase();
  const b = $("#turn"); if (isDM()) { b.hidden = true; return; }
  const it = (state.init || {})[viewMap()], act = it && it.order[it.turn], s = playing(), t = s && heroTok(s);
  const mine = !!(act && t && act.tokenId === t.id);
  if (mine && b.hidden) toast("It is your turn!", "good");
  b.hidden = !mine; b.textContent = mine ? `Your turn, ${s.name}! Move, then do one thing.` : "";
};
const renderSheetsBase = renderSheets;
renderSheets = function () { renderSheetsBase(); renderMyHero(); };
