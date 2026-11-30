"use client";
import {useState} from "react";
import {Mail,MessageSquare} from "lucide-react";
import type {MessageDraft} from "@/lib/klin-message-draft";
export default function MessageApproval({draft}:{draft:MessageDraft}){
 const [to,setTo]=useState(draft.to),[subject,setSubject]=useState(draft.subject),[body,setBody]=useState(draft.text),[review,setReview]=useState(false),[notice,setNotice]=useState("");
 const valid=draft.channel==="sms"?/^\+?\d{7,15}$/.test(to.replace(/[ ()-]/g,"")):/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to);
 function open(){if(!review||!valid||!body.trim())return;const href=draft.channel==="sms"?"sms:"+to.replace(/[ ()-]/g,"")+"?body="+encodeURIComponent(body):"mailto:"+encodeURIComponent(to.trim())+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);window.location.href=href;setNotice("Opened your device composer. Send the message yourself.");setReview(false)}
 return <section className="klin-message-draft"><strong>{draft.channel==="sms"?<MessageSquare size={16}/>:<Mail size={16}/>} Message draft</strong><label>To<input value={to} onChange={e=>{setTo(e.target.value);setReview(false)}}/></label>{draft.channel==="email"&&<label>Subject<input value={subject} onChange={e=>{setSubject(e.target.value);setReview(false)}}/></label>}<label>Message<textarea rows={4} maxLength={5000} value={body} onChange={e=>{setBody(e.target.value);setReview(false)}}/></label>{review?<div><p>Open your device composer for {to}?</p><p className="klin-draft-preview">{body}</p><button type="button" onClick={open}>Confirm &amp; open</button><button type="button" onClick={()=>setReview(false)}>Cancel</button></div>:<button type="button" disabled={!valid||!body.trim()} onClick={()=>setReview(true)}>Review message</button>}{notice&&<p role="status">{notice}</p>}</section>
}
