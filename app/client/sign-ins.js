"use strict";
// The DM's sign-ins, in protected mode only (AUTH_MODE=protected; docs/security-model.md): the players and their join codes
// (make one, reset it, remove the player) and who is signed in now (end a session, or every one but the DM's own).
// The DM who runs the server also makes sign-in codes for other DMs here (docs/shared-homebrew.md); another DM is not offered that.
// Self-contained: it fills <details id="signIns"> and shows it only when the server runs in protected mode and this page is
// the DM's. A join code is shown once, right after it is made or reset; the server keeps only its hash.
// controller(host) is the part without a page, for tests.
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else{
    root.SignIns=api;
    const doc=root.document;
    if(doc&&typeof doc.addEventListener==="function"){
      if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",()=>api.mount(doc));else api.mount(doc);
    }
  }
})(typeof globalThis==="object"?globalThis:this,function(){
  async function errorText(r){
    try{const j=await r.json();if(j&&j.error&&j.error.message)return j.error.message;}catch{}
    return "The server answered "+r.status+".";
  }
  // host: fetch, confirm(text), render()
  function controller(host){
    let players=[],dms=[],sessions=[],message="",code=null,busy=false;
    const c={players:()=>players,dms:()=>dms,sessions:()=>sessions,message:()=>message,code:()=>code,busy:()=>busy};
    const call=async(url,body)=>{
      const r=await host.fetch(url,body===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      if(!r.ok)throw new Error(await errorText(r));
      return r.json();
    };
    const run=async work=>{
      if(busy)return false;
      busy=true;message="";host.render();
      try{await work();return true;}
      catch(e){message=e.message||String(e);return false;}
      finally{busy=false;host.render();}
    };
    const load=async()=>{players=(await call("/api/auth/players")).players;if(host.own)dms=(await call("/api/auth/dms")).dms;sessions=(await call("/api/auth/sessions")).sessions;};
    c.refresh=()=>run(load);
    c.add=name=>run(async()=>{const out=await call("/api/auth/players",{action:"add",name});code=out;await load();});
    c.reset=name=>{
      if(!host.confirm("Make a new join code for "+name+"? Their old code stops working and their screens are signed out."))return Promise.resolve(false);
      return run(async()=>{const out=await call("/api/auth/players",{action:"reset",name});code=out;await load();});
    };
    c.remove=name=>{
      if(!host.confirm("Remove "+name+"? Their join code stops working and their screens are signed out. Their heroes stay in the game."))return Promise.resolve(false);
      return run(async()=>{await call("/api/auth/players",{action:"remove",name});code=null;await load();});
    };
    c.addDm=name=>run(async()=>{code=await call("/api/auth/dms",{action:"add",name});await load();});
    c.resetDm=name=>{
      if(!host.confirm("Make a new sign-in code for "+name+"? Their old code stops working and their screens are signed out."))return Promise.resolve(false);
      return run(async()=>{code=await call("/api/auth/dms",{action:"reset",name});await load();});
    };
    c.removeDm=name=>{
      if(!host.confirm("Remove "+name+"? Their sign-in code stops working and their screens are signed out. Their homebrew stays, and is theirs again if you add the same name later."))return Promise.resolve(false);
      return run(async()=>{await call("/api/auth/dms",{action:"remove",name});code=null;await load();});
    };
    c.end=id=>run(async()=>{await call("/api/auth/sessions",{action:"revoke",id});await load();});
    c.endOthers=()=>{
      if(!host.confirm("Sign out every screen but this one?"))return Promise.resolve(false);
      return run(async()=>{const out=await call("/api/auth/sessions",{action:"revokeOthers"});message="Signed out "+out.ended+".";await load();});
    };
    c.hideCode=()=>{code=null;host.render();};
    return c;
  }
  function mount(doc){
    const box=doc.getElementById("signIns");
    if(!box||typeof fetch!=="function")return;
    fetch("/api/auth/session").then(r=>r.ok?r.json():null).catch(()=>null).then(s=>{
      if(!s||s.mode!=="protected"||!s.signedIn||s.role!=="dm")return; // trusted mode, or a player's page: nothing to show
      if(box.dataset.mounted)return; // mounted again after the DM signs in on the join screen: once is enough
      box.dataset.mounted="1";box.hidden=false;
      const el=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
      const button=(text,fn,cls="mini")=>{const b=el("button",text,cls);b.type="button";b.onclick=fn;return b;};
      const ctl=controller({own:s.own!==false,fetch:(u,o)=>fetch(u,o),confirm:t=>confirm(t),render:()=>draw()});
      function draw(){
        box.textContent="";
        box.appendChild(el("summary","Sign-ins (players and join codes)"));
        box.appendChild(el("p","Each player signs in with their name and the join code you make here. A code is shown once: give it to them now.","hint"));
        const code=ctl.code();
        if(code){
          const p=el("p",null,"signin-code");
          p.appendChild(el("b",code.name+": "));p.appendChild(el("code",code.code));p.appendChild(doc.createTextNode(" "));p.appendChild(button("Done",()=>ctl.hideCode()));
          box.appendChild(p);
        }
        const add=el("div");const input=el("input");input.placeholder="Player's name";input.maxLength=30;
        add.appendChild(input);add.appendChild(button("Make a join code",()=>{const n=input.value.trim();if(n)ctl.add(n);}));
        box.appendChild(add);
        const list=el("ul");
        for(const p of ctl.players()){
          const li=el("li");li.appendChild(el("span",p.name+(p.sessions?" (signed in)":"")));
          li.appendChild(doc.createTextNode(" "));li.appendChild(button("New code",()=>ctl.reset(p.name)));
          li.appendChild(doc.createTextNode(" "));li.appendChild(button("Remove",()=>ctl.remove(p.name),"mini danger"));
          list.appendChild(li);
        }
        box.appendChild(list);
        if(s.own!==false){
          box.appendChild(el("h4","Other DMs"));
          box.appendChild(el("p","Another DM signs in with their name and a code from here, and is DM of every game on this server. The homebrew they keep is their own: you see it once they share it, and they see yours once you do.","hint"));
          const more=el("div"),who=el("input");who.placeholder="DM's name";who.setAttribute("aria-label","Name of the other DM");who.maxLength=30;
          more.appendChild(who);more.appendChild(button("Make a sign-in code",()=>{const n=who.value.trim();if(n)ctl.addDm(n);}));box.appendChild(more);
          const dms=el("ul");
          for(const d of ctl.dms()){
            const li=el("li");li.appendChild(el("span",d.name+(d.sessions?" (signed in)":"")));
            li.appendChild(doc.createTextNode(" "));li.appendChild(button("New code",()=>ctl.resetDm(d.name)));
            li.appendChild(doc.createTextNode(" "));li.appendChild(button("Remove",()=>ctl.removeDm(d.name),"mini danger"));dms.appendChild(li);
          }
          box.appendChild(dms);
        }
        box.appendChild(el("h4","Signed in now"));
        const open=el("ul");
        for(const x of ctl.sessions()){
          const li=el("li");li.appendChild(el("span",x.name+" ("+(x.role==="dm"?"DM":"player")+")"+(x.current?" - this screen":"")));
          if(!x.current){li.appendChild(doc.createTextNode(" "));li.appendChild(button("Sign out",()=>ctl.end(x.id)));}
          open.appendChild(li);
        }
        box.appendChild(open);
        box.appendChild(button("Sign out every other screen",()=>ctl.endOthers()));
        if(ctl.message())box.appendChild(el("p",ctl.message(),"hint"));
      }
      draw();
      box.addEventListener("toggle",()=>{if(box.open)ctl.refresh();});
    });
  }
  return {controller,mount};
});
