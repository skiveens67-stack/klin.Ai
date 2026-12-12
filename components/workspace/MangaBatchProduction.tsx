"use client";
import {useEffect,useRef,useState} from "react";
type Job={id:string;prompt:string;source?:string};
type Props={jobs:readonly Job[];cost:number|undefined;available:boolean;disabled:boolean;allowCanva:boolean;onBusy:(busy:boolean)=>void;onRefresh:()=>void};
export default function MangaBatchProduction({jobs,cost,available,disabled,allowCanva,onBusy,onRefresh}:Props){
 const [count,setCount]=useState(5),[running,setRunning]=useState(false),[approved,setApproved]=useState(false),[status,setStatus]=useState(""),[progress,setProgress]=useState(0);
 const lock=useRef(false),stop=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;const hide=()=>{if(document.hidden)stop.current=true;};document.addEventListener("visibilitychange",hide);return()=>{alive.current=false;stop.current=true;document.removeEventListener("visibilitychange",hide);};},[]);
 const n=Math.min(count,jobs.length),validCost=typeof cost==="number"&&Number.isSafeInteger(cost)&&cost>=0;
 async function run(){
  if(lock.current||disabled||!available||!approved||!validCost||n<1||cost===undefined)return;
  lock.current=true;stop.current=false;setRunning(true);onBusy(true);setApproved(false);setProgress(0);setStatus("Checking saved pages…");
  let generated=0,done=0;const chosen=jobs.slice(0,n),price=cost;
  try{
   for(const job of chosen){
    if(stop.current||!alive.current)break;
    const history=await fetch("/api/creative/generate?id="+encodeURIComponent(job.id),{cache:"no-store"}),existing=await history.json();
    if(!history.ok||existing.error||!Array.isArray(existing.jobs))throw Error("Could not verify saved page status.");
    const prior=existing.jobs.find((x:{id:string;state:string})=>x.id===job.id);
    if(prior?.state==="ready"){done++;if(alive.current)setProgress(done);continue;}
    if(prior)throw Error("An existing or failed request needs review before retrying.");
    if(job.source===job.id)throw Error("Reference image must differ from the new page.");
    if(job.source){const ref=await fetch("/api/creative/generate?id="+encodeURIComponent(job.source),{cache:"no-store"}),data=await ref.json();if(!ref.ok||data.error||!Array.isArray(data.jobs)||!data.jobs.some((x:{id:string;state:string;kind:string})=>x.id===job.source&&x.state==="ready"&&x.kind==="image"))throw Error("The approved character reference is not ready.");}
    if(stop.current||!alive.current)break;
    setStatus("Generating page "+(done+1)+" of "+n+"…");
    const response=await fetch("/api/creative/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:job.id,kind:"image",own:false,confirmed:true,expected_cost:price,prompt:job.prompt,...(job.source?{source_image_id:job.source,allow_canva_source:allowCanva}:{})})});
    const result=await response.json();
    if(!response.ok||result.id!==job.id||typeof result.url!=="string")throw Error("Generation paused: a limit, price change, rejection or unconfirmed result requires review. Check creation history before resuming.");
    generated++;done++;if(alive.current)setProgress(done);
   }
   if(alive.current)setStatus((done===n?"Batch finished.":"Batch paused.")+" "+generated+" new image(s) confirmed; "+done+" of "+n+" page(s) ready. All remain private drafts.");
  }catch(e){if(alive.current)setStatus(e instanceof Error?e.message:"Batch interrupted. Check history before resuming.");}
  finally{lock.current=false;if(alive.current){setRunning(false);onBusy(false);onRefresh();}}
 }
 return <div className="klin-guide-panel"><h3>Batch artwork production</h3><p>Generate the next planned pages sequentially. Ready pages are skipped. Generation stops on limits, ambiguous results or a pause. Leaving this tab stops new requests; an active request may finish.</p>
 <label>Maximum pages <select disabled={running||disabled} value={count} onChange={e=>{setCount(Number(e.target.value));setApproved(false);}}>{[1,5,10,15].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
 <p>{n} selected page(s) · Up to {validCost&&cost!==undefined?n*cost:"unknown"} Gems · {progress}/{n} checked ready</p>
 <label><input type="checkbox" checked={approved} disabled={running||disabled||!available||!validCost||n===0} onChange={e=>setApproved(e.target.checked)}/> Approve this batch and its maximum displayed Gem cost</label>
 <div className="klin-guide-actions"><button type="button" disabled={disabled||running||!available||!validCost||!approved||!n} onClick={()=>void run()} className="klin-guide-primary">Generate batch in Klin</button><button type="button" disabled={!running} className="klin-guide-secondary" onClick={()=>{stop.current=true;setStatus("Pause requested. No new page will start after the current request.");}}>Pause after current page</button></div><p role="status">{status}</p></div>;
}
