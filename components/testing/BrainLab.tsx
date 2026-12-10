"use client";
import {useEffect,useRef,useState} from "react";
import type {Turn} from "@/lib/klin-lab-relay";
const path="/api/brain/lab";
async function post(body:unknown){
 const r=await fetch(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
 return await r.json();
}
export default function BrainLab(){
 const [turns,setTurns]=useState<Turn[]>([]),[draft,setDraft]=useState(""),[partial,setPartial]=useState("");
 const [state,setState]=useState("Checking runtime"),[active,setActive]=useState(false);
 const [speed,setSpeed]=useState(""),job=useRef(""),generation=useRef(0);
 useEffect(()=>{
  let mounted=true;
  fetch(path,{cache:"no-store"}).then(r=>r.json()).then(v=>{if(mounted)setState(v.state);}).catch(()=>{if(mounted)setState("unavailable");});
  return ()=>{mounted=false;generation.current++;};
 },[]);
 async function send(){
  const prompt=draft.trim();
  if(active||!prompt)return;
  const serial=++generation.current;
  const question:Turn={role:"user",content:prompt};
  let context=turns.slice(-12).map(t=>({...t,content:t.content.slice(0,3000)}));
  while(context.reduce((n,t)=>n+t.content.length,prompt.length)>9000)context=context.slice(2);
  setActive(true);setSpeed("");setPartial("");setState("Submitting");
  try{
   const queued=await post({messages:[...context,question]});
   if(!queued.id)throw Error(queued.state||"Unavailable");
   if(serial!==generation.current){await post({cancel:queued.id});return;}
   job.current=queued.id;
   const started=performance.now();
   while(serial===generation.current&&performance.now()-started<180000){
    const r=await fetch(path+"?id="+encodeURIComponent(queued.id),{cache:"no-store"});
    const v=await r.json();
    if(serial!==generation.current)return;
    if(!r.ok)throw Error("Connection interrupted. Your draft is available.");
    setState(v.state);setPartial(v.text||"");
    if(v.state==="ready"){
     setTurns(t=>[...t,question,{role:"assistant",content:v.text}]);setDraft("");setPartial("");
     setSpeed("First model token "+(v.firstTokenMs/1000).toFixed(2)+" s · Model response "+(v.elapsedMs/1000).toFixed(2)+" s · Including queue "+((performance.now()-started)/1000).toFixed(2)+" s");return;
    }
    if(!["queued","working"].includes(v.state))throw Error(v.state);
    await new Promise(resolve=>setTimeout(resolve,1200));
   }
   if(serial===generation.current)throw Error("Timed out");
  }catch(e){if(serial===generation.current)setState(e instanceof Error?e.message:"Unavailable");}
  finally{if(serial===generation.current){setActive(false);job.current="";setPartial("");}}
 }
 async function stop(){
  const id=job.current;generation.current++;job.current="";setActive(false);setPartial("");setState("Stopped");
  if(id){try{await post({cancel:id});}catch{setState("Disconnected. The job expires automatically.");}}
 }
 return <section><p>Use fictional test data. This tab supplies recent turns. The private relay expires messages automatically.</p>
 <div aria-label="Conversation">{turns.map((t,i)=><p key={i} style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}><strong>{t.role==="user"?"You":"Klin"}</strong><br/>{t.content}</p>)}</div>
 {partial&&<p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{partial}</p>}
 <form onSubmit={e=>{e.preventDefault();void send();}}><label htmlFor="brain-question">Message Klin</label>
 <textarea id="brain-question" rows={4} maxLength={3000} value={draft} onChange={e=>setDraft(e.target.value)} readOnly={active} style={{width:"100%",font:"inherit"}}/>
 <button disabled={active||!draft.trim()}>Send</button> <button type="button" disabled={!active} onClick={()=>void stop()}>Stop</button>{" "}
 <button type="button" disabled={active} onClick={()=>{setTurns([]);setDraft("");setPartial("");setSpeed("");}}>Clear conversation</button></form>
 <p role="status">{state} {speed}</p>
 <button disabled={active} onClick={()=>setDraft("In this fictional test my boat is named Juniper. Reply only noted.")}>Try a memory test</button>{" "}
 <button disabled={active} onClick={()=>setDraft("Four shelves hold seven books each. Three books are removed from the whole collection and six are added. How many remain?")}>Try a reasoning test</button>
 </section>;
}
