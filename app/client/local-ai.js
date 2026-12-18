"use strict";
// Local AI (optional, DM only): a step-by-step walkthrough for connecting an Ollama service, in the DM's
// "Local AI" <details> block. Two layers, the first free of the page so it runs in tests as it does in the browser:
//   LocalAiUI.controller  asks the server (/api/local-ai/*, DM only) and keeps what each step shows, through a host object
//   the block at the end  the page itself: builds the steps inside #localAiBody the first time the block is opened
// Nothing here is sent to players or changes the game. The only text that reaches the model is what the DM types in step 5.
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.LocalAiUI=factory();
})(typeof globalThis==="object"?globalThis:this,function(){
  const COMPOSE_COMMAND="docker compose --profile local-ai up -d --build";
  const ENV_LINE="OLLAMA_URL=http://ollama:11434";
  const DEFAULT_MODEL="qwen3:8b";
  const DEFAULT_PROMPT="In one sentence, describe a creaky door in a haunted mansion.";
  const MODEL=/^[a-zA-Z0-9._:/-]{1,100}$/;
  const PROMPT_LIMIT=2000;
  const POLL_MS=1500;
  const validModel=m=>typeof m==="string"&&MODEL.test(m);
  // plain help for each kind of failure the server reports
  const HELP={
    off:"Local AI is not configured. Add the line "+ENV_LINE+" to the .env file next to docker-compose.yml, then run the step 1 command again.",
    config:"OLLAMA_URL is set but is not a valid address. It should be "+ENV_LINE.split("=")[1]+" when Ollama runs in the same compose project.",
    unreachable:"The tabletop cannot reach Ollama. Check that the ollama container is running (docker compose ps) and that both services were started from the same compose project.",
    timeout:"Ollama did not answer in time. It may still be starting or busy loading a model; wait a minute and try again. On a CPU-only computer, a first answer can take a long time.",
    "model-missing":"That model is not installed, or the name is wrong. Download it in step 3 first, and check the spelling against the Ollama model library.",
    busy:"Something is already running. Wait for it to finish.",
    "bad-model":"That model name is not valid. Use a name like "+DEFAULT_MODEL+" (letters, numbers and . : / - _ only).",
    "bad-prompt":"Type a prompt of 1 to "+PROMPT_LIMIT+" characters.",
    forbidden:"Only the connected DM can use local AI.",
    "ollama-error":"Ollama reported a problem. The message above says what; the Ollama container log (docker compose logs ollama) has more.",
    "too-large":"Ollama's answer was too large to show.",
  };
  const help=code=>HELP[code]||"Something went wrong. Check the server log and try again.";
  function size(bytes){
    const n=Number(bytes)||0;
    if(n>=1e9)return (Math.round(n/1e8)/10)+" GB";
    if(n>=1e6)return Math.round(n/1e6)+" MB";
    return n>0?Math.max(1,Math.round(n/1e3))+" KB":"";
  }
  const percent=p=>p&&p.total>0?Math.min(100,Math.floor(p.completed/p.total*100)):null;

  // host: {isDM(), headers(), fetch(url, options), render(), soon(fn, ms)}
  function controller(host){
    const c={status:null,checking:false,failure:null,pulling:false,pullFailure:null,testing:false,result:null};
    let polling=false;
    const dm=()=>{try{return host.isDM()===true;}catch{return false;}};
    const draw=()=>{try{host.render();}catch(e){if(typeof console==="object")console.error(e);}};
    async function ask(url,options={}){
      let r;
      try{r=await host.fetch(url,{...options,headers:{...host.headers(),...(options.body?{"Content-Type":"application/json"}:{})}});}
      catch{return {ok:false,code:"server",error:"The tabletop server did not answer."};}
      let v=null;
      try{v=await r.json();}catch{}
      if(!v||typeof v!=="object")return {ok:false,code:r.status===403?"forbidden":"server",error:"The tabletop server's answer could not be read."};
      if(r.status===403)return {ok:false,code:"forbidden",error:(v.error&&v.error.message)||"DM connection required"};
      // a refusal is {"error":{"code","message"}}: its code in this panel's own words ("BAD_MODEL" is "bad-model")
      if(v.error&&typeof v.error==="object")return {ok:false,code:String(v.error.code||"server").toLowerCase().replace(/_/g,"-"),error:String(v.error.message||""),...(v.pull?{pull:v.pull}:{})};
      return v;
    }
    // Step 2: one question gives the connection, the version, the installed models and any download's progress.
    c.check=async()=>{
      if(!dm()||c.checking)return;
      c.checking=true;draw();
      const v=await ask("/api/local-ai/status");
      c.checking=false;
      if(v.code==="forbidden"||v.code==="server"){c.failure={code:v.code,error:v.error||""};c.status=null;}
      else{c.status={enabled:!!v.enabled,reachable:!!v.reachable,version:String(v.version||""),models:Array.isArray(v.models)?v.models:[],error:String(v.error||""),code:String(v.code||""),pull:v.pull&&typeof v.pull==="object"?v.pull:null};c.failure=null;}
      draw();
      // keep watching a download until it ends
      if(c.status&&c.status.pull&&c.status.pull.state==="running"&&!polling){polling=true;host.soon(()=>{polling=false;c.check();},POLL_MS);}
    };
    // Step 3
    c.pull=async model=>{
      model=String(model||"").trim();
      if(!dm()||c.pulling)return;
      if(!validModel(model)){c.pullFailure={code:"bad-model",error:"That model name is not valid."};return draw();}
      c.pulling=true;c.pullFailure=null;draw();
      const v=await ask("/api/local-ai/pull",{method:"POST",body:JSON.stringify({model})});
      c.pulling=false;
      if(!v.ok)c.pullFailure={code:v.code||"server",error:v.error||""};
      return c.check();
    };
    // Step 5
    c.test=async(model,prompt)=>{
      model=String(model||"").trim();prompt=String(prompt||"");
      if(!dm()||c.testing)return;
      if(!validModel(model)){c.result={ok:false,code:"bad-model",error:"That model name is not valid."};return draw();}
      if(!prompt.trim()||prompt.length>PROMPT_LIMIT){c.result={ok:false,code:"bad-prompt",error:""};return draw();}
      c.testing=true;c.result=null;draw();
      const v=await ask("/api/local-ai/test",{method:"POST",body:JSON.stringify({model,prompt})});
      c.testing=false;
      c.result=v.ok===true?{ok:true,text:String(v.text||""),ms:Number(v.ms)||0}:{ok:false,code:v.code||"server",error:String(v.error||"")};
      draw();
    };
    const installed=name=>!!c.status&&c.status.models.some(m=>m&&m.name===name);
    c.installed=installed;
    // What each numbered step shows: done (a tick), or the failure with plain help.
    c.steps=model=>{
      const s=c.status,p=s&&s.pull;
      const connErr=c.failure?c.failure:s&&!s.reachable?{code:s.code||"unreachable",error:s.error}:null;
      const notConfigured=s&&!s.enabled;
      const pullErr=c.pullFailure||(p&&p.state==="failed"?{code:p.code||"ollama-error",error:p.error||""}:null);
      return [
        {n:1,title:"Start the Ollama service",done:!!s&&s.enabled&&s.reachable,failure:notConfigured?{code:s.code||"off",error:s.error}:null},
        {n:2,title:"Check the connection",done:!!s&&s.reachable,failure:notConfigured?null:connErr},
        {n:3,title:"Download a model",done:installed(String(model||"").trim())||(!!p&&p.state==="done"&&p.model===String(model||"").trim()),failure:pullErr},
        {n:4,title:"Installed models",done:!!s&&s.reachable&&s.models.length>0,failure:null},
        {n:5,title:"Test a prompt",done:!!c.result&&c.result.ok,failure:c.result&&!c.result.ok?{code:c.result.code,error:c.result.error}:null},
      ];
    };
    c.progress=()=>{
      const p=c.status&&c.status.pull;
      if(!p)return "";
      const pc=percent(p);
      if(p.state==="running")return "Downloading "+p.model+": "+(p.status||"starting")+(pc!==null?" ("+pc+"%)":"");
      if(p.state==="done")return p.model+" is downloaded.";
      return "";
    };
    return c;
  }
  return Object.freeze({COMPOSE_COMMAND,ENV_LINE,DEFAULT_MODEL,DEFAULT_PROMPT,PROMPT_LIMIT,POLL_MS,validModel,help,size,percent,controller});
});

