"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import type {Turn} from "@/lib/klin-lab-relay";
const path="/api/brain/lab";
async function post(body:unknown){
 const r=await fetch(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
 return await r.json();
}
export default function BrainLab({portal,checkpoint,savedMemoryAvailable}:{portal:string|null;checkpoint:string;savedMemoryAvailable:boolean}){
 const peer=useRef<Window|null>(null),portJob=useRef(""),display=useRef(""),pending=useRef<Turn[]>([]);
 const handshake=useRef<ReturnType<typeof setInterval>|null>(null),watchdog=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [linked,setLinked]=useState(false);
 function clearTimers(){
  if(handshake.current)clearInterval(handshake.current);
  if(watchdog.current)clearTimeout(watchdog.current);
 }
 async function connect(){
  if(!portal)return;
  clearTimers();
  peer.current?.close();
  peer.current=window.open(portal+"/pair","_blank");
  if(!peer.current){setState("Allow the private compute window to connect.");return;}
  setLinked(false);setState("Connecting to private compute");
  try{
   const r=await fetch(path+"/pair",{method:"POST",headers:{"content-type":"application/json"}});
   if(!r.ok)throw Error();
   const data=await r.json();if(data.portal!==portal)throw Error();
   const expires=Date.now()+85000;
   handshake.current=setInterval(()=>{
    if(Date.now()>expires||!peer.current||peer.current.closed){
     clearTimers();setState("Open the private compute portal, sign in and connect again.");return;
    }
    peer.current.postMessage({kind:"klin-pair",grant:data.grant},portal);
   },750);
  }catch{clearTimers();setState("Could not authorize the private compute connection.");}
 }
 useEffect(()=>{
  function incoming(e:MessageEvent){
   if(!portal||e.origin!==portal||!peer.current||e.source!==peer.current)return;
   const data=e.data;
   if(data?.kind==="klin-linked"){
    clearTimers();
    const verified=data.model?.checkpoint===checkpoint;
    setLinked(verified);setState(verified?"Private compute connected":"Checkpoint verification failed");return;
   }
   if(data?.kind!=="klin-event"||!portJob.current||data.id!==portJob.current)return;
   if(typeof data.token==="string"&&display.current.length+data.token.length<=16000){
    display.current+=data.token;setPartial(display.current);setState("Receiving");
   }
   if(data.state){
    clearTimers();setState(data.state);
    if(data.state==="ready"&&display.current.trim()){
     const reply=display.current,question=pending.current[pending.current.length-1];
     setTurns(t=>[...t,question,{role:"assistant",content:reply}]);
     setDraft("");setSpeed("First token "+(data.firstTokenMs/1000).toFixed(2)+" s · Response "+(data.elapsedMs/1000).toFixed(2)+" s");
    }
    portJob.current="";setPartial("");setActive(false);
   }
  }
  window.addEventListener("message",incoming);
  return ()=>{clearTimers();window.removeEventListener("message",incoming);};
 },[portal,checkpoint]);
 const [turns,setTurns]=useState<Turn[]>([]),[draft,setDraft]=useState(""),[partial,setPartial]=useState("");
 const [state,setState]=useState("Checking runtime"),[active,setActive]=useState(false);
 const [useSavedMemory,setUseSavedMemory]=useState(false),[matchedMemories,setMatchedMemories]=useState<number|null>(null);
 const [speed,setSpeed]=useState(""),job=useRef(""),generation=useRef(0);
 const invalidatePending=useCallback(()=>{generation.current++;},[]);
 useEffect(()=>{
  const abort=new AbortController();
  async function checkRuntime(){
   try{
    const response=await fetch(path,{cache:"no-store",signal:abort.signal});
    const {state}=await response.json();
    if(!abort.signal.aborted)setState(state==="unavailable"&&portal?"Relay unavailable. Select Connect private compute.":state);
   }catch{if(!abort.signal.aborted)setState("Unavailable");}
  }
  void checkRuntime();
  return ()=>{abort.abort();invalidatePending();};
 },[portal,invalidatePending]);
 async function send(){
  const prompt=draft.trim();
  if(active||!prompt)return;
  const serial=++generation.current;
  const question:Turn={role:"user",content:prompt};
  let context=turns.slice(-12).map(t=>({...t,content:t.content.slice(0,3000)}));
  while(context.reduce((n,t)=>n+t.content.length,prompt.length)>9000)context=context.slice(2);
  setActive(true);setSpeed("");setPartial("");setMatchedMemories(null);setState("Submitting");
  if(!useSavedMemory&&linked&&peer.current&&!peer.current.closed&&portal){
   const id=crypto.randomUUID();portJob.current=id;pending.current=[...context,question];display.current="";
   peer.current.postMessage({kind:"klin-chat",id,messages:pending.current},portal);
   watchdog.current=setTimeout(()=>{
    peer.current?.postMessage({kind:"klin-stop",id},portal);portJob.current="";setActive(false);setPartial("");setLinked(false);setState("Compute connection timed out. Your draft is available.");
   },170000);
   return;
  }
  try{
   const queued=await post({messages:[...context,question],useSavedMemory});
   if(!queued.id)throw Error(portal&&queued.state==="unavailable"?"Relay unavailable. Select Connect private compute.":queued.state||"Unavailable");
   if(serial!==generation.current){await post({cancel:queued.id});return;}
   job.current=queued.id;
   const started=performance.now();
   while(serial===generation.current&&performance.now()-started<180000){
    const r=await fetch(path+"?id="+encodeURIComponent(queued.id),{cache:"no-store"});
    const v=await r.json();
    if(serial!==generation.current)return;
    if(!r.ok)throw Error("Connection interrupted. Your draft is available.");
    setState(v.state==="unavailable"&&portal?"Relay unavailable. Select Connect private compute.":v.state);setPartial(v.text||"");
    if(v.state==="ready"){
     setTurns(t=>[...t,question,{role:"assistant",content:v.text}]);setDraft("");setPartial("");
     if(useSavedMemory){
      setUseSavedMemory(false);
      setMatchedMemories(typeof queued.matchedMemories==="number"?queued.matchedMemories:null);
     }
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
  if(portal&&portJob.current){peer.current?.postMessage({kind:"klin-stop",id:portJob.current},portal);portJob.current="";clearTimers();}
  const id=job.current;generation.current++;job.current="";setActive(false);setPartial("");setState("Stopped");
  if(id){try{await post({cancel:id});}catch{setState("Disconnected. The job expires automatically.");}}
 }
 return <section><p>Use fictional test data. Recent turns are kept in this tab. Connect private compute if the relay is unavailable.</p>
 {portal&&<p><button disabled={active} onClick={()=>void connect()}>{linked?"Reconnect private compute":"Connect private compute"}</button> <a href={portal} target="_blank" rel="noreferrer">Open compute portal</a></p>}
 <div aria-label="Conversation">{turns.map((t,i)=><p key={i} style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}><strong>{t.role==="user"?"You":"Klin"}</strong><br/>{t.content}</p>)}</div>
 {partial&&<p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{partial}</p>}
 <form onSubmit={e=>{e.preventDefault();void send();}}><label htmlFor="brain-question">Message Klin</label>
 <textarea id="brain-question" rows={4} maxLength={3000} value={draft} onChange={e=>setDraft(e.target.value)} readOnly={active} style={{width:"100%",font:"inherit"}}/>
 {savedMemoryAvailable&&<p><label><input type="checkbox" checked={useSavedMemory} disabled={active} onChange={e=>setUseSavedMemory(e.target.checked)}/> Use my saved memory for this message</label>{" · "}
 <a href="/settings/memory">Manage saved memory</a>{useSavedMemory&&<small style={{display:"block"}}>Uses the secure relay to send relevant records to the private model.</small>}</p>}
 <button disabled={active||!draft.trim()}>Send</button> <button type="button" disabled={!active} onClick={()=>void stop()}>Stop</button>{" "}
 <button type="button" disabled={active} onClick={()=>{setTurns([]);setDraft("");setPartial("");setSpeed("");setMatchedMemories(null);setUseSavedMemory(false);}}>Clear conversation</button></form>
 <p role="status">{state} {speed}</p>
 {matchedMemories!==null&&<p role="status">{matchedMemories?matchedMemories+" saved records matched this question.":"No saved records matched this question."}</p>}
 <button disabled={active} onClick={()=>setDraft("In this fictional test my boat is named Juniper. Reply only noted.")}>Try a memory test</button>{" "}
 <button disabled={active} onClick={()=>setDraft("Four shelves hold seven books each. Three books are removed from the whole collection and six are added. How many remain?")}>Try a reasoning test</button>
 </section>;
}
