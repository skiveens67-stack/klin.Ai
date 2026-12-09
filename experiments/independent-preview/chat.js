const form=document.querySelector("#chat");
const prompt=document.querySelector("#prompt");
const messages=document.querySelector("#messages");
const status=document.querySelector("#status");
const send=document.querySelector("#send");
const stop=document.querySelector("#stop");
const clear=document.querySelector("#clear");
let history=[];
let active=null;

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
  if(size>10000)break;
  context.unshift(history[i],history[i+1]);
 }
 show("user",content);
 const reply=show("assistant","");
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
  if(reply.textContent.length<=3000)history=[...history,user,{role:"assistant",content:reply.textContent}].slice(-12);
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
 }
});

stop.addEventListener("click",()=>active?.abort());
clear.addEventListener("click",()=>{
 history=[];
 messages.replaceChildren();
 prompt.value="";
 status.textContent="";
});
