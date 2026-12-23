"use strict";
// Creatures with forms (campaign.json "creatureForms", engine/creature-forms.js) on the DM's screen. Two parts:
//   FormRegionsUI           the arithmetic and words, free of the page so they run in tests as they do in the browser
//   the block at the end    the page: "Regions" in the Map Builder (draw a rectangle of whole squares, name it, tag it,
//                           delete it; outlines on the map for the DM, in Build only), and on a token card of a creature with forms its form,
//                           a choice of form, the automatic change switch and that form's powers.
// The regions are part of the map's room setup (/api/map-configuration, type "regions"), which only the DM can read or save;
// the server changes a creature's form when it ends a move in a region (server.js formMoved). Nothing here runs for a player.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.FormRegionsUI=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const TAG=/^[a-z][a-z0-9-]{0,39}$/;
  // The tags a region may carry: every form tag of the campaign's creatures, in order, once each.
  function tags(forms){
    const out=[];
    for(const c of Array.isArray(forms)?forms:[])for(const f of c.forms||[])if(TAG.test(f.tag)&&!out.includes(f.tag))out.push(f.tag);
    return out;
  }
  // A typed tag as it is kept ("Fire " -> "fire"), or "" when it cannot be one.
  function cleanTag(s){const t=String(s??"").trim().toLowerCase();return TAG.test(t)?t:"";}
  // The creature a token is, and its form now, as the server decides it (engine/creature-forms.js identify).
  function identify(t,forms){
    if(!t||!Array.isArray(forms))return null;
    const same=(a,b)=>{const d=u=>{try{return decodeURIComponent(String(u||"")).toLowerCase();}catch{return String(u||"").toLowerCase();}};return d(a)===d(b);};
    if(t.form&&typeof t.form.creature==="string"){
      const c=forms.find(x=>x.creature===t.form.creature);
      if(c)return {creature:c,form:c.forms.find(f=>f.tag===t.form.tag)||c.forms.find(f=>same(f.url,t.url))||null};
    }
    for(const c of forms){const f=(c.forms||[]).find(f=>same(f.url,t.url));if(f)return {creature:c,form:f};}
    // by its identity, the creature's name on it ("Corrupted Elf", "Corrupted Elf 2", "Corrupted Elf - Fire Form"): a token
    // put down with the creature's own picture, in no form yet unless its name ends in a form's name
    const n=t.kind!=="player"&&typeof t.name==="string"?t.name.trim().toLowerCase():"";
    for(const c of forms){
      const k=String(c.creature||"").toLowerCase();
      if(!k||!n.startsWith(k)||!/^(\s*#?\d{1,3})?(\s+[-\u2013\u2014(].*)?$/.test(n.slice(k.length)))continue;
      return {creature:c,form:(c.forms||[]).find(f=>n.endsWith(" - "+f.name.toLowerCase())||n.endsWith(" ("+f.name.toLowerCase()+")"))||null};
    }
    return null;
  }
  const listText=r=>r.name+" ("+r.tag+")";
  // The last roll of a form with an entry roll, as the DM's token card says it: "Now: Fire — Wrath (d6 3)".
  function rolledText(t,form){
    const r=t&&t.form&&t.form.rolled,e=form&&form.entryRoll;
    if(!r||!e||!Number.isInteger(r.n)||t.form.tag!==form.tag)return "";
    return "Now: "+(r.result?r.result+" ":"")+"(d"+e.die+" "+r.n+")";
  }
  // The places in the list of regions whose inside meets the inside of a region with another tag. Where they overlap a creature
  // keeps its form (engine/map-regions.js tagAt), so the Map Builder flags them.
  function overlaps(regions){
    const out=new Set(),E=1e-9,list=Array.isArray(regions)?regions:[];
    list.forEach((a,i)=>list.forEach((b,j)=>{
      if(j<=i||a.tag===b.tag)return;
      if(a.x<b.x+b.w-E&&b.x<a.x+a.w-E&&a.y<b.y+b.h-E&&b.y<a.y+a.h-E){out.add(i);out.add(j);}
    }));
    return out;
  }
  return Object.freeze({TAG,tags,cleanTag,identify,listText,rolledText,overlaps});
});

