"use client";
import {useEffect,useState} from "react";
import {Mail,MessageSquare,Plug} from "lucide-react";
import type {MessageDraft} from "@/lib/klin-message-draft";
type Connection={available:boolean;connected:boolean;sender:string|null};
export default function MessageApproval({draft}:{draft:MessageDraft}){
 const [to,setTo]=useState(draft.to),[subject,setSubject]=useState(draft.subject),[body,setBody]=useState(draft.text),[review,setReview]=useState<{to:string;subject:string;text:string;from:string|null;id:string}|null>(null),[status,setStatus]=useState(""),[busy,setBusy]=useState(false),[connection,setConnection]=useState<Connection|null>(null);
 useEffect(()=>{if(draft.channel==="email")fetch("/api/plugins/resend",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(setConnection).catch(()=>{})},[draft.channel]);
 const valid=draft.channel==="sms"?/^\+?\d{7,15}$/.test(to.replace(/[ ()-]/g,"")):/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to);
 function prepare(){if(!valid||!body.trim())return;setReview({to:to.trim(),subject:subject.trim(),text:body,from:connection?.available&&connection.connected?connection.sender:null,id:crypto.randomUUID()});setStatus("");}
 async function approve(){if(!review||busy)return;setBusy(true);try{
 if(draft.channel==="email"&&review.from){const r=await fetch("/api/plugins/resend",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"send",confirmed:true,...review})});const d=await r.json();if(!r.ok)throw Error(d.error);setStatus("Accepted by Resend. Delivery is not yet confirmed.");}
 else{const href=draft.channel==="sms"?"sms:"+review.to.replace(/[ ()-]/g,"")+"?body="+encodeURIComponent(review.text):"mailto:"+encodeURIComponent(review.to)+"?subject="+encodeURIComponent(review.subject)+"&body="+encodeURIComponent(review.text);window.location.href=href;setStatus("Opened your device's message composer. Press Send there.");}
 setReview(null);
 }catch(e){setStatus(e instanceof Error?e.message:"Unable to send.");setReview(null);}finally{setBusy(false)}}
 return <section className="klin-message-draft"><strong>{draft.channel==="sms"?<MessageSquare size={16}/>:<Mail size={16}/>} Message draft</strong><label>To<input value={to} onChange={e=>{setTo(e.target.value);setReview(null)}} disabled={busy}/></label>{draft.channel==="email"&&<label>Subject<input value={subject} onChange={e=>{setSubject(e.target.value);setReview(null)}} disabled={busy}/></label>}<label>Message<textarea rows={4} maxLength={5000} value={body} onChange={e=>{setBody(e.target.value);setReview(null)}} disabled={busy}/></label>{review?<div><p>Send to {review.to}{review.from?" from "+review.from:" using your device"}?</p>{review.from&&<p>Subject: {review.subject}</p>}<p className="klin-draft-preview">{review.text}</p><button type="button" disabled={busy} onClick={()=>void approve()}>{review.from?"Confirm & send email":"Confirm & open messages"}</button><button type="button" disabled={busy} onClick={()=>setReview(null)}>Cancel</button></div>:<button type="button" disabled={!valid||!body.trim()||busy||(!!connection?.connected&&connection.available&&draft.channel==="email"&&!subject.trim())} onClick={prepare}>Review message</button>}{status&&<p role="status">{status}</p>}{draft.channel==="email"&&!connection?.connected&&<a href="/integrations"><Plug size={14}/> Connect Resend</a>}</section>
}
