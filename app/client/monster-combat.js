// Individual monster attacks and level-gated ability reference.
function mcToken(){return (state.tokens||[]).find(t=>t.id===$("#mcAttacker").value);}
function mcProfile(t){return t&&((typeof CreatureProfileView==="object"&&CreatureProfileView.monsterOf(t))||(catalog.monsters||[]).find(m=>Scaling.key(m.name)===Scaling.key(t.name)));}
// A token of a creature with a profile in the campaign pack: its own statistics, at the level kept on it (creature-profile-view.js).
function mcPack(t){return t&&typeof CreatureProfileView==="object"?CreatureProfileView.tokenStats(t):null;}
// The attack list of such a creature: shown when it has more than one attack, and sent with the roll.
const mcAttackRow=()=>{const box=$("#mcAttack");return box.parentElement||box;};
function mcAttackList(pack){
 const box=$("#mcAttack"),row=mcAttackRow(),list=pack?pack.attackList.filter(a=>a.expr):[];
 row.hidden=list.length<2;
 const key=list.map(a=>a.name).join("|");if(box.dataset.key!==key){box.dataset.key=key;encounterOptions(box,list.map(a=>[a.name,a.name]));}
 return list.find(a=>a.name===box.value)||list[0]||null;
}
// An attacker reads "Name (18 HP)". Only tokens that share a name get a number, so "Sinister Clown 1" is not numbered twice.
function mcAttackerLabel(t,tokens){
 const same=tokens.filter(x=>x.name===t.name);
 return t.name+(same.length>1?" #"+(same.indexOf(t)+1):"")+" ("+t.hp+" HP)";
}
// One line of the attack history. A miss says so once; other results add what happened to the damage.
function mcResultLine(r){
 return r.monster+(r.attackName?" ("+r.attackName+")":"")+" → "+r.hero+": "+r.attack.total+" vs AC "+r.ac+(r.acReason?" ("+r.acReason+")":"")+" · "+(r.critical?"Critical":r.hit?"Hit":"Miss")+(r.damage?" · "+r.damage.total+" raw damage":"")+(r.status==="miss"?"":" · "+r.status);
}
// The target's AC (server: monsterCombatRoll acMode). "sheet": the hero's sheet AC, which the server raises or lowers by its
// active effects; the box shows the sheet's and cannot be typed in. "base": the AC typed, then the effects added once.
// "final": the AC typed is the AC used, nothing added. A new hero fills the box with its sheet AC.
const MC_AC_HINTS={sheet:"The hero's sheet AC; the server adds its active effects.",base:"The AC you type, then the hero's active effects added once (cover, a different armor).",final:"The AC you type is used as it is: no effect is added."};
function mcACMode(){const m=$("#mcACMode").value;$("#mcAC").disabled=m==="sheet";$("#mcACHint").textContent=MC_AC_HINTS[m]||"";if(m==="sheet")mcHeroAC();}
function mcHeroAC(){const h=(state.sheets||[]).find(s=>s.id===$("#mcHero").value);if(h)$("#mcAC").value=h.ac;}
// What the Roll button sends for the AC: the mode, and the AC typed unless the sheet's is used.
function mcACRequest(mode,typed){return mode==="base"||mode==="final"?{acMode:mode,ac:Number(typed)}:{acMode:"sheet"};}
let mcAbilityKey="";
// The attacker starts on the monster whose turn it is (state.init[room]: order, turn, round; nobody is up while rolls are
// awaited). It is chosen once per turn, so a DM's own pick stands until the turn moves on; on a hero's turn, or with no
// fight, the list keeps its pick as before. The key names the room, round, turn and creature, so any of them changing counts.
let mcTurnKey="";
function mcTurnPick(it,tokens,room){
 const cur=it&&!it.waiting&&Array.isArray(it.order)?it.order[it.turn]:null;
 const key=cur?[room,it.round,it.turn,cur.tokenId].join("|"):"";
 return {key,tokenId:cur&&tokens.some(t=>t.id===cur.tokenId)?cur.tokenId:null};
}
function renderMonsterCombat(){
 if(!isDM())return;
 const room=viewMap(), L=state.campaign?.L||1;
 const tokens=(state.tokens||[]).filter(t=>t.map===room&&["monster","villain"].includes(t.kind)&&!t.sheetId&&t.hp>0);
 const heroes=SheetRoles.present(state.sheets).filter(s=>s.room===room);
 const oldHero=$("#mcHero").value;
 encounterOptions($("#mcAttacker"),tokens.map(t=>[t.id,mcAttackerLabel(t,tokens)]));
 const turn=mcTurnPick((state.init||{})[room],tokens,room);
 if(turn.key!==mcTurnKey){mcTurnKey=turn.key;if(turn.tokenId&&$("#mcAttacker").value!==turn.tokenId){$("#mcAttacker").value=turn.tokenId;mcAbilityKey="";}}
 encounterOptions($("#mcHero"),heroes.map(h=>[h.id,h.name]));
 if(oldHero!==$("#mcHero").value)mcHeroAC();
 const t=mcToken(), m=mcProfile(t), p=m&&profCache[m.name];
 const pack=mcPack(t),attack=mcAttackList(pack);
 const stats=pack||(m&&!m.pack&&(m.villain||p)?monsterStats(m,L):null);
 $("#mcStats").textContent=pack?(t.stat?"Level "+pack.L+" (kept for this creature)":"Level "+pack.L+" (chosen when the fight starts)")+" · "+(attack?CreatureProfileView.attackText(attack):"no attack")+" · "+pack.attacks+" attacks per Attack action · save DC "+(pack.dc??"—"):stats?"Level "+L+" · attack "+Scaling.sign(stats.atk)+" · damage "+(stats.dmg||stats.claw)+" · "+(stats.attacks||stats.claws)+" attacks per Attack action · save DC "+stats.dc:"Select a monster with a loaded profile.";
 $("#mcRoll").disabled=!stats||!$("#mcHero").value;
 const key=JSON.stringify([t?.id,pack?[pack.L,t.form&&t.form.tag,t.form&&t.form.rolled,t.stat&&t.stat.influence]:L,!!p,!!m?.villain]);
 if(key!==mcAbilityKey){
  mcAbilityKey=key;const box=$("#mcAbilities");box.replaceChildren();
  const add=(name,kind,description)=>{
   const d=document.createElement("details"), h=document.createElement("summary"), body=document.createElement("p");
   h.textContent=name+" · "+kind;body.textContent=description;d.append(h,body);
   if(stats&&!pack){
    const b=document.createElement("button");b.className="mini";b.textContent="Prepare save request (choose ability)";
    b.onclick=()=>{if(!isDM())return;$("#encounterHero").value=$("#mcHero").value;$("#encounterKind").value="save";$("#encounterSkill").value="";$("#encounterTargetDC").value=stats.dc;$("#encounterLabel").value=name;$("#encounterAdv").value="";encounterBonus();$("#mcStatus").textContent="Choose the saving throw ability and confirm the actual DC before sending.";};
    if(/save|saving throw/i.test(description))d.append(b);
   }
   box.append(d);
  };
  for(const a of (pack?null:stats?.abilities)||[])add(a.name,a.kind,a.description);
  // a pack creature's powers: the save button fills in the power's own ability and DC
  for(const w of pack?pack.powers:[]){add(w.name,CreatureProfileView.powerLine(w),[w.text,w.counter].filter(Boolean).join(" "));
   if(w.save){const b=document.createElement("button");b.className="mini";b.textContent="Prepare "+w.save.toUpperCase()+" save, DC "+w.dc;
    b.onclick=()=>{if(!isDM())return;$("#encounterHero").value=$("#mcHero").value;$("#encounterKind").value="save";$("#encounterAbility").value=w.save;$("#encounterSkill").value="";$("#encounterTargetDC").value=w.dc;$("#encounterLabel").value=w.name;$("#encounterAdv").value="";encounterBonus();$("#mcStatus").textContent="Check the save request, then send it.";};
    box.lastElementChild.append(b);}}
  if(m?.villain&&stats)add("Night's Grasp","action","Dexterity save against DC "+stats.dc+"; use the final encounter rules. Recharge 5–6.");
 }
 const history=$("#mcHistory");
 if(history.contains(document.activeElement))return;
 history.replaceChildren();
 for(const r of (state.monsterCombatRolls||[]).filter(r=>r.map===room).slice(-50).reverse()){
  const p=document.createElement("div");p.className="ab";
  const text=document.createElement("p");text.textContent=mcResultLine(r);p.append(text);
  if(r.status==="pending"){
   const n=document.createElement("input");n.type="number";n.min="0";n.max="999";n.value=r.damage.total;n.setAttribute("aria-label","Confirmed damage after defenses");
   const b=document.createElement("button");b.className="mini";b.textContent="Apply confirmed damage";
   b.onclick=()=>{const amount=Number(n.value);if(Number.isInteger(amount)&&amount>=0&&amount<=999&&confirm("Apply damage after defenses and special effects?"))encounterSend({type:"monsterCombatResolve",id:r.id,amount},b);};
   const x=document.createElement("button");x.className="mini";x.textContent="Discard";x.onclick=()=>{if(confirm("Discard this pending result?"))encounterSend({type:"monsterCombatResolve",id:r.id,discard:true},x);};
   p.append(n,b,x);
  }
  history.append(p);
 }
}
$("#mcHero").onchange=mcHeroAC;
$("#mcACMode").onchange=mcACMode;mcACMode();
$("#mcAttacker").onchange=()=>{mcAbilityKey="";renderMonsterCombat();};
$("#mcRoll").onclick=()=>{if(isDM())encounterSend({type:"monsterCombatRoll",map:viewMap(),tokenId:$("#mcAttacker").value,sheetId:$("#mcHero").value,...mcACRequest($("#mcACMode").value,$("#mcAC").value),adjustment:Number($("#mcAdj").value),adv:$("#mcAdv").value,...(!mcAttackRow().hidden&&$("#mcAttack").value?{attack:$("#mcAttack").value}:{})},$("#mcRoll"));};
$("#mcAttack").onchange=()=>renderMonsterCombat();
