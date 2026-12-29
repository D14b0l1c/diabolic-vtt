// Diabolic VTT - the way from nothing to a campaign that can be played (docs/campaign-creator.md, The way through): the words and
// the small decisions of it, with no page of its own. The DM dashboard (dashboard.js) uses it for bringing in a campaign file, the
// Campaign Creator (creator.js) for its steps.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CampaignFlow = factory();
})(typeof globalThis === "object" ? globalThis : this, function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const some = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");

  // ---------- the steps of the Campaign Creator ----------
  // tabs: the parts of the Creator that belong to a step. say: what the step is for. must: a game cannot be played without it.
  const STEPS = [
    { id: "name", label: "Name", tabs: ["campaign"], say: "What the campaign is called and how it looks." },
    { id: "maps", label: "Maps", tabs: ["maps"], must: true, say: "Where the heroes play. A game needs at least one map." },
    { id: "people", label: "Monsters and people", tabs: ["creatures"], say: "Who the heroes meet: monsters to fight and people to talk to." },
    { id: "place", label: "Place them", tabs: ["encounter"], say: "Put the monsters and people on a map, so that they wait there when a game starts." },
    { id: "story", label: "Story", tabs: ["goals", "events", "handouts"], say: "What the heroes are to do, what can happen, and what you show the players." },
    { id: "own", label: "Rules and items", tabs: ["rules", "materials"], say: "Only if you want them: house rules, and items, spells and other things of your own." },
    { id: "play", label: "Check and play", tabs: ["check"], say: "Save the campaign and start playing. You can come back and change it later." }
  ];
  const stepOf = tab => STEPS.find(s => s.tabs.includes(tab)) || STEPS[0];
  // which steps have something in them. data: GET /api/creator; tokens: how many monsters and people stand on the maps
  function done(data, tokens = 0) {
    const c = data || {}, n = k => (c[k] || []).length;
    return { name: !!(c.campaign && c.campaign.title), maps: n("maps") > 0, people: n("creatures") > 0, place: tokens > 0,
      story: n("goals") + n("events") + (c.handouts || []).filter(h => !h.houseRule).length + (c.pictures || []).filter(p => p.kind === "handout").length > 0,
      own: (c.handouts || []).some(h => h.houseRule) || ((c.rules || {}).entries || []).length > 0, play: false };
  }
  // the part to go on with: the first step with nothing in it, the ones that are only for those who want them left out
  const nextStep = have => (STEPS.find(s => !have[s.id] && s.id !== "own") || STEPS[0]).tabs[0];
  // the row of steps, and under a step of several parts the names of its parts
  // playing: a game that is being played, where the last step is a check only
  function stepsHtml(tab, have, labels, playing = false) {
    const now = stepOf(tab), named = s => playing && s.id === "play" ? { ...s, label: "Check and keep", say: "Whether everything in this game can be used, and what of it to put into your library as well." } : s;
    return `<nav aria-label="Steps"><ol class="wiz-steps">${STEPS.map(named).map((s, i) => `<li class="${s.id === now.id ? "on" : have[s.id] ? "done" : ""}"><button type="button" data-tab-to="${s.tabs[0]}"${s.id === now.id ? ' aria-current="step"' : ""}>${i + 1} ${esc(s.label)}${have[s.id] ? ' <span aria-hidden="true">\u2713</span><span class="visually-hidden"> (has something)</span>' : ""}</button></li>`).join("")}</ol></nav>` +
      (now.tabs.length > 1 ? `<nav class="creator-parts" role="tablist" aria-label="${esc(now.label)}">${now.tabs.map(t => `<button type="button" role="tab" class="${t === tab ? "on" : ""}" aria-selected="${t === tab}" data-tab-to="${t}">${esc(labels[t] || t)}</button>`).join("")}</nav>` : "") +
      `<p class="hint">${esc(named(now).say)}</p>`;
  }
  // Back and Next under a step. A step with nothing in it can be skipped, a map too: it is asked for again before a game starts.
  function nextHtml(tab, have) {
    const i = STEPS.indexOf(stepOf(tab)), back = STEPS[i - 1], next = STEPS[i + 1];
    return `<div class="creator-next">${back ? `<button type="button" class="ghost" data-tab-to="${back.tabs[0]}">Back</button>` : "<span></span>"}${next ? `<button type="button" data-tab-to="${next.tabs[0]}">${have[STEPS[i].id] ? "Next" : "Skip for now"}: ${esc(next.label)}</button>` : ""}</div>`;
  }

  // ---------- bringing in a campaign file ----------
  // what a campaign holds, from the counts of the server's check
  function contents(s) {
    if (!s) return [];
    return [[s.maps, "map"], [s.monsters, "monster"], [s.npcs, "person to meet", "people to meet"], [s.goals, "goal"], [s.events - s.goals, "event"], [s.handouts, "handout"], [s.houseRules, "house rule"], [s.rules, "item, spell or other option", "items, spells and other options"]]
      .filter(([n]) => n > 0).map(([n, one, many]) => some(n, one, many));
  }
  // Step 2: what is in the file, with the title to keep or change. out: the answer of step=check, or null when the file needs a
  // title first; name: the file's name
  function checkHtml(out, name, canCreate = false) {
    if (!out) return `<p><b>${esc(name)}</b> has a campaign's folders, but it does not say what the campaign is called.</p>
      <label class="wz">Title of the campaign<input id="flowTitle" maxlength="120" autocomplete="off"></label><div class="row"><button id="flowNamed">Go on</button> <button class="ghost" data-flow="other">Choose another file</button></div>`;
    const has = contents(out.summary);
    return `<label class="wz">Title (change it if you like)<input id="flowTitle" maxlength="120" autocomplete="off" value="${esc(out.title)}"></label>
      ${out.description ? `<p>${esc(out.description)}</p>` : ""}<p>${has.length ? "It holds:" : "It is empty so far. You can fill it after adding it."}</p>${has.length ? `<ul>${has.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${out.second ? `<p class="hint">You have this campaign already. This one is added beside it as a second campaign, and yours stays as it is. A different title tells them apart.</p>` : ""}
      ${out.left && out.left.length ? `<details open><summary>Left out: ${some(out.left.length, "file")} a campaign does not use</summary><ul>${out.left.slice(0, 20).map(x => `<li>${esc(x)}</li>`).join("")}${out.left.length > 20 ? `<li>and more</li>` : ""}</ul></details>` : ""}
      ${out.warnings.length ? `<details><summary>${some(out.warnings.length, "thing")} worth a look later</summary><ul>${out.warnings.slice(0, 30).map(x => `<li>${esc(x)}</li>`).join("")}${out.warnings.length > 30 ? `<li>and ${out.warnings.length - 30} more</li>` : ""}</ul><p class="hint">None of them stops you from adding it.</p></details>` : ""}
      ${canCreate ? `<p class="hint">You can add to it and change it afterwards, at any time, also while you play.</p>` : ""}
      <div class="row"><button id="flowAdd">Add this campaign</button> <button class="ghost" data-flow="other">Choose another file</button></div>`;
  }
  // a file that cannot be brought in: why, in the server's words
  function refusedHtml(message, details, name) {
    return `<p class="bad"><b>${esc(name)} cannot be added.</b></p><p>${esc(message)}</p>${details && details.length ? `<ul>${details.slice(0, 12).map(x => `<li>${esc(x)}</li>`).join("")}${details.length > 12 ? `<li>and ${details.length - 12} more</li>` : ""}</ul>` : ""}
      <p class="hint">Nothing was changed.</p><div class="row"><button data-flow="other">Choose another file</button></div>`;
  }
  // Step 3: it is in the library. canCreate: this server has the Campaign Creator
  function addedHtml(out, canCreate) {
    const maps = out.summary && out.summary.maps > 0, change = canCreate ? `<button data-flow="change"${maps ? ' class="ghost"' : ""}>${maps ? "Look through it and change it" : "Add a map"}</button>` : "";
    return `<p><b>${esc(out.title)}</b> is in your library.</p><p>${maps ? "You can start playing now." : "It has no map yet, and a game needs at least one."}</p>
      <div class="row">${maps ? `<button data-flow="play">Start a game</button> ` : ""}${change} <button class="ghost" data-flow="done">Later</button></div>`;
  }

  // ---------- from a game being played into the library ----------
  // out: GET /api/creator/library. What differs, by kind, each with a tick. One that was changed in the library since the game began is
  // left without one: the game's may be the older of the two.
  function sendHtml(out) {
    const groups = [...new Set(out.items.map(i => i.group))], title = out.campaign.title, own = out.campaign.own;
    const about = i => [i.note, i.change === "new" ? "new" : "changed", i.newer ? "the library's own was changed later" : ""].filter(Boolean).join(", ");
    const names = (list, say) => list.length ? `<details><summary>${esc(say)}</summary><p class="hint">${list.slice(0, 60).map(esc).join(", ")}${list.length > 60 ? " and " + (list.length - 60) + " more" : ""}</p></details>` : "";
    const rest = names(out.only, some(out.only.length, "thing") + " only the library has. " + (out.only.length === 1 ? "It stays" : "They stay") + " there.") + names(out.kept, some(out.kept.length, "thing") + " of this game that cannot be used, so not put into a campaign either");
    if (!out.items.length) return `<p>${esc(title)} in the library has everything this game has.</p>${rest}`;
    return `${out.items.some(i => i.newer) ? `<p class="hint">What was changed in the library after this game began is not ticked. If you tick it, this game's version takes its place.</p>` : ""}
      <div id="creatorSend">${groups.map(g => `<fieldset class="creator-send"><legend>${esc(g)}</legend>${out.items.map((i, n) => i.group === g ? `<label><input type="checkbox" value="${n}"${i.newer ? "" : " checked"}> ${esc(i.name)} <small>${esc(about(i))}</small></label>` : "").join("")}</fieldset>`).join("")}</div>${rest}
      ${own ? `<p><button type="button" data-act="sendSame">Put the ticked ones into ${esc(title)}</button></p><p class="hint">New games of ${esc(title)} have them. Games already started stay as they are.</p>` : `<p class="hint">${esc(title)} came with this server and cannot be changed. A new campaign can be made of it, with the ticked things in it.</p>`}
      <p><label>${own ? "Or leave it as it is, and make a new campaign called" : "The new campaign is called"} <input id="creatorSendTitle" maxlength="120" autocomplete="off" placeholder="Copy of ${esc(title)}"></label><button type="button" data-act="sendNew"${own ? ' class="ghost"' : ""}>Make a new campaign with the ticked ones</button></p>`;
  }

  // ---------- going on with a campaign ----------
  // The Create session to go on in: the one last used whose work can still be saved to this campaign, and that this browser may
  // open. Without one a new session is made.
  function sessionFor(campaign, games, mayOpen) {
    return (games || []).filter(g => g.mode === "authoring" && g.campaign && g.campaign.ref === campaign.ref && (g.campaign.templateVersion ?? 0) === (campaign.templateVersion ?? 0) && mayOpen(g))
      .sort((a, b) => String(b.lastPlayedAt || b.createdAt || "").localeCompare(String(a.lastPlayedAt || a.createdAt || "")))[0] || null;
  }
  return { STEPS, stepOf, done, nextStep, stepsHtml, nextHtml, contents, checkHtml, refusedHtml, addedHtml, sendHtml, sessionFor };
});
