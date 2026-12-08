// Diabolic VTT - which addresses may be stored as the picture of a token or a character sheet.
// A picture is always one the tabletop serves itself: a campaign image (/content/...), an uploaded token (/uploads/...),
// an uploaded map (/map-uploads/...), a lettered token drawn on request (/letter/A-120.svg) or the built-in /minion.svg.
// Anything else (another site, a script address, text with quotes or angle brackets) is not a picture and is not stored.
"use strict";

// the characters encodeURI and encodeURIComponent leave or produce in a path: no quotes, spaces, angle brackets or backslashes
const SERVED = /^\/(?:uploads|content|map-uploads)\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/]+\.(?:png|jpe?g|webp|gif)$/i;
const BUILT_IN = /^\/(?:letter\/[A-Z0-9_]-\d{1,3}\.svg|minion\.svg)$/;
const MAX = 300;

// The address when it is one of ours, otherwise "" (no picture).
function pictureUrl(value) {
  if (typeof value !== "string" || !value || value.length > MAX) return "";
  if (BUILT_IN.test(value)) return value;
  if (!SERVED.test(value)) return "";
  if (value.includes("..") || value.includes("//")) return "";       // no climbing out of the folder, no second address
  if (/%(?![0-9a-f]{2})/i.test(value) || /%(?:00|2f|5c)/i.test(value)) return ""; // only whole %-codes, none that hide a slash
  return value;
}
// A token with no picture gets a lettered one: the first letter of the name, the colour picked from the name.
function letterUrl(name) {
  const n = String(name || "?").trim(), ch = (n.match(/[A-Za-z0-9]/) || ["_"])[0].toUpperCase();
  let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `/letter/${ch}-${h}.svg`;
}

module.exports = { pictureUrl, letterUrl, MAX };
