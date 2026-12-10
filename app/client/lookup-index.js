"use strict";
// "Look it up" beyond the free rules (lookup.js): character sheets, maps and the tokens on the map on screen, by name.
// The DM finds every sheet, every map and every token on the map being viewed. A player finds only their own sheets and
// the tokens of those sheets; never another player's sheet, an NPC or monster, a map or a hidden token.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.LookupIndex=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const PER_KIND=8;
  const text=v=>typeof v==="string"?v:"";
  // names that start with the words typed come first, then names that only contain them
  function rank(list,q,name){
    const lower=x=>text(name(x)).toLowerCase(),hit=list.filter(x=>lower(x).includes(q));
    return hit.filter(x=>lower(x).startsWith(q)).concat(hit.filter(x=>!lower(x).startsWith(q))).slice(0,PER_KIND);
  }
  // q: what was typed. at: { dm, me, sheets, maps, tokens, viewMap }. Returns { kind, id, name, detail } rows.
  function matches(q,at){
    q=text(q).trim().toLowerCase();
    if(q.length<2||!at)return [];
    const dm=!!at.dm,sheets=Array.isArray(at.sheets)?at.sheets:[],maps=Array.isArray(at.maps)?at.maps:[],tokens=Array.isArray(at.tokens)?at.tokens:[];
    const mine=s=>!!s&&!s.limited&&(dm||(!!at.me&&s.owner===at.me));
    const out=[];
    for(const s of rank(sheets.filter(mine),q,s=>s.name))
      out.push({kind:"sheet",id:s.id,name:text(s.name),detail:"Character sheet"+(s.cls?" · "+text(s.cls):"")});
    if(dm)for(const m of rank(maps,q,m=>m.name))
      out.push({kind:"map",id:m.url,name:text(m.name),detail:m.url===at.viewMap?"Map (on screen)":"Map: switch to it"});
    const sheetOf=t=>t.sheetId?sheets.find(s=>s.id===t.sheetId):null;
    const seen=tokens.filter(t=>t&&t.map===at.viewMap&&(dm||(!t.hidden&&mine(sheetOf(t)))));
    for(const t of rank(seen,q,t=>t.name))
      out.push({kind:"token",id:t.id,name:text(t.name),detail:"Token on this map"+(t.hidden?" (hidden)":"")});
    return out;
  }
  return Object.freeze({matches,PER_KIND});
});
