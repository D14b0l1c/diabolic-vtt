"use strict";
// Find beyond the free rules (lookup.js): character sheets, maps, the tokens on the map on screen, the campaign's guides and
// a player's journal, by name. What each screen may find (docs/ui-design-system.md, Global search):
// - the DM: every sheet, every map (with its room notes), every token on the map being viewed and the campaign's guides;
// - a player: their own sheets (heroes and companions) and the tokens of those sheets the server sent, and their own journal
//   (the pins the DM showed them, the clues revealed so far). Never another player's sheet, an NPC or monster, a map, a guide,
//   a hidden token, or anything of the catalog the page holds for other reasons.
// It only ever looks at what the server already sent to this screen, and filters that again by role.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.LookupIndex=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const PER_KIND=8;
  const text=v=>typeof v==="string"?v:"";
  const list=v=>Array.isArray(v)?v:[];
  // names that start with the words typed come first, then names that only contain them
  function rank(items,q,name){
    const lower=x=>text(name(x)).toLowerCase(),hit=items.filter(x=>lower(x).includes(q));
    return hit.filter(x=>lower(x).startsWith(q)).concat(hit.filter(x=>!lower(x).startsWith(q))).slice(0,PER_KIND);
  }
  // q: what was typed. at: { dm, me, sheets, maps, tokens, viewMap, notes, pins, clues }. Returns { kind, id, name, detail } rows.
  // notes: the catalog's guides (DM only). pins: [{ map, title }] the player's journal pins. clues: [{ n, title }] revealed.
  function matches(q,at){
    q=text(q).trim().toLowerCase();
    if(q.length<2||!at)return [];
    const dm=!!at.dm,sheets=list(at.sheets),tokens=list(at.tokens);
    const mine=s=>!!s&&!s.limited&&(dm||(!!at.me&&s.owner===at.me));
    const out=[];
    for(const s of rank(sheets.filter(mine),q,s=>s.name))
      out.push({kind:"sheet",id:s.id,name:text(s.name),detail:"Character sheet"+(s.cls?" · "+text(s.cls):"")});
    if(dm)for(const m of rank(list(at.maps),q,m=>m.name))
      out.push({kind:"map",id:m.url,name:text(m.name),detail:m.url===at.viewMap?"Map and room notes (on screen)":"Map and room notes: switch to it"});
    const sheetOf=t=>t.sheetId?sheets.find(s=>s.id===t.sheetId):null;
    const seen=tokens.filter(t=>t&&t.map===at.viewMap&&(dm||(!t.hidden&&mine(sheetOf(t)))));
    for(const t of rank(seen,q,t=>t.name))
      out.push({kind:"token",id:t.id,name:text(t.name),detail:"Token on this map"+(t.hidden?" (hidden)":"")});
    if(dm)for(const n of rank(list(at.notes).filter(n=>n&&!n.hidden&&typeof n.url==="string"),q,n=>n.name))
      out.push({kind:"guide",id:n.url,name:text(n.name),detail:"Guide"+(n.group?" · "+text(n.group):"")});
    if(!dm){
      const pins=list(at.pins).map((p,i)=>({...p,i})).filter(p=>p&&text(p.title));
      for(const p of rank(pins,q,p=>p.title))out.push({kind:"pin",id:String(p.i),name:text(p.title),detail:"Journal note"});
      for(const c of rank(list(at.clues).filter(c=>c&&text(c.title)),q,c=>c.title))out.push({kind:"clue",id:String(c.n),name:text(c.title),detail:"Clue"});
    }
    return out;
  }
  return Object.freeze({matches,PER_KIND});
});
