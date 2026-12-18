"use strict";
// Flying, hovering and climbing (Phase 16E), 2014 rules. Pure: no game state, no I/O.
//   speedsFromText  a stat block's speed line ("30 ft., fly 40 ft. (hover), climb 20 ft.") as numbers and a hover flag
//   modes           a creature's fly and climb speeds and hover, from a derived sheet's speeds and/or a stat block's line
//   flightLost      why a flying creature can no longer stay up by flying: it is prone, its speed is 0 or it has no hit points
//   staysAloft      a creature that has lost its flight stays up only if it can hover (or the DM holds it aloft)
//   verticalFeet    the movement a change of height uses: the difference in feet
// 2014 rules followed: a flying creature that is knocked prone, has its speed reduced to 0 or is otherwise deprived of the
// ability to move falls, unless it can hover or is held aloft by magic. Incapacitated alone does not stop a creature moving,
// so it does not make it fall; the conditions that include speed 0 (paralyzed, petrified, stunned, unconscious) do.
const finite = n => typeof n === "number" && Number.isFinite(n);
const feet = n => finite(n) && n > 0 ? Math.min(1000, Math.round(n)) : 0;
// "30 ft., fly 40 ft. (hover; fly 30 ft. once ...)", "20 ft., climb 10 ft.", "30 ft. (no flying)". The first number of each
// kind counts; the walking speed is the first bare number. Text that says nothing about a kind gives 0 for it.
function speedsFromText(text) {
  const s = typeof text === "string" ? text.slice(0, 300) : "";
  const out = { walk: 0, fly: 0, climb: 0, swim: 0, burrow: 0, hover: false };
  const walk = /^\s*(\d{1,4})\s*ft/i.exec(s);
  if (walk) out.walk = feet(Number(walk[1]));
  for (const kind of ["fly", "climb", "swim", "burrow"]) {
    const m = new RegExp("\\b" + kind + "\\s+(\\d{1,4})\\s*ft\\.?(\\s*\\(([^)]*)\\))?", "i").exec(s);
    if (!m) continue;
    out[kind] = feet(Number(m[1]));
    if (kind === "fly" && m[3] && /\bhover\b/i.test(m[3])) out.hover = true;
  }
  return out;
}
// A creature's movement modes: { fly, climb, hover, known }. speeds: a derived sheet's speeds ({ walk, fly, climb, ... }),
// text: a stat block's speed line; either may be missing. known is false when nothing told us (a hand-filled sheet, a monster
// with no speed line): such a creature has no fly or climb speed as far as the table knows.
function modes({ speeds, text } = {}) {
  const fromText = typeof text === "string" && text.trim() ? speedsFromText(text) : null;
  const sp = speeds && typeof speeds === "object" ? speeds : null;
  const fly = Math.max(feet(sp && sp.fly), fromText ? fromText.fly : 0);
  const climb = Math.max(feet(sp && sp.climb), fromText ? fromText.climb : 0);
  const hover = !!(fromText && fromText.hover) || !!(sp && sp.hover === true);
  return { fly, climb, hover: hover && fly > 0, known: !!(fromText || sp) };
}
// Why a flying creature cannot keep itself up: "prone", the speed-0 reasons, or "0 hit points"; null when it still can.
// speed: { speed, reasons } as engine/conditions-2014.js speed answers (the server's tokenSpeed); conds: its conditions;
// down: it has 0 hit points or fewer.
function flightLost({ speed, conds, down } = {}) {
  const list = Array.isArray(conds) ? conds : [];
  if (down) return "0 hit points";
  if (list.includes("prone")) return "prone";
  if (speed && speed.speed === 0) return "speed 0" + (Array.isArray(speed.reasons) && speed.reasons.length ? " (" + speed.reasons.join(", ") + ")" : "");
  return null;
}
// Whether a creature that lost its flight (flightLost) stays where it is: it hovers, or the DM holds it aloft.
const staysAloft = ({ hover, held } = {}) => !!hover || !!held;
// The movement a change of height uses, in feet (flying up or down costs its distance, as moving across does).
const verticalFeet = (from, to) => finite(from) && finite(to) ? Math.abs(to - from) : 0;
module.exports = Object.freeze({ speedsFromText, modes, flightLost, staysAloft, verticalFeet });
