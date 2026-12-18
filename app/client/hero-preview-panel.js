"use strict";
// The DM looks at the map as one hero's player has it: "See the map as" in the Map tab.
// Two layers, the first free of the page so it runs in tests as it does in the browser:
//   HeroPreviewUI.controller asks the server (GET /api/hero-preview, DM only) and keeps the newest answer, through a host object
//   the block at the end   the page itself: the list, the bar over the map, the darkness canvas and the Escape key
// The answer is drawn on this screen only. Nothing is sent to a player and nothing in the game changes: the server only reads.
// Nothing here runs for a player: every path that asks the server or draws is behind the host's isDM().
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.HeroPreviewUI=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const EVERYONE="Everyone (DM view)";
  const bannerText=name=>"Preview: what "+name+" sees. Players are not affected.";
  const choice=x=>!!x&&typeof x.id==="string"&&x.id.length>0&&typeof x.name==="string";
  // what the list shows: the DM's own view first, then the heroes with a token in the room
  const options=choices=>[{value:"",label:EVERYONE},...choices.map(x=>({value:x.id,label:x.name}))];

  // host: {isDM(), viewMap(), headers(), fetch(url, options), render(), soon(fn), listKey()}
  //   soon(fn): run fn a moment later (the page: a short timer) · listKey(): changes when the heroes in the room may have
  function controller(host){
    const c={heroId:"",name:"",choices:[],answer:null,reason:"",notice:"",shown:undefined};
    let seq=0,waiting=false,key=null,blocked=false;
    const dm=()=>{try{return host.isDM()===true;}catch{return false;}};
    const draw=()=>{try{host.render();}catch(e){if(typeof console==="object")console.error(e);}};
    function drop(){c.heroId="";c.name="";c.answer=null;c.reason="";}
    // One request: the list for the room, and with a hero chosen what that hero has. Only the newest answer is used.
    async function ask(){
      const url=host.viewMap(),hero=c.heroId,mine=++seq;
      if(!dm()||!url)return;
      let v=null,failed="";
      try{
        const r=await host.fetch("/api/hero-preview?map="+encodeURIComponent(url)+(hero?"&hero="+encodeURIComponent(hero):""),{headers:host.headers()});
        if(!r.ok)throw Error((await (typeof refusalText==="function"?refusalText:x=>x.text())(r)).trim()||"The server did not answer.");
        v=await r.json();
      }catch(e){failed="The preview could not be read. "+String(e&&e.message||e);}
      if(mine!==seq||!dm()||host.viewMap()!==url||c.heroId!==hero)return; // an older answer, or for a room or hero no longer shown
      if(failed){c.answer=null;if(hero)c.reason=failed;return draw();}
      c.choices=(Array.isArray(v.choices)?v.choices:[]).filter(choice).map(x=>({id:x.id,name:x.name}));
      if(hero){
        const still=c.choices.find(x=>x.id===hero);
        if(!still){c.notice=(c.name||"That hero")+" is no longer in this room. You are back in the DM view.";drop();}
        else{
          c.name=still.name;
          if(v.ok===true&&v.sight&&Array.isArray(v.tokenIds)){
            c.answer={map:url,heroId:hero,tokenIds:v.tokenIds.filter(id=>typeof id==="string"),sight:{map:url,...v.sight},explored:typeof v.explored==="string"?v.explored:undefined,...(v.playerDoors?{playerDoors:v.playerDoors}:{})};
            c.reason="";
          }else{c.answer=null;c.reason=typeof v.reason==="string"&&v.reason?v.reason:"This hero's view could not be previewed.";}
        }
      }
      draw();
    }
    function later(){
      if(waiting)return;
      waiting=true;
      host.soon(()=>{waiting=false;ask();});
    }
    // The list's choice. "" is the DM's own view.
    c.choose=id=>{
      if(!dm()||blocked||typeof id!=="string"||!id||!c.choices.some(x=>x.id===id))return c.leave();
      seq++;c.heroId=id;c.name=c.choices.find(x=>x.id===id).name;c.answer=null;c.reason="";c.notice="";
      draw();
      return ask();
    };
    c.leave=()=>{
      seq++;
      const was=c.heroId||c.notice;
      drop();c.notice="";
      if(was)draw();
    };
    // Called whenever the map being shown is drawn (every state update too), and with force when the room's setup changed:
    // a door, a save, the vision switch. Another room ends the preview; the same room asks again a moment later.
    c.roomShown=(url,force)=>{
      if(!dm()){ // no longer the DM: everything goes, and nothing is asked of the server
        const was=c.heroId||c.choices.length||c.notice;
        seq++;drop();c.choices=[];c.notice="";c.shown=undefined;key=null;
        if(was)draw();
        return;
      }
      if(c.shown!==url){
        seq++;c.shown=url;drop();c.choices=[];c.notice="";key=null;
        draw();
      }
      if(!url)return;
      let now=null;
      try{now=host.listKey();}catch{}
      if(c.heroId||force||now!==key||now===null){key=now;later();}
    };
    // The wall editor opened or closed: the preview ends where the editor starts, and the list waits until it is closed.
    c.editing=on=>{
      blocked=!!on;
      if(blocked&&c.heroId)c.leave();else draw();
    };
    c.blocked=()=>blocked;
    // what this screen draws now: the newest answer for the hero chosen, in the room being shown; otherwise nothing
    c.view=()=>dm()&&c.answer&&c.answer.heroId===c.heroId&&c.answer.map===host.viewMap()?c.answer:null;
    c.unseen=id=>{const v=c.view();return !!v&&!v.tokenIds.includes(id);};
    c.banner=()=>c.view()?bannerText(c.name):"";
    c.status=()=>c.heroId&&!c.view()?c.reason:c.notice;
    return c;
  }
  return Object.freeze({EVERYONE,bannerText,options,controller});
});

