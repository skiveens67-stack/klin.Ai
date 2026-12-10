// The owner initiates the link. The compute host verifies the signed preview
// and both windows pin the peer origin and window before exchanging messages.
const status=document.querySelector("#pair-status");
let peer=null,origin=null,current=null,pairing=false;
addEventListener("message",async e=>{
 if(!window.opener||e.source!==window.opener||!/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(e.origin))return;
 const data=e.data;
 if(data?.kind==="klin-pair"&&!peer&&!pairing){
  pairing=true;
  try{
   const r=await fetch("/api/pair",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({grant:data.grant,origin:e.origin})});
   if(!r.ok)return;
   const model=await r.json();
   peer=e.source;origin=e.origin;
   status.textContent="Connected. Keep this tab open and return to your Klin testing page.";
   peer.postMessage({kind:"klin-linked",model},origin);
  }catch{status.textContent="Cannot reach the local model. Try reconnecting.";}finally{pairing=false;}
  return;
 }
 if(!peer||e.source!==peer||e.origin!==origin)return;
 if(data?.kind==="klin-stop"&&current?.id===data.id){current.abort.abort();return;}
 if(data?.kind!=="klin-chat"||typeof data.id!=="string")return;
 if(current){peer.postMessage({kind:"klin-event",id:data.id,state:"busy"},origin);return;}
 const id=data.id,abort=new AbortController();current={id,abort};
 const start=performance.now();let first=null;
 const tell=event=>peer.postMessage({kind:"klin-event",id,...event},origin);
 try{
  const r=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({messages:data.messages}),signal:abort.signal});
  if(!r.ok)throw Error();
  const reader=r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer="",finished=false;
  try{
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    const lines=(buffer+value).split("\n");buffer=lines.pop();
    for(const line of lines){
     if(!line.trim())continue;
     const v=JSON.parse(line);
     if(typeof v.token==="string"){first??=Math.round(performance.now()-start);tell({token:v.token});}
     if(v.state){finished=true;tell({state:v.state,firstTokenMs:first,elapsedMs:Math.round(performance.now()-start)});}
    }
   }
  }finally{reader.releaseLock();}
  if(!finished)throw Error();
 }catch{tell({state:abort.signal.aborted?"cancelled":"unavailable"});}
 finally{current=null;}
});
