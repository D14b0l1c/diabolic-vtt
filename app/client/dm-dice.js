// DM-only dice reference for the currently mounted campaign.
// Existing server roll action handles random results and chat visibility.
let dmDiceMap = null, dmDiceNote = null;
function renderDMDiceGuide() {
  if (!isDM()) return;
  const note = (catalog.notes || []).find(n => n.name === "DM Dice and Checks");
  if ((note?.url || "") !== dmDiceNote) {
    dmDiceNote = note?.url || "";
    const url = dmDiceNote, box = $("#dmCampaignDice");
    box.textContent = url ? "Loading campaign dice reference..." : "No campaign-specific dice reference supplied.";
    if (url) getNote(url).then(text => {
      if (!isDM() || dmDiceNote !== url) return;
      box.innerHTML = text ? sections(text, 2).map(s => '<details><summary>' + inline(s.title) + '</summary><div class="note-body">' + md(s.body) + '</div></details>').join("") : '<p class="hint">Campaign dice reference unavailable.</p>';
    });
  }
  const map = (catalog.maps || []).find(m => m.url === viewMap());
  const url = map?.note || "";
  if (dmDiceMap !== url) {
    dmDiceMap = url;
    const box = $("#dmRoomDice");
    box.textContent = url ? "Loading room checks..." : "No current room reference.";
    if (url) getNote(url).then(text => {
      if (!isDM() || dmDiceMap !== url) return;
      // Show original lines with their nearest heading, never infer a DC.
      let heading = "", found = [];
      for (const line of stripFront(text).split(/\r?\n/)) {
        if (/^#{1,4}\s/.test(line)) { heading = line.replace(/^#+\s*/, ""); continue; }
        if (/\b(?:DC\s*\d|(?:easy|medium|hard)\s+DC|saving throw|\b(?:str|dex|con|int|wis|cha|strength|dexterity|constitution|intelligence|wisdom|charisma)\s+(?:save|check)|\b(?:roll|rolls)\b.*\bd\d+|\d*d(?:4|6|8|10|12|20|100)\b|\bH\s*d(?:4|6|8|10|12)\b)/i.test(line)) found.push({heading,line});
      }
      box.innerHTML = '<details><summary>Current room: ' + esc(map.name) + ' — dice and checks</summary><p class="hint">Extracted from the room note; read This room for complete triggers, twists and consequences.</p>' + (found.length ? found.map(x=>'<p><b>'+esc(x.heading)+'</b><br>'+inline(x.line)+'</p>').join("") : '<p>No matching dice or check lines. Consult the full room note.</p>') + '</details>';
    });
  }
}
$("#dmDiceRoll").addEventListener("click", async () => {
  if (!isDM()) return;
  const status = $("#dmDiceStatus"), button = $("#dmDiceRoll");
  const expr = $("#dmDiceExpr").value.trim().replace(/\s/g,"").toLowerCase();
  const mod = Number($("#dmDiceMod").value), adv = $("#dmDiceAdv").value;
  if (!/^(?:[1-9]\d?d(?:4|6|8|10|12|20|100)|d(?:4|6|8|10|12|20|100))(?:[+-](?:[1-9]\d?d(?:4|6|8|10|12|20|100)|d(?:4|6|8|10|12|20|100)|\d{1,3}))*$/.test(expr) || !Number.isInteger(mod) || Math.abs(mod)>99) {
    status.textContent = "Enter valid dice and an integer modifier from -99 to 99."; return;
  }
  const count = [...expr.matchAll(/(\d*)d\d+/g)].reduce((n,m)=>n+Number(m[1]||1),0);
  if(count>50 || (adv && !/^(?:1)?d20(?:[+-]\d{1,3})*$/.test(expr))) {
    status.textContent = "Use at most 50 dice; advantage/disadvantage requires a single d20 plus flat modifiers."; return;
  }
  const label = $("#dmDiceLabel").value.trim() || "DM dice roll";
  button.disabled = true;
  try {
    const response = await send({type:"roll",expr:expr+(mod?(mod>0?"+":"")+mod:""),label,adv,secret:$("#dmDiceSecret").checked,channel:"public"});
    status.textContent = response.ok ? "Roll submitted. See Chat for result." : "Roll request failed.";
  } catch { status.textContent = "Connection failed. Check Chat before retrying."; }
  finally { button.disabled = false; }
});
