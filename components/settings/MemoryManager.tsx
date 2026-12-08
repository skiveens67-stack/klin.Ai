"use client";
import {useEffect,useState} from "react";
type Memory={slot:number;question:string;answer:string;created_at:string};
export default function MemoryManager(){
 const [rows,setRows]=useState<Memory[]>([]);
 const [ready,setReady]=useState(false);
 const [limit,setLimit]=useState(100);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [editing,setEditing]=useState<number|null>(null);
 const [question,setQuestion]=useState("");
 const [answer,setAnswer]=useState("");
 const [confirmDelete,setConfirmDelete]=useState<number|null>(null);
 async function refresh(){
  const r=await fetch("/api/brain/memory",{cache:"no-store",credentials:"same-origin"});
  const data=await r.json();
  if(!r.ok)throw Error(data.error||"Memory unavailable.");
  setRows(data.memories??[]);setLimit(data.limit);setReady(true);
 }
 useEffect(()=>{void refresh().catch(()=>setError("Memory preview is not available on this deployment."));},[]);
 async function change(action:"save"|"update"|"delete",slot:number){
  if(busy||!ready)return;
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/brain/memory",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,slot,confirmed:true,...(action==="delete"?{}:{question,answer})})});
   const data=await r.json();
   if(!r.ok)throw Error(data.error||"Memory change failed.");
   setEditing(null);setQuestion("");setAnswer("");setConfirmDelete(null);
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:"Memory unavailable.");}finally{setBusy(false);}
 }
 const freeSlot=Array.from({length:3000},(_,i)=>i+1).find(i=>!rows.some(r=>r.slot===i));
 return <main className="klin-plans-page">
  <header className="klin-plans-header"><div><h1>Saved memory</h1><p>Review, save, edit or delete information you explicitly approve. Do not store passwords, payment details or confidential identity information.</p></div></header>
  {error&&<p role="alert">{error}</p>}
  {ready&&<section className="klin-plan-card"><h2>{rows.length}/{limit} saved memories</h2>
   <progress value={Math.min(rows.length,limit)} max={limit} aria-label="Saved memory usage"/>
   {rows.length>=limit&&<div role="status"><p>Memory allowance full. Delete a saved memory, or upgrade your plan. Starting a new chat with a reviewed summary preserves conversation context but does not free saved memory.</p><a href="/plans">Compare plans</a></div>}
   <form onSubmit={e=>{e.preventDefault();const slot=editing??freeSlot;if(slot!==undefined&&(editing!==null||rows.length<limit))void change(editing===null?"save":"update",slot);}} style={{display:"grid",gap:12}}>
    <label>Memory topic or question<input value={question} onChange={e=>setQuestion(e.target.value)} maxLength={300} required /></label>
    <label>Information to remember<textarea value={answer} onChange={e=>setAnswer(e.target.value)} maxLength={1000} required /></label>
    <button type="submit" disabled={busy||(editing===null&&(!freeSlot||rows.length>=limit))}>{editing===null?"Save memory":"Save changes"}</button>
    {editing!==null&&<button type="button" disabled={busy} onClick={()=>{setEditing(null);setQuestion("");setAnswer("");}}>Cancel edit</button>}
   </form>
  </section>}
  {ready&&rows.map(row=><article className="klin-plan-card" key={row.slot}><h3>{row.question}</h3><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{row.answer}</p>
   <button disabled={busy} onClick={()=>{setEditing(row.slot);setQuestion(row.question);setAnswer(row.answer);setConfirmDelete(null);}}>Edit</button>
   {confirmDelete===row.slot?<div><p>Delete this saved memory? This does not erase any original conversation or backups.</p><button disabled={busy} onClick={()=>void change("delete",row.slot)}>Confirm deletion</button><button disabled={busy} onClick={()=>setConfirmDelete(null)}>Cancel</button></div>:<button disabled={busy} onClick={()=>setConfirmDelete(row.slot)}>Delete</button>}
  </article>)}
 </main>;
}
