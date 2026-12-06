// Diabolic VTT - shared helpers for showing the campaign's Obsidian notes
const esc = v => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const noteCache = {};
async function getNote(url) { if (!url) return ""; if (!(url in noteCache)) noteCache[url] = await fetch(url).then(r => r.ok ? r.text() : "").catch(() => ""); return noteCache[url]; }
function stripFront(text) { return text.replace(/^---[\s\S]*?\n---\n/, ""); }
// the body of a "## Title" or "### Title" section, up to the next heading of the same or higher level
function section(text, title) {
  const lines = text.split(/\r?\n/), i = lines.findIndex(l => /^#{2,3}\s/.test(l) && l.includes(title));
  if (i < 0) return "";
  const lvl = lines[i].match(/^#+/)[0].length, out = [];
  for (let j = i + 1; j < lines.length && !(new RegExp(`^#{1,${lvl}}\s`).test(lines[j])); j++) out.push(lines[j]);
  return out.join("\n");
}
// split a note into its sections at a given heading level: [{ title, body }]
function sections(text, level) {
  const out = []; let cur = null;
  for (const l of stripFront(text).split(/\r?\n/)) {
    const m = l.match(/^(#{1,4})\s+(.*)/);
    if (m && m[1].length <= level) { if (cur) out.push(cur); cur = m[1].length === level ? { title: m[2].trim(), body: [] } : null; continue; }
    if (cur) cur.body.push(l);
  }
  if (cur) out.push(cur);
  return out.map(s => ({ title: s.title, body: s.body.join("\n") }));
}
function inline(s) {
  return esc(s).replace(/!\[\[[^\]]*\]\]/g, "").replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>$1</i>");
}
// small Markdown renderer: headings, tables, lists, read-aloud quotes, bold/italic, wikilinks
function md(text) {
  const lines = stripFront(text).split(/\r?\n/); let html = "", i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\|/.test(l)) {
      const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      html += "<table>" + rows.filter(r => !/^\|[\s|:-]+\|$/.test(r)).map((r, n) =>
        "<tr>" + r.replace(/^\||\|$/g, "").split("|").map(c => `<${n ? "td" : "th"}>${inline(c.trim())}</${n ? "td" : "th"}>`).join("") + "</tr>").join("") + "</table>";
      continue;
    }
    if (/^>/.test(l)) {
      const q = []; while (i < lines.length && /^>/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ""));
      const read = /read aloud/i.test(q.join(" "));
      html += `<blockquote class="${read ? "readaloud" : ""}">${q.filter(x => x.trim()).map(x => `<p>${inline(x)}</p>`).join("")}</blockquote>`;
      continue;
    }
    if (/^\s*([-*]|\d+\.) /.test(l)) {
      const it = []; while (i < lines.length && /^\s*([-*]|\d+\.) /.test(lines[i])) it.push(lines[i++].replace(/^\s*([-*]|\d+\.) /, ""));
      html += "<ul>" + it.map(x => `<li>${inline(x)}</li>`).join("") + "</ul>"; continue;
    }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) html += `<h5>${inline(h[2])}</h5>`;
    else if (l.trim()) html += `<p>${inline(l)}</p>`;
    i++;
  }
  return html;
}
