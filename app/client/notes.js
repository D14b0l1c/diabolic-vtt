// Diabolic VTT - shared helpers for showing the campaign's Obsidian notes
const esc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const unesc = v => String(v ?? "").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const noteCache = {};
async function getNote(url) { if (!url) return ""; if (!(url in noteCache)) noteCache[url] = await fetch(url).then(r => r.ok ? r.text() : "").catch(() => ""); return noteCache[url]; }
// one line-ending style everywhere: a note saved on Windows arrives with \r\n
function normNote(text) { return String(text ?? "").replace(/^﻿/, "").replace(/\r\n?/g, "\n"); }
// drop the YAML block at the top of a note (a "---" line, "key:" lines, a closing "---" line)
function stripFront(text) { return normNote(text).replace(/^---[ \t]*\n(?=[\w-]+:|---)(?:[\s\S]*?\n)?---[ \t]*(?:\n|$)/, ""); }
// the body of a "## Title" or "### Title" section, up to the next heading of the same or higher level
function section(text, title) {
  const lines = normNote(text).split("\n"), i = lines.findIndex(l => /^#{2,3}\s/.test(l) && l.includes(title));
  if (i < 0) return "";
  const lvl = lines[i].match(/^#+/)[0].length, end = new RegExp("^#{1," + lvl + "}\\s"), out = [];
  for (let j = i + 1; j < lines.length && !end.test(lines[j]); j++) out.push(lines[j]);
  return out.join("\n");
}
// split a note into its sections at a given heading level: [{ title, body }]
function sections(text, level) {
  const out = []; let cur = null;
  for (const l of stripFront(text).split("\n")) {
    const m = l.match(/^(#{1,4})\s+(.*)/);
    if (m && m[1].length <= level) { if (cur) out.push(cur); cur = m[1].length === level ? { title: m[2].trim(), body: [] } : null; continue; }
    if (cur) cur.body.push(l);
  }
  if (cur) out.push(cur);
  return out.map(s => ({ title: s.title, body: s.body.join("\n") }));
}
// what a note says before its first "##" section (a lair's "Monster · Essence" line, a "DM only" banner), without its "# Title"
function noteIntro(text) {
  const out = [];
  for (const l of stripFront(text).split("\n")) { if (/^##\s/.test(l)) break; if (!/^#\s/.test(l)) out.push(l); }
  return out.join("\n").trim();
}

// ---------- links and images: note text is untrusted, so only known-safe targets become markup ----------
const CONTENT_ROOT = "/content/";
// a path from a note, resolved against that note's own URL; "" unless it stays inside the served campaign folder
function contentUrl(path, base) {
  let u = String(path ?? "");
  if (!u || /[\u0000- \u007f\\]/.test(u) || u.startsWith("//") || /^[^/?#]*:/.test(u)) return "";
  if (!u.startsWith("/")) { if (!String(base ?? "").startsWith(CONTENT_ROOT)) return ""; u = String(base).replace(/[?#].*$/, "").replace(/[^/]*$/, "") + u; }
  const out = [];
  for (const seg of u.replace(/[?#].*$/, "").split("/").slice(1)) {
    let d; try { d = decodeURIComponent(seg); } catch { return ""; }
    if (/[/\\]/.test(d)) return "";
    if (d === "..") { if (!out.length) return ""; out.pop(); } else if (d !== ".") out.push(seg);
  }
  const url = "/" + out.join("/");
  return url.startsWith(CONTENT_ROOT) && url.length > CONTENT_ROOT.length ? url : "";
}
// a link may go to the web (http/https) or to a relative address; never to javascript:, data: or any other scheme
function safeHref(href) {
  const u = String(href ?? "");
  if (!u || /[\u0000- \u007f\\]/.test(u)) return false;
  if (/^https?:\/\/[^/]/i.test(u)) return true;
  return !u.startsWith("//") && !/^[^/?#]*:/.test(u);
}
const sameUrl = (a, b) => { try { return decodeURI(a) === decodeURI(b); } catch { return a === b; } };
// the notes this screen can open: the DM's reference notes, monster pages and lair notes. A reader that names its own
// (opts.notes: the player's Guide, player-guide.js) opens those and no other.
function openableNotes(opts) {
  if (opts && Array.isArray(opts.notes)) return opts.notes.filter(n => n && n.url);
  if (typeof catalog === "undefined" || !catalog || (typeof isDM === "function" && !isDM())) return [];
  return [...(catalog.notes || []), ...(catalog.monsters || []).map(m => ({ name: m.name, url: m.note })), ...(catalog.maps || []).map(m => ({ name: m.title || m.name, url: m.note }))].filter(n => n.url);
}
// where a [[wikilink]] leads when it names a note this screen can open; null otherwise. A link with a folder path
// ([[DM Secrets/DM Guide]]) goes to the note at that path when there is one, otherwise to a note of that name, as before.
function noteLink(target, opts) {
  const path = String(target ?? "").split("#")[0].trim().replace(/\.md$/i, "").toLowerCase(), name = path.split("/").pop().trim();
  if (!name) return null;
  const notes = openableNotes(opts);
  if (path.includes("/")) {
    const tail = "/" + path.replace(/^\/+/, "") + ".md";
    const at = notes.find(n => { try { return decodeURI(String(n.url)).toLowerCase().endsWith(tail); } catch { return false; } });
    if (at) return at.url;
  }
  const hit = notes.find(n => String(n.name).toLowerCase() === name);
  return hit ? hit.url : null;
}
// The lines of a note that name a check, a save, a DC or dice, each with its nearest heading: [{ heading, line }]. The lines as
// written, never a DC worked out (the DM's room dice guide, dm-dice.js, and the Library's rolls, library-panel.js).
const DICE_LINE = /\b(?:DC\s*\d|(?:easy|medium|hard)\s+DC|saving throw|\b(?:str|dex|con|int|wis|cha|strength|dexterity|constitution|intelligence|wisdom|charisma)\s+(?:save|check)|\b(?:roll|rolls)\b.*\bd\d+|\d*d(?:4|6|8|10|12|20|100)\b|\bH\s*d(?:4|6|8|10|12)\b)/i;
function diceLines(text) {
  let heading = ""; const found = [];
  for (const line of stripFront(text).split(/\r?\n/)) {
    if (/^#{1,4}\s/.test(line)) { heading = line.replace(/^#+\s*/, ""); continue; }
    if (DICE_LINE.test(line)) found.push({ heading, line });
  }
  return found;
}
// the reference menu leaves out notes the server marks as housekeeping; they stay openable by link
function menuNotes(notes) { return (notes || []).filter(n => !n.hidden); }

// how a [[#Heading]] link names a heading: its text, case-insensitive, spacing collapsed (as Obsidian matches it)
function headingKey(s) { return String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase(); }

// the "(target)" or "(target &quot;title&quot;)" of a Markdown link or image, in escaped text; a target may hold one level of brackets
const TARGET = "\\(((?:[^()\\s]|\\([^()\\s]*\\))+)(?:\\s+&quot;[^()]*&quot;)?\\)";
// bold/italic, `code`, [text](url), ![alt](path), [[wikilinks]]. opts.base = the URL of the note the text comes from.
// A reader for somebody who may not open everything says so: opts.notes (the notes a link may open), opts.pictures (the
// pictures a ![[Picture.png]] may draw, [{ name, url }]) and opts.may(url) (whether a campaign file may be asked for at all:
// a picture or a linked file it refuses is left out, the link's words stay).
function inline(s, opts) {
  const base = opts && opts.base, keep = [], hold = h => "\u0000" + (keep.push(h) - 1) + "\u0000";
  const back = t => t.replace(/\u0000(\d+)\u0000/g, (_, n) => back(keep[n]));
  const fmt = t => t.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>$1</i>");
  const allowed = u => !opts || typeof opts.may !== "function" || !!opts.may(u);
  // [[Note#Heading]] in a reader that names its notes: the link also says which heading of that note to show (data-jump, by headingKey)
  const noteA = (url, label, target) => {
    const at = opts && Array.isArray(opts.notes) && String(target ?? "").includes("#") ? headingKey(String(target).split("#").pop()) : "";
    return hold(`<a class="wl" href="${esc(url)}" data-note="${esc(url)}"${at && !at.startsWith("^") ? ` data-jump="${esc(at)}"` : ""}>${label}</a>`);
  };
  let t = esc(String(s ?? "").replace(/\u0000/g, ""));
  t = t.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${c}</code>`));
  // ![[Picture.png]] or ![[Picture.png|200]]: drawn when the catalog names the picture (the DM's, in a campaign pack); ![[Note]]
  // becomes a link to a note this screen can open. Any other embed is dropped, as before.
  t = t.replace(/!\[\[([^\]]*)\]\]/g, (_, body) => {
    const [target, size] = unesc(body).split(/\\?\|/), name = target.split("#")[0].trim().split("/").pop().toLowerCase();
    if (!name) return "";
    if (/\.(png|jpe?g|webp|gif)$/.test(name)) {
      const known = opts && Array.isArray(opts.pictures) ? opts.pictures : typeof catalog !== "undefined" && catalog && (typeof isDM !== "function" || isDM()) ? catalog.pictures || [] : [];
      const pic = known.find(x => x && String(x.name).toLowerCase() === name);
      const url = pic && allowed(contentUrl(pic.url)) && contentUrl(pic.url), width = /^\d{2,4}$/.test((size || "").trim()) ? ` width="${size.trim()}"` : "";
      return url ? hold(`<img class="note-img" src="${esc((typeof ContentKey === "object" ? ContentKey.src(url) : url))}" alt="${esc(name.replace(/\.\w+$/, ""))}"${width} loading="lazy">`) : "";
    }
    const url = noteLink(target, opts);
    return url ? noteA(url, esc(target.split("#")[0].trim().split("/").pop()), target) : "";
  });
  t = t.replace(new RegExp("!\\[([^\\]]*)\\]" + TARGET, "g"), (_, alt, src) => {
    const url = contentUrl(unesc(src), base);
    return url && /\.(png|jpe?g|webp|gif)$/i.test(url) && allowed(url) ? hold(`<img class="note-img" src="${esc((typeof ContentKey === "object" ? ContentKey.src(url) : url))}" alt="${alt.replace(/\u0000\d+\u0000/g, "")}" loading="lazy">`) : "";
  });
  t = t.replace(new RegExp("\\[([^\\]]+)\\]" + TARGET, "g"), (_, label, href) => {
    const raw = unesc(href);
    if (!safeHref(raw)) return fmt(label);
    const inside = /^https?:/i.test(raw) ? "" : contentUrl(raw, base), note = inside && openableNotes(opts).find(n => sameUrl(n.url, inside));
    if (note) return noteA(note.url, fmt(label), raw);
    if (inside && !allowed(inside)) return fmt(label);
    return hold(`<a href="${esc(inside ? (typeof ContentKey === "object" ? ContentKey.src(inside) : inside) : raw)}" target="_blank" rel="noopener noreferrer">${fmt(label)}</a>`);
  });
  t = t.replace(/\[\[([^\]|\\]+)(?:\\?\|([^\]]+))?\]\]/g, (_, target, label) => {
    // [[#Heading]] or [[#Heading|Label]]: a heading of this same note. It jumps there only when opts.headings (the note's
    // rendered headings, by headingKey) has it; otherwise it is plain text, never a dead link.
    if (/^\s*#/.test(target)) {
      const parts = target.split("#").map(p => p.trim()).filter(Boolean), key = parts.length ? headingKey(unesc(parts[parts.length - 1])) : "";
      const text = fmt(label || parts.join(" > "));
      return key && !key.startsWith("^") && opts && opts.headings && opts.headings.has(key) ? hold(`<button type="button" class="hjump" data-jump="${esc(key)}">${text}</button>`) : text;
    }
    const url = noteLink(unesc(target), opts), text = fmt(label || target);
    return url ? noteA(url, text, unesc(target)) : text;
  });
  return back(fmt(t));
}
// inside a read-aloud quote, the "*Turn it down:* ..." line is the gentler wording to use instead: it is set apart
const GENTLER = /^\s*[*_]{1,2}Turn it down\b/i;
const LIST =/^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
// bulleted, numbered and task lists; an item indented under another becomes a list inside it
function listHtml(rows, il) {
  const items = rows.map(r => { const m = r.match(LIST); return { ind: Math.min(32, m[1].replace(/\t/g, "    ").length), num: /^\d/.test(m[2]) ? parseInt(m[2], 10) : null, text: m[3] }; });
  let p = 0;
  const build = ind => { // one list: the items at this indent that are all numbered or all bulleted
    const ol = items[p].num !== null;
    let h = ol ? `<ol${items[p].num === 1 ? "" : ` start="${items[p].num}"`}>` : "<ul>";
    while (p < items.length && items[p].ind === ind && (items[p].num !== null) === ol) {
      const it = items[p++], task = it.text.match(/^\[([ xX])\]\s+(.*)$/);
      h += task ? `<li class="task"><label><input type="checkbox" disabled${task[1] === " " ? "" : " checked"}> ${il(task[2])}</label>` : `<li>${il(it.text)}`;
      while (p < items.length && items[p].ind > it.ind) h += build(items[p].ind);
      h += "</li>";
    }
    return h + (ol ? "</ol>" : "</ul>");
  };
  let html = "";
  while (p < items.length) html += build(items[p].ind);
  return html;
}
// small Markdown renderer: headings, tables, lists, rules, read-aloud quotes and the inline marks above.
// opts.base = the note's URL (for its links and images); opts.readAloud = the first quote is read-aloud text even without the label
function md(text, opts) {
  opts = opts || {};
  const lines = stripFront(text).split("\n"), il = s => inline(s, opts); let html = "", i = 0, firstQuote = !!opts.readAloud;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\|/.test(l)) {
      const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      html += "<table>" + rows.filter(r => !/^\|[\s|:-]+\|$/.test(r)).map((r, n) =>
        "<tr>" + r.replace(/^\||\|\s*$/g, "").replace(/\\\|/g, "\u0001").split("|").map(c => `<${n ? "td" : "th"}>${il(c.replace(/\u0001/g, "|").trim())}</${n ? "td" : "th"}>`).join("") + "</tr>").join("") + "</table>";
      continue;
    }
    if (/^>/.test(l)) {
      const q = []; while (i < lines.length && /^>/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ""));
      const read = firstQuote || /read aloud/i.test(q.join(" ")); firstQuote = false;
      html += `<blockquote class="${read ? "readaloud" : ""}">${q.filter(x => x.trim()).map(x => `<p${GENTLER.test(x) ? ' class="gentler"' : ""}>${il(x)}</p>`).join("")}</blockquote>`;
      continue;
    }
    if (/^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(l)) { html += "<hr>"; i++; continue; }
    if (LIST.test(l)) {
      const it = []; while (i < lines.length && LIST.test(lines[i])) it.push(lines[i++]);
      html += listHtml(it, il); continue;
    }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) html += opts.headings ? `<h5 data-heading="${esc(headingKey(h[2]))}">${il(h[2])}</h5>` : `<h5>${il(h[2])}</h5>`;
    else if (l.trim()) { const p = il(l); if (p.trim()) html += `<p>${p}</p>`; }
    i++;
  }
  return html;
}
// A Scene written without "###" headings is a read-aloud quote and a list of "- **Name:** text" bullets. Each bullet becomes a
// stage of its own, after the quote. Returns null when the body is not shaped like that, otherwise
// { intro, stages: [{ title, body, readAloud }], outro } (intro / outro = the text before and after the bullets).
function sceneStages(body) {
  const intro = [], outro = [], bullets = [], quote = []; let cur = null, quoting = false, quoted = false;
  for (const l of normNote(body).split("\n")) {
    const b = l.match(/^[-*+]\s+\*\*([^*]+?)(?::\*\*|\*\*:)\s*(.*)$/);
    if (quoting && /^>/.test(l)) { quote.push(l); continue; }
    if (quoting) { quoting = false; quoted = true; }
    if (b) { const name = b[1].trim(); cur = { title: name.charAt(0).toUpperCase() + name.slice(1), body: [b[2]] }; bullets.push(cur); continue; }
    if (!quoted && /^>/.test(l)) { quoting = true; cur = null; quote.push(l); continue; }
    if (cur && (!l.trim() || /^\s/.test(l))) { cur.body.push(l); continue; } // wrapped text or a list inside the bullet
    cur = null; (bullets.length ? outro : intro).push(l);
  }
  if (bullets.length < 2) return null;
  const seen = {}, stages = bullets.map(s => { const n = seen[s.title] = (seen[s.title] || 0) + 1; return { title: n > 1 ? `${s.title} (${n})` : s.title, body: s.body.join("\n").trim() }; });
  // the stage is already titled "Read aloud": a plain "Read aloud:" label at the start of the quote is not shown a second time
  if (quote.length) stages.unshift({ title: "Read aloud", body: quote.join("\n").replace(/^(>\s?)(?:[*_]{1,2}Read aloud:?[*_]{1,2}:?|Read aloud:)\s*/i, "$1"), readAloud: true });
  return { intro: intro.join("\n").trim(), stages, outro: outro.join("\n").trim() };
}

// ---------- the reference reader: a note as one collapsible section per "##" heading ----------
// opts.headings collects every heading the reader shows, so a [[#Heading]] link to one of them becomes a jump control
// and a link to any other heading stays plain text. more: what else the reader tells the renderer (inline: notes, pictures, may)
function refNoteHtml(text, url, more) {
  const secs = sections(text, 2), headings = new Set(), o = { ...more, base: url, headings };
  const add = t => { for (const l of normNote(t).split("\n")) { const m = l.match(/^#{1,4}\s+(.*)/); if (m) headings.add(headingKey(m[1])); } };
  if (!secs.length) { add(stripFront(text)); return `<div class="note-body">${md(text, o)}</div>`; }
  const intro = noteIntro(text);
  add(intro); for (const s of secs) { headings.add(headingKey(s.title)); add(s.body); }
  const top = md(intro, o); // the lines above the first section
  return (top ? `<div class="note-body note-intro">${top}</div>` : "") +
    secs.map(s => `<details class="stage"><summary data-heading="${esc(headingKey(s.title))}">${inline(s.title, o)}</summary><div class="note-body">${md(s.body, o)}</div></details>`).join("");
}
// a [[#Heading]] control was clicked: open the first heading of that name in root (and every section around it) and scroll to it
function jumpToHeading(control, root) {
  const key = control && control.dataset ? control.dataset.jump : "";
  const target = key && [...root.querySelectorAll("[data-heading]")].find(el => el.dataset.heading === key);
  if (!target) return false;
  for (let d = target.closest("details"); d; d = d.parentElement ? d.parentElement.closest("details") : null) d.open = true;
  target.scrollIntoView({ block: "start" });
  return true;
}
