"use strict";
// The DM's saved-game backups: Back up now, the list of backups, Download, Restore and Import a file
// (/api/v1/game/backups, DM connection only). Self-contained: it fills <details id="gameBackups"> and needs nothing else of
// the page but the DM's name (me). controller(host) is the part without a page, for tests.
(function(root,factory){
  const api=factory();
  if(typeof module==="object"&&module.exports)module.exports=api;
  else{
    root.GameBackups=api;
    const doc=root.document;
    if(doc&&typeof doc.addEventListener==="function"){
      if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",()=>api.mount(doc));else api.mount(doc);
    }
  }
})(typeof globalThis==="object"?globalThis:this,function(){
  const BASE="/api/v1/game/backups";
  const KIND={manual:"Backup","before-restore":"Before a restore","before-reset":"Before a campaign reset"};
  async function errorText(r){
    try{const j=await r.json();if(j&&j.error&&j.error.message)return j.error.message;}catch{}
    return "The server answered "+r.status+".";
  }
  // host: fetch, headers() (the DM screen's X-Role and X-Name), confirm(text), save(name, blob), render()
  function controller(host){
    let list=[],message="",busy=false;
    const c={list:()=>list,message:()=>message,busy:()=>busy};
    c.holdsDrawings=id=>{const b=list.find(x=>x.id===id);return !!(b&&(b.parts||[]).includes("drawings"));};
    const notes=(w,intro)=>w&&w.length?intro+w.join(" "):"";
    const run=async work=>{
      if(busy)return false;
      busy=true;message="";host.render();
      try{await work();return true;}
      catch(e){message=e.message||String(e);return false;}
      finally{busy=false;host.render();}
    };
    const call=async(url,options={})=>{
      const r=await host.fetch(url,{...options,headers:{...(options.headers||{}),...host.headers()}});
      if(!r.ok)throw new Error(await errorText(r));
      return r;
    };
    c.refresh=()=>run(async()=>{list=await (await call(BASE)).json();});
    c.backupNow=()=>run(async()=>{
      const b=await (await call(BASE,{method:"POST"})).json();
      list=await (await call(BASE)).json();
      message="Backed up as "+b.id+((b.parts||[]).includes("drawings")?", with your drawings.":".")+notes(b.warnings," ");
    });
    c.restore=(id,drawings=false)=>{
      if(!list.some(b=>b.id===id))return Promise.resolve(false);
      drawings=drawings&&c.holdsDrawings(id);
      if(!host.confirm("Restore backup "+id+"? The game now being played is backed up first, then replaced on every screen."+(drawings?" The drawings in the backup replace what you have drawn on those boards since.":"")))return Promise.resolve(false);
      return run(async()=>{
        const out=await (await call(BASE+"/"+encodeURIComponent(id)+"/restore"+(drawings?"?drawings=yes":""),{method:"POST"})).json();
        list=await (await call(BASE)).json();
        message="Restored "+out.restored+(out.drawings?", with "+out.drawings+(out.drawings===1?" drawing":" drawings"):"")+". The game before it was kept as "+out.before+"."+(out.warnings&&out.warnings.length?" Left out or repaired: "+out.warnings.join("; "):"");
      });
    };
    c.download=id=>run(async()=>{
      const r=await call(BASE+"/"+encodeURIComponent(id));
      host.save(id+".json",await r.blob());
    });
    c.importText=text=>run(async()=>{
      const b=await (await call(BASE+"/import",{method:"POST",headers:{"Content-Type":"application/json"},body:text})).json();
      list=await (await call(BASE)).json();
      message="Imported as "+b.id+". Restore it to play it.";
    });
    return c;
  }
  function mount(doc){
    const box=typeof doc.getElementById==="function"?doc.getElementById("gameBackups"):null;
    if(!box||box.dataset.ready)return null;
    box.dataset.ready="1";
    box.innerHTML='<summary><b>Saved-game backups</b></summary>'+
      '<p class="hint">Back the game up before a session, restore it after a mistake. A restore backs up the current game first.</p>'+
      '<button type="button" class="mini" data-b="now">Back up now</button> <button type="button" class="mini" data-b="refresh">Refresh</button>'+
      '<div><select data-b="list" aria-label="Backups"></select></div>'+
      '<label data-b="drawn"><input type="checkbox" data-b="drawings"> Also put the drawings back as they were then</label>'+
      '<button type="button" class="mini" data-b="restore">Restore</button> <button type="button" class="mini" data-b="download">Download</button>'+
      '<label class="upload">Import a saved game <input type="file" data-b="import" accept="application/json,.json"></label>'+
      '<p class="hint" data-b="message" role="status"></p>';
    const q=k=>box.querySelector('[data-b="'+k+'"]');
    const c=controller({
      fetch:(u,o)=>fetch(u,o),
      // me: the page's own (app.js), a global of the page's scripts
      headers:()=>{const m=typeof me==="object"&&me?me:{};return {"X-Role":m.role||"","X-Name":m.name||"","X-Connection":typeof connection==="string"?connection:""};},
      confirm:t=>window.confirm(t),
      save:(name,blob)=>{const a=doc.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;doc.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);},
      render(){
        const sel=q("list"),keep=sel.value;
        sel.textContent="";
        for(const b of c.list()){
          const o=doc.createElement("option");o.value=b.id;
          o.textContent=(KIND[b.kind]||b.kind)+" · "+new Date(b.at).toLocaleString()+" · "+Math.max(1,Math.round(b.bytes/1024))+" KB"+(c.holdsDrawings(b.id)?" · with drawings":"");
          sel.appendChild(o);
        }
        if(c.list().some(b=>b.id===keep))sel.value=keep;
        q("drawn").hidden=!c.holdsDrawings(sel.value);
        for(const k of ["now","refresh","restore","download","import"])q(k).disabled=c.busy()||((k==="restore"||k==="download")&&!c.list().length);
        q("message").textContent=c.message();
      }
    });
    box.addEventListener("toggle",()=>{if(box.open)c.refresh();});
    box.addEventListener("click",e=>{
      const k=e.target.dataset&&e.target.dataset.b;
      if(k==="now")c.backupNow();
      else if(k==="refresh")c.refresh();
      else if(k==="restore")c.restore(q("list").value,q("drawings").checked);
      else if(k==="download")c.download(q("list").value);
    });
    q("list").addEventListener("change",()=>{q("drawn").hidden=!c.holdsDrawings(q("list").value);q("drawings").checked=false;});
    q("import").addEventListener("change",async e=>{
      const f=e.target.files&&e.target.files[0];e.target.value="";
      if(f)c.importText(await f.text());
    });
    return c;
  }
  return {controller,mount};
});
