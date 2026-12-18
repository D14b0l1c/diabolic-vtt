// Diabolic VTT - what the DM's "Run this encounter" steps say in a room that is not one of a campaign's lair groups.
// A campaign whose creatures are linked to lairs (a monster note's "lair:") is guided lair by lair (Expedition.afterFight).
// In every other campaign the steps are put together from what it has: the monster tokens on the map, its creature list and
// its events (content/area-events.json, sent to the DM as catalog.areaEvents). Pure: no DOM, and no campaign is named here.
(function (root) {
  const key = v => String(v ?? "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const standing = t => !Number.isFinite(t.hp) || t.hp > 0;
  const isFoe = t => !t.sheetId && (t.kind === "monster" || t.kind === "villain");
  const isHero = s => !!s && s.role !== "npc" && s.role !== "monster";
  // a campaign without campaign.json sends no switches: then every part is on
  const on = (catalog, name) => { const f = catalog && catalog.features; return !f || typeof f !== "object" || f[name] === true; };
  const mapOf = (catalog, url) => ((catalog && catalog.maps) || []).find(m => m.url === url) || null;
  const lairMonster = (catalog, map) => (map && map.note && ((catalog && catalog.monsters) || []).find(m => !m.villain && m.lair && m.lair === map.note)) || null;
  const hasLairs = catalog => ((catalog && catalog.maps) || []).some(m => lairMonster(catalog, m));

  // Which steps the room on screen has: "lair" (the lair groups' own checklist, with the clock's rounds) or "room" (this module).
  // A campaign with lairs and no switches is played by lairs throughout. Without a campaign clock there is no "next round".
  function mode(catalog, state, url) {
    const map = mapOf(catalog, url), lairs = hasLairs(catalog);
    if (!lairs || !on(catalog, "campaignClock")) return "room";
    if (!(catalog && catalog.features) || lairMonster(catalog, map)) return "lair";
    const st = state || {};
    return (st.init || {})[url] || (st.fought || {})[url] || (st.tokens || []).some(t => t.map === url && isFoe(t)) ? "room" : "lair";
  }

  // The catalog's creature a token is: by its name, the name its tokens carry, or the creature whose form it wears.
  function creatureOf(token, monsters) {
    const k = key(token.name), form = token.form && token.form.creature ? key(token.form.creature) : "", list = monsters || [];
    return list.find(m => key(m.name) === k || (m.tokenName && key(m.tokenName) === k) || (form && key(m.name) === form))
      || list.filter(m => k.startsWith(key(m.name) + " ")).sort((a, b) => b.name.length - a.name.length)[0] || null;
  }
  // The monsters still standing on a map: [{ name, creature, note, count, hidden }], one entry per name.
  function foesOn(catalog, state, url) {
    const out = new Map();
    for (const t of ((state && state.tokens) || []).filter(t => t.map === url && isFoe(t) && standing(t))) {
      const name = String(t.name || "Monster"), m = creatureOf(t, catalog && catalog.monsters);
      const row = out.get(name) || { name, creature: m ? m.name : name, note: (m && m.note) || null, count: 0, hidden: 0 };
      row.count++; if (t.hidden) row.hidden++;
      out.set(name, row);
    }
    return [...out.values()];
  }

  // ----- a room and the campaign's events -----
  // "04 Hall of Chronicles" -> "hall of chronicles": a map's name without its number, as an event's room or an area is written
  const placeKey = name => key(String(name ?? "").replace(/^\s*\d+\s+/, ""));
  // Is this area the one the map shows: the same name, a part of it ("Old Mill - Cellar"), or a room its events name?
  function areaIsHere(area, map) {
    const k = placeKey(map.name), a = key(area.title); if (!k || !a) return false;
    return k === a || k.startsWith(a + " ") || area.events.some(e => eventNamesRoom(e, map));
  }
  const eventNamesRoom = (e, map) => { const k = placeKey(map.name); return key(e.where) === k || (e.encounters || []).some(n => n.room && placeKey(n.room) === k); };
  const meets = (encounter, names) => names.some(n => encounter.sizes.some(z => (" " + key(z.creatures) + " ").includes(" " + key(n) + " ")));
  // "3 heroes", "3–4 heroes": is this line of an encounter the one for n heroes?
  function sizeFits(size, n) {
    const m = /(\d+)(?:\s*[-–—]\s*(\d+))?/.exec(String(size)); if (!m || !n) return false;
    return n >= Number(m[1]) && n <= Number(m[2] || m[1]);
  }
  const statusOf = (state, id) => ((((state || {}).areaEvents || {}).status) || {})[id] || "available";
  // The events with a fight that belong to the room, best match first:
  //   here: the creatures met are on the map (or were in its last fight: names), or the encounter names this room;
  //   area: the other fights of the area the map shows.
  // A creature met in more than one area counts for the area on screen when that area has a fight with it.
  function fightsOf(catalog, state, url, names, n) {
    const map = mapOf(catalog, url), areas = ((catalog && catalog.areaEvents) || {}).areas || [], out = { here: [], area: [] };
    if (!map) return out;
    // an event whose "where" is the name of another map is that room's fight
    const others = new Set((catalog.maps || []).filter(m => m !== map).map(m => placeKey(m.name))), elsewhere = e => !!e.where && others.has(key(e.where)) && key(e.where) !== placeKey(map.name);
    const rows = [];
    for (const area of areas) {
      const mine = areaIsHere(area, map);
      for (const e of area.events) {
        if (!e.encounters || elsewhere(e)) continue;
        const listed = e.encounters.filter(x => !x.room || placeKey(x.room) === placeKey(map.name)); // another room's fight of the same event is left out
        if (!listed.length) continue;
        const met = listed.filter(x => meets(x, names)), named = listed.some(x => x.room);
        rows.push({ mine, met: met.length > 0, named, row: { id: e.id, title: e.title, area: area.title, trigger: e.trigger || "", victory: e.victory || "", reward: e.reward || "", record: e.record || "", status: statusOf(state, e.id), once: !!e.once, fights: e.encounters.length,
          encounters: (met.length ? met : listed).map(x => ({ name: x.name, sizes: x.sizes.map(z => ({ size: z.size, creatures: z.creatures, fits: sizeFits(z.size, n) })) })) } });
      }
    }
    const local = rows.some(r => r.mine && r.met), hits = r => (r.mine && r.named) || (r.met && (r.mine || !local));
    out.here = rows.filter(hits).map(r => r.row);
    // a travel overview is not a place a fight is laid out on: only what stands on it counts
    if (!map.navigation) out.area = rows.filter(r => r.mine && !hits(r)).map(r => r.row);
    else out.here = rows.filter(r => r.met && hits(r)).map(r => r.row);
    return out;
  }
  // What the campaign goes on with after these events: the next ones of the same area that are not resolved yet, at most max.
  function nextEvents(catalog, state, ids, max = 3) {
    const areas = ((catalog && catalog.areaEvents) || {}).areas || [], out = [];
    for (const area of areas) {
      const last = Math.max(...area.events.map((e, i) => (ids.includes(e.id) ? i : -1)), -1); if (last < 0) continue;
      for (const e of area.events.slice(last + 1)) if (out.length < max && statusOf(state, e.id) !== "resolved") out.push({ id: e.id, title: e.title });
    }
    return out;
  }

  // Everything the steps need for the room on screen. remembered: the events and creatures of the room's last fight, kept by the
  // DM's page while it ran ({ events, names }), because the defeated monsters may be off the map by the time it is over.
  // setup: show "Before combat". after: show "After the fight" (null when there is nothing to finish here).
  function room(catalog, state, url, remembered) {
    const st = state || {}, map = mapOf(catalog, url); if (!map) return null;
    const foes = foesOn(catalog, st, url), running = !!(st.init || {})[url], fought = running || !!(st.fought || {})[url];
    const all = (st.sheets || []).filter(isHero), heroes = all.filter(s => (s.room || st.map) === url), kept = remembered || {};
    const names = foes.flatMap(f => [f.creature, f.name]), n = heroes.length || all.length;
    const fights = fightsOf(catalog, st, url, names, n);
    const done = fightsOf(catalog, st, url, fought ? [...new Set([...names, ...(kept.names || [])])] : names, n);
    const tokens = (st.tokens || []).filter(t => t.map === url), defeated = tokens.filter(t => isFoe(t) && !standing(t)).length;
    const was = kept.events || [], every = [...done.here, ...done.area];
    const played = !was.length ? done.here : every.filter(e => was.includes(e.id) || (running && done.here.includes(e)));
    const own = lairMonster(catalog, map);
    const essence = own && own.essence && on(catalog, "essence") ? { essence: own.essence, essenceDone: ((st.campaign || {}).essences || []).includes(own.essence) } : null;
    const hurt = heroes.filter(s => Number.isFinite(s.hp) && Number.isFinite(s.hpMax) && s.hp < s.hpMax).map(s => ({ id: s.id, name: s.name, hp: s.hp, hpMax: s.hpMax }));
    const open = played.some(e => e.status !== "resolved") || (essence && !essence.essenceDone);
    const after = fought && (running || heroes.length || defeated) ? { fightOver: !running, defeated, standing: foes.reduce((s, f) => s + f.count, 0), hurt, heroes: heroes.map(s => s.name), events: played, open: !!open, essence, next: nextEvents(catalog, st, played.map(e => e.id)) } : null;
    const unresolved = [...fights.here, ...fights.area].some(e => e.status !== "resolved");
    return { name: map.name, note: map.note || null, foes, hidden: foes.reduce((s, f) => s + f.hidden, 0), heroes: n, here: running ? played : fights.here, area: fights.area, next: nextEvents(catalog, st, (running ? played : fights.here).map(e => e.id)),
      tokens: tokens.length, setup: !running && (foes.length > 0 || (!fought && unresolved)), after };
  }

  const api = { on, hasLairs, mode, creatureOf, foesOn, fightsOf, nextEvents, sizeFits, room };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FightGuide = api;
})(this);
