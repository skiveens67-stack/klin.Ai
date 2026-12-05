"use client";
import {useEffect,useState} from "react";
type Message={id:string;body:string;received_at:string|null;reply:string|null;replied_at:string|null};
export default function WorkerMailbox(){
 const [messages,setMessages]=useState<Message[]>([]),[worker,setWorker]=useState(""),[notice,setNotice]=useState(""),[draft,setDraft]=useState<Record<string,string>>({});
 async function load(){try{const r=await fetch("/api/qa/mailbox",{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);setWorker(d.worker);setMessages(d.messages??[]);}catch(e){setNotice(e instanceof Error?e.message:"Mailbox unavailable.");}}
 useEffect(()=>{void load()},[]);
 async function send(action:string,id:string){try{const r=await fetch("/api/qa/mailbox",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,id,reply:draft[id]})});const d=await r.json();setNotice(d.message??d.error);if(r.ok)await load();}catch{setNotice("Message action unavailable.");}}
 return <main className="klin-guide-page"><h1>QA worker mailbox {worker}</h1><p role="status">{notice}</p><button onClick={()=>void load()}>Refresh</button>{messages.map(m=><section key={m.id} className="module-card"><p>{m.body}</p>{m.replied_at?<p>{m.reply}</p>:!m.received_at?<button onClick={()=>void send("receive",m.id)}>Acknowledge</button>:<><label>Reply<textarea maxLength={2000} value={draft[m.id]??""} onChange={e=>setDraft(v=>({...v,[m.id]:e.target.value}))}/></label><button disabled={!draft[m.id]?.trim()} onClick={()=>void send("reply",m.id)}>Send reply</button></>}</section>)}</main>;
}