// ---------- the page ----------
(function(){
  if(typeof document!=="object"||typeof LocalAiUI!=="object")return;
  const box=document.getElementById("localAi"),body=document.getElementById("localAiBody");
  if(!box||!body)return;
  const dm=()=>typeof isDM==="function"&&isDM();
  const el=(tag,props={},...kids)=>{const e=document.createElement(tag);Object.assign(e,props);for(const k of kids)e.append(k);return e;};
  let built=false,ui=null;
  const ai=LocalAiUI.controller({
    isDM:dm, headers:()=>({"X-Role":me.role,"X-Name":me.name,"X-Connection":connection}), fetch:(url,o)=>fetch(url,o), render:()=>render(), soon:(fn,ms)=>setTimeout(fn,ms)
  });
  globalThis.LocalAiPanel=ai;
  function copy(text,button){
    const done=()=>{button.textContent="Copied";setTimeout(()=>{button.textContent="Copy";},1500);};
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(done,()=>{button.textContent="Select and copy";});
    else button.textContent="Select and copy";
  }
  function commandRow(text){
    const pre=el("pre",{textContent:text}),b=el("button",{className:"mini",textContent:"Copy",type:"button"});
    pre.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0";
    b.addEventListener("click",()=>copy(text,b));
    return el("div",{},pre,b);
  }
  function build(){
    built=true;
    const mark=()=>el("span",{className:"af-mark"});
    const step=(n,title,...kids)=>{const m=mark(),fail=el("p",{className:"hint"});fail.hidden=true;const s=el("div",{className:"af-step"},el("b",{},m," "+n+". "+title),...kids,fail);return {s,m,fail};};
    const checkBtn=el("button",{className:"mini",type:"button",textContent:"Check connection"}),conn=el("p",{className:"hint"});
    const model=el("input",{type:"text",value:LocalAiUI.DEFAULT_MODEL,maxLength:100,size:18}),pullBtn=el("button",{className:"mini",type:"button",textContent:"Pull"}),progress=el("p",{className:"hint"});
    model.setAttribute("aria-label","Model to download and test");
    const list=el("ul"),prompt=el("textarea",{rows:3,maxLength:LocalAiUI.PROMPT_LIMIT,value:LocalAiUI.DEFAULT_PROMPT}),testBtn=el("button",{className:"mini",type:"button",textContent:"Run test"}),out=el("pre"),timing=el("p",{className:"hint"});
    prompt.style.width="100%";out.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere";
    prompt.setAttribute("aria-label","Test prompt");
    const s1=step(1,"Start the Ollama service",
      el("p",{className:"hint",textContent:"On the computer that runs the tabletop, add this line to the .env file next to docker-compose.yml:"}),commandRow(LocalAiUI.ENV_LINE),
      el("p",{className:"hint",textContent:"Then start the tabletop together with Ollama:"}),commandRow(LocalAiUI.COMPOSE_COMMAND));
    const s2=step(2,"Check the connection",el("div",{},checkBtn),conn);
    const s3=step(3,"Download a model",el("div",{},model," ",pullBtn),progress,
      el("p",{className:"hint",textContent:"A first download needs internet access and several GB of disk. After that, the model works offline."}));
    const s4=step(4,"Installed models",list);
    const s5=step(5,"Test a prompt",el("p",{className:"hint",textContent:"Only the text typed here is sent to the model. No game information is sent, and players never see this."}),prompt,el("div",{},testBtn),out,timing);
    body.textContent="";
    body.append(el("p",{className:"hint",textContent:"Optional. Gameplay never needs this. Ollama runs on your own network; nothing is sent to the internet except model downloads."}),s1.s,s2.s,s3.s,s4.s,s5.s);
    checkBtn.addEventListener("click",()=>ai.check());
    pullBtn.addEventListener("click",()=>ai.pull(model.value));
    testBtn.addEventListener("click",()=>ai.test(model.value,prompt.value));
    model.addEventListener("input",()=>render());
    ui={steps:[s1,s2,s3,s4,s5],checkBtn,conn,model,pullBtn,progress,list,testBtn,out,timing};
  }
  function render(){
    if(!built||!ui)return;
    const st=ai.status,steps=ai.steps(ui.model.value);
    steps.forEach((s,i)=>{
      const v=ui.steps[i];
      v.m.textContent=s.done?"✔":s.failure?"✖":"○";
      v.m.className="af-mark"+(s.done?" ok":"");
      v.fail.hidden=!s.failure;
      v.fail.textContent=s.failure?(s.failure.error?s.failure.error+" ":"")+LocalAiUI.help(s.failure.code):"";
    });
    ui.checkBtn.disabled=ai.checking;ui.checkBtn.textContent=ai.checking?"Checking...":"Check connection";
    ui.conn.textContent=st&&st.reachable?"Connected to Ollama"+(st.version?" "+st.version:"")+".":"";
    ui.pullBtn.disabled=ai.pulling||!!(st&&st.pull&&st.pull.state==="running");
    ui.progress.textContent=ai.progress();
    ui.list.textContent="";
    if(st&&st.reachable){
      if(!st.models.length)ui.list.append(el("li",{className:"hint",textContent:"No models yet. Download one in step 3."}));
      for(const m of st.models){
        const use=el("button",{className:"mini",type:"button",textContent:"Use"});
        use.addEventListener("click",()=>{ui.model.value=m.name;render();});
        ui.list.append(el("li",{},m.name+(m.size?" ("+LocalAiUI.size(m.size)+")":"")+" ",use));
      }
    }else ui.list.append(el("li",{className:"hint",textContent:"Check the connection in step 2 to see the list."}));
    ui.testBtn.disabled=ai.testing;ui.testBtn.textContent=ai.testing?"Waiting for the model...":"Run test";
    const r=ai.result;
    ui.out.textContent=r&&r.ok?r.text||"(the model answered with no text)":"";
    ui.out.hidden=!(r&&r.ok);
    ui.timing.textContent=r&&r.ok?"Answered in "+(r.ms/1000).toFixed(1)+" s.":"";
  }
  box.addEventListener("toggle",()=>{
    if(!box.open||!dm())return;
    if(!built)build();
    render();ai.check();
  });
})();