// ---------- the page ----------
(function(){
  if(typeof document!=="object"||typeof $!=="function"||typeof FormRegionsUI!=="object")return;
  const stage=$("#stage"),board=$("#board"),picture=$("#map"),box=$("#formRegionTools");
  if(!stage||!board||!picture||!box||!stage.addEventListener)return;
  const drawBtn=$("#formRegionDraw"),nameIn=$("#formRegionName"),tagIn=$("#formRegionTag"),tagList=$("#formRegionTags"),list=$("#formRegionList"),status=$("#formRegionStatus"),shown=$("#formRegionShow");
  const dm=()=>typeof isDM==="function"&&isDM();
  const headers=()=>({"Content-Type":"application/json","X-Connection":connection});
  let mode=false,drag=null,marks=null,drawn=null,held={url:null,regions:[],revision:null},asking=null;
  const busy=()=>(typeof MapEditorPanel==="object"&&!!MapEditorPanel&&!!MapEditorPanel.session)||(typeof clickAlign!=="undefined"&&!!clickAlign);
  const point=e=>{const r=picture.getBoundingClientRect();return r.width>0&&r.height>0?{x:(e.clientX-r.left)/r.width*W(),y:(e.clientY-r.top)/r.height*Hh()}:null;};
  const draft=()=>{
    if(!drag||typeof RevealAreasUI!=="object")return null;
    const g=currentMapGrid();
    return RevealAreasUI.rectFor({width:W(),height:Hh(),squareSizePx:g.squareSizePx,offsetXPx:g.offsetXPx,offsetYPx:g.offsetYPx},drag.from,drag.to);
  };
  const say=t=>{status.textContent=t||"";};
  // the outlines and their names belong to Build: in Play or Combat they would lie over the table's map
  const building=()=>typeof MapTabMode==="object"&&!!MapTabMode&&MapTabMode.current()==="build";
  // the map's regions, read from its room setup when the DM looks at another map
  async function load(url,force){
    if(!dm()||!url)return;
    if(!force&&(held.url===url||asking===url))return;
    asking=url;
    try{
      const r=await fetch("/api/map-configuration?map="+encodeURIComponent(url),{headers:headers()});
      if(!r.ok)throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
      const v=await r.json();
      if(viewMap()===url)held={url,regions:(v.configuration&&v.configuration.regions)||[],revision:v.revision||null};
    }catch(e){if(viewMap()===url){held={url,regions:[],revision:null};say("Regions could not be read: "+e.message);}}
    finally{if(asking===url)asking=null;render();}
  }
  async function store(regions,done){
    const url=held.url;
    try{
      const r=await fetch("/api/map-configuration",{method:"POST",headers:headers(),body:JSON.stringify({type:"regions",url,regions,...(held.revision?{revision:held.revision}:{})})});
      if(!r.ok)throw Error(await (typeof refusalText==="function"?refusalText:x=>x.text())(r));
      const v=await r.json();
      held={url,regions:(v.configuration&&v.configuration.regions)||[],revision:v.revision||null};
      say(done);
    }catch(e){say(e.message);await load(url,true);}
    render();
  }
  function render(){
    const on=dm(),url=on?viewMap():null;
    if(mode&&!building()){mode=false;drag=null;say("");} // the DM went back to Play in the middle of drawing
    box.hidden=!on;
    if(on&&url!==held.url)load(url);
    const forms=(typeof catalog==="object"&&catalog&&catalog.forms)||[],tags=FormRegionsUI.tags(forms);
    const want=tags.join("\n");if(tagList.dataset.tags!==want){tagList.dataset.tags=want;tagList.innerHTML=tags.map(t=>`<option value="${esc(t)}"></option>`).join("");}
    drawBtn.setAttribute("aria-pressed",String(mode));drawBtn.classList.toggle("on",mode);
    if(mode&&!status.textContent)say("Drag a rectangle on the map. Esc cancels.");
    stage.classList.toggle("area-drawing",!!mode);
    const regions=on&&held.url===url?held.regions:[];
    const key=JSON.stringify(regions.map(FormRegionsUI.listText).concat([...FormRegionsUI.overlaps(regions)].map(String)));
    if(list.dataset.key!==key){
      list.dataset.key=key;
      const clash=FormRegionsUI.overlaps(regions);
      list.innerHTML=regions.length?regions.map((r,i)=>`<li>${esc(FormRegionsUI.listText(r))}${clash.has(i)?' <b class="bad">overlaps a region with another tag: a creature there keeps its form</b>':""} <button class="mini" type="button" data-region-delete="${i}">Delete</button></li>`).join(""):"<li><small>No regions on this map.</small></li>";
    }
    const rect=draft(),zoom=typeof view==="object"&&view.z>0?view.z:1,show=on&&shown.checked&&building();
    const mk=JSON.stringify([url,show?regions:[],rect,W(),Hh(),zoom]);
    if(mk===drawn)return;
    drawn=mk;
    if(!marks){marks=document.createElement("div");marks.setAttribute("id","formRegionMarks");board.appendChild(marks);}
    marks.textContent="";
    const add=(r,label,more)=>{
      const el=document.createElement("div"),name=document.createElement("span");
      el.className="form-region"+(more||"");
      Object.assign(el.style,{left:r.x*W()+"px",top:r.y*Hh()+"px",width:r.w*W()+"px",height:r.h*Hh()+"px",borderWidth:2/zoom+"px",fontSize:12/zoom+"px"});
      name.textContent=label;el.appendChild(name);marks.appendChild(el);
    };
    if(show)for(const r of regions)add(r,FormRegionsUI.listText(r));
    if(rect)add(rect,"New region"," draft");
  }
  function set(next){
    if(next&&!dm())return;
    if(next&&busy()){if(typeof toast==="function")toast("Close the wall editor or finish lining up the grid first.");return;}
    if(next&&(!nameIn.value.trim()||!FormRegionsUI.cleanTag(tagIn.value))){say("Give the region a name and a tag (such as fire) first.");return;}
    if(next&&typeof RevealAreasPanel==="object"&&RevealAreasPanel)RevealAreasPanel.cancel();
    if(next&&typeof Ruler==="object"&&Ruler.isOn())Ruler.set(false);
    mode=!!next;drag=null;say("");render();
  }
  drawBtn.onclick=()=>set(!mode);
  shown.onchange=()=>render();
  list.addEventListener("click",e=>{
    const i=e.target&&e.target.dataset?e.target.dataset.regionDelete:undefined;
    if(i===undefined||!dm())return;
    const r=held.regions[Number(i)];if(!r)return;
    if(!confirm(`Delete the region ${FormRegionsUI.listText(r)}?`))return;
    store(held.regions.filter((x,j)=>j!==Number(i)),"Region deleted.");
  });
  stage.addEventListener("pointerdown",e=>{
    if(!mode)return;
    if(busy()||!dm()){set(false);return;}
    if(e.pointerType==="mouse"&&e.button!==0)return;
    if(e.target&&e.target.closest&&e.target.closest("#initBar,#tokCard,#roomJump,#drawerBtn,#heroPreviewBanner,.door-marker"))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(drag)return;
    const from=point(e);if(!from)return;
    drag={id:e.pointerId,from,to:from,map:viewMap()};
    try{stage.setPointerCapture(e.pointerId);}catch{}
    render();
  },true);
  stage.addEventListener("pointermove",e=>{if(drag&&e.pointerId===drag.id){drag.to=point(e)||drag.to;render();}},true);
  stage.addEventListener("pointerup",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    drag.to=point(e)||drag.to;
    const rect=draft(),map=drag.map,name=nameIn.value.trim(),tag=FormRegionsUI.cleanTag(tagIn.value);
    set(false);
    if(rect&&map===viewMap()&&held.url===map&&name&&tag)store([...held.regions,{name,tag,...rect}],`Region ${name} (${tag}) added.`);
  },true);
  stage.addEventListener("pointercancel",e=>{if(drag&&e.pointerId===drag.id){drag=null;render();}},true);
  stage.addEventListener("wheel",()=>setTimeout(render,0));
  document.addEventListener("keydown",e=>{if(mode&&e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();set(false);}},true);

  // ---------- the token card: form, choice of form, automatic change, powers ----------
  const powersCache={};
  async function powersHtml(p){
    if(!p||!p.url||typeof getNote!=="function")return "";
    const text=await getNote(p.url);
    const body=p.heading?section(text,p.heading):stripFront(text);
    return body?md(body,{base:p.url}):"";
  }
  function decorate(card,t){
    if(!card||!t||!dm())return;
    const forms=(typeof catalog==="object"&&catalog&&catalog.forms)||[],who=FormRegionsUI.identify(t,forms);
    if(!who)return;
    const auto=!(t.form&&t.form.auto===false),cur=who.form;
    const el=document.createElement("div");el.className="tc-forms";
    el.innerHTML=`<label class="tc-row">Form <select data-form="pick" aria-label="Form">${cur?"":'<option value="" selected disabled>No form yet</option>'}${who.creature.forms.map(f=>`<option value="${esc(f.tag)}"${cur&&cur.tag===f.tag?" selected":""}>${esc(f.name)}</option>`).join("")}</select></label>
      <label class="tc-row"><input type="checkbox" data-form="auto"${auto?" checked":""}> Change form by region</label>
      ${FormRegionsUI.rolledText(t,cur)?`<p class="tc-row tc-form-rolled">${esc(FormRegionsUI.rolledText(t,cur))}</p>`:""}
      ${cur&&cur.powers?`<details class="tc-powers"><summary>${esc(cur.name)} powers</summary><div class="note-body">Loading...</div></details>`:""}`;
    card.appendChild(el);
    el.addEventListener("change",e=>{
      const d=e.target&&e.target.dataset&&e.target.dataset.form;
      if(d==="pick"&&e.target.value)sendTold({type:"creatureForm",id:t.id,form:e.target.value});
      if(d==="auto")sendTold({type:"creatureForm",id:t.id,auto:e.target.checked});
    });
    const fold=el.querySelector(".tc-powers");
    if(fold){
      const key=cur.powers.url+"#"+(cur.powers.heading||"");
      fold.open=!!powersCache[key+":open"];
      fold.addEventListener("toggle",()=>{powersCache[key+":open"]=fold.open;});
      powersHtml(cur.powers).then(h=>{const b=fold.querySelector(".note-body");if(b)b.innerHTML=h||"<small>The powers section was not found in the note.</small>";}).catch(()=>{});
    }
  }
  globalThis.FormRegionsPanel={render,decorate,cancel:()=>{if(mode)set(false);},regions:()=>held.regions};
  render();
})();
