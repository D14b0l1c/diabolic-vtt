// Diabolic VTT - reading a sheet's hand-typed class text into class + level rows.
// Shared by the sheet's class editor and the tests; pure, no DOM.
(function (root) {
  const LIMIT = 6000; // the server keeps this many characters of each long text field
  const whole = n => Number.isInteger(n) && n >= 1 && n <= 20;
  const squash = t => String(t ?? "").replace(/\s+/g, " ").trim();
  const title = (id, names) => (names || []).find(n => n.toLowerCase() === id) || (id ? id[0].toUpperCase() + id.slice(1) : "");

  // "Fighter 2 / Wizard 2 (Evocation)" with level 4 -> [{ classId: "fighter", level: 2 }, { classId: "wizard", level: 2 }]
  // (a bracket left open at the end, as a line cut short has, is read the same way)
  // Returns null unless every part is a known class and the levels agree with the sheet's level.
  function parse(text, level, names) {
    level = Number(level);
    if (!whole(level)) return null;
    const ids = (names || []).map(n => String(n).toLowerCase());
    const parts = String(text ?? "").replace(/\([^()]*\)/g, " ").replace(/\([^()]*$/, " ").split(/[\/,]/).map(squash).filter(Boolean);
    if (!parts.length) return null;
    const rows = [];
    for (const part of parts) {
      const m = /^([a-z]+) ?(\d{1,2})?$/i.exec(part);
      if (!m) return null;
      const classId = m[1].toLowerCase();
      if (!ids.includes(classId) || rows.some(r => r.classId === classId)) return null;
      rows.push({ classId, level: m[2] === undefined ? null : Number(m[2]) });
    }
    // a lone class name without a number takes the whole sheet level
    if (rows.length === 1 && rows[0].level === null) rows[0].level = level;
    if (rows.some(r => !whole(r.level)) || rows.reduce((n, r) => n + r.level, 0) !== level) return null;
    return rows;
  }

  // Rows the class editor opens with. A sheet that already has a class list keeps it; otherwise the
  // class text is read, and when that fails the single row has no class chosen (never a default one).
  function editorRows(sheet, names) {
    const s = sheet || {};
    if (Array.isArray(s.classes) && s.classes.length) return s.classes.map(c => ({ classId: c.classId, level: c.level }));
    return parse(s.cls, s.level, names) || [{ classId: "", level: whole(Number(s.level)) ? Number(s.level) : 1 }];
  }

  // Saving is only allowed once every row names a known class.
  function ready(rows, names) {
    const ids = (names || []).map(n => String(n).toLowerCase());
    return Array.isArray(rows) && rows.length > 0 && rows.every(r => r && ids.includes(r.classId));
  }

  // The label the server derives for a class list, e.g. "Fighter 2 / Wizard 2".
  const label = (rows, names) => (rows || []).map(r => title(r.classId, names) + " " + r.level).join(" / ");

  // The derived label replaces the class text, so anything extra in the old text (subclass notes in
  // brackets, a custom class name) is carried into a long text field. Returns { field, value } for the
  // field to update, {} when there is nothing extra to keep, or null when no field has room for it.
  function keepText(sheet, rows, names) {
    const s = sheet || {}, old = squash(s.cls);
    if (!old || (Array.isArray(s.classes) && s.classes.length)) return {};
    const same = t => squash(t).toLowerCase() === old.toLowerCase();
    if (same(label(rows, names)) || (rows.length === 1 && same(title(rows[0].classId, names)))) return {};
    const line = "Class notes: " + old;
    for (const field of ["features", "notes"]) {
      const now = String(s[field] ?? "");
      if (now.includes(line)) return {};
      const value = now.trim() ? now.replace(/\s+$/, "") + "\n" + line : line;
      if (value.length <= LIMIT) return { field, value };
    }
    return null;
  }

  const api = { parse, editorRows, ready, label, keepText };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ClassText = api;
})(this);