// ---------- the page ----------
(function(){
  if(typeof document!=="object"||typeof $!=="function"||typeof HeroPreviewUI!=="object")return;
  const pick=$("#heroPreviewPick"),status=$("#heroPreviewStatus"),banner=$("#heroPreviewBanner"),text=$("#heroPreviewText"),back=$("#heroPreviewBack");
  if(!pick||!status||!banner||!text||!back)return;
  const DELAY=150; // milliseconds between a change on the map and the question to the server
  const dm=()=>typeof isDM==="function"&&isDM();
  let listed=null,drawn="null";
  const panel=HeroPreviewUI.controller({
    isDM:dm, viewMap:()=>viewMap(), headers:()=>({"X-Role":me.role,"X-Name":me.name,"X-Connection":connection}),
    fetch:(url,options)=>fetch(url,options), render, soon:fn=>setTimeout(fn,DELAY),
    // who stands in the room: the list is asked for again only when this changes (with a hero chosen, on every update)
    listKey(){
      const url=viewMap(),sheets=state.sheets||[];
      return JSON.stringify([url,state.tokens.filter(t=>t.map===url&&t.sheetId).map(t=>[t.sheetId,!!t.hidden]),sheets.map(s=>[s.id,s.name,s.role||""])]);
    }
  });
  globalThis.HeroPreviewPanel=panel;

  function render(){
    const on=dm(),list=HeroPreviewUI.options(on?panel.choices:[]),made=JSON.stringify(list);
    if(made!==listed){ // the list is made again only when it changed, so an open list is left alone
      listed=made;pick.innerHTML="";
      for(const o of list){const el=document.createElement("option");el.value=o.value;el.textContent=o.label;pick.appendChild(el);}
    }
    pick.value=on?panel.heroId:"";
    pick.disabled=!on||panel.blocked();
    status.textContent=on?(panel.blocked()?"Close the wall editor to look at the map as a hero.":panel.status()):"";
    const words=on?panel.banner():"";
    text.textContent=words;banner.hidden=!words;
    // the map: the hero's darkness and the dimmed tokens, drawn again only when what is shown changed
    const v=on?panel.view():null,now=JSON.stringify(v);
    if(now===drawn)return;
    drawn=now;
    if(typeof DarknessOverlay==="object"&&typeof DarknessOverlay.preview==="function")DarknessOverlay.preview(v?{sight:v.sight,explored:v.explored}:null);
    if(typeof renderTokens==="function")renderTokens();
  }
  pick.onchange=()=>panel.choose(pick.value);
  back.onclick=()=>{panel.leave();if(typeof pick.focus==="function")pick.focus();};
  document.addEventListener("keydown",e=>{
    if(e.key!=="Escape"||!panel.heroId)return;
    if($("#sheet")&&!$("#sheet").hidden)return; // Escape belongs to the open character sheet
    panel.leave();
  });
  render();
})();
