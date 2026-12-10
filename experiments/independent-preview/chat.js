const form=document.querySelector("#chat");
const prompt=document.querySelector("#prompt");
const messages=document.querySelector("#messages");
const status=document.querySelector("#status");
const send=document.querySelector("#send");
const stop=document.querySelector("#stop");
const clear=document.querySelector("#clear");
const timing=document.querySelector("#timing");
const model=document.querySelector("#model");
const checkpoint=document.querySelector("#checkpoint");
let history=[];
let active=null;

async function showRuntime(){
 try{
  const r=await fetch("/api/runtime",{cache:"no-store",signal:AbortSignal.timeout(10000)});
  const data=await r.json();
  if(!r.ok)throw Error();
  if(!data.model){model.textContent="Local model configured";checkpoint.textContent="Checkpoint verification unavailable";return;}
  model.textContent="Qwen3-4B Q4_K_M · "+data.model.parameters.toLocaleString()+" parameters"+(data.state==="busy"?" · Busy":" · Online");
  checkpoint.textContent="SHA-256 "+data.model.checkpoint;
  for(const id of ["training","evaluation"])document.querySelector("#"+id).hidden=false;
 }catch{model.textContent="Local model unavailable";checkpoint.textContent="Checkpoint verification unavailable";}
}
void showRuntime();

function show(role,text){
 const element=document.createElement("p");
 element.dataset.role=role;
 element.textContent=text;
 messages.append(element);
 return element;
}

form.addEventListener("submit",async event=>{
 event.preventDefault();
 const content=prompt.value.trim();
 if(!content||active)return;
 const user={role:"user",content};
 const context=[];
 let size=content.length;
 for(let i=history.length-2;i>=0;i-=2){
  size+=history[i].content.length+history[i+1].content.length;
  if(size>9000)break;
  context.unshift(history[i],history[i+1]);
 }
 show("user",content);
 const reply=show("assistant","");
 const started=performance.now();
 let first=null;
 timing.textContent="";
 const request=new AbortController();
 active=request;
 prompt.readOnly=true;
 send.disabled=true;
 stop.disabled=false;
 clear.disabled=true;
 status.textContent="Waiting for the local model…";
 try{
  const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:[...context,user]}),signal:request.signal});
  if(!response.ok)throw Error((await response.json()).error);
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending="",state;
  try{
   for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    const lines=(pending+value).split("\n");
    pending=lines.pop();
    for(const line of lines){
     if(!line)continue;
     const event=JSON.parse(line);
     if(event.token){
      first??=performance.now();
      reply.textContent+=event.token;
      status.textContent="Receiving response…";
     }
     if(event.state)state=event.state;
    }
   }
  }finally{
   await reader.cancel().catch(()=>{});
   reader.releaseLock();
  }
  if(state!=="ready"||!reply.textContent.trim())throw Error("The local model did not finish. Retry when ready.");
  history=[...history,user,{role:"assistant",content:reply.textContent.slice(0,3000)}].slice(-12);
  if(first!==null)timing.textContent="First token "+((first-started)/1000).toFixed(2)+" s · Response "+((performance.now()-started)/1000).toFixed(2)+" s";
  prompt.value="";
  status.textContent="";
 }catch(error){
  reply.remove();
  messages.lastElementChild?.remove();
  status.textContent=request.signal.aborted?"Response stopped. Your draft is ready to retry.":error.message;
 }finally{
  active=null;
  prompt.readOnly=false;
  send.disabled=false;
  stop.disabled=true;
  clear.disabled=false;
  void showRuntime();
 }
});

stop.addEventListener("click",()=>active?.abort());
clear.addEventListener("click",()=>{
 history=[];
 timing.textContent="";
 messages.replaceChildren();
 prompt.value="";
 status.textContent="";
});
