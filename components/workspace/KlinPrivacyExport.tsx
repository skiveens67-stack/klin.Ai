"use client";
import {useState} from "react";
export default function KlinPrivacyExport(){
 const [password,setPassword]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function download(e:React.FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError("");setNotice("");try{
 const r=await fetch("/api/account/export",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});
 if(!r.ok){const d=await r.json();throw Error(d.error||"Export unavailable.");}
 const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="klin-account-text-export.json";document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),10000);setNotice("Text export downloaded.");
 }catch(e){setError(e instanceof Error?e.message:"Export unavailable.");}finally{setPassword("");setBusy(false);}}
 return <section className="klin-guide-panel"><h2>Export account text</h2><p>Download your profile, up to 500 text messages and 200 project descriptions. This is not a complete account archive. Attachments, payment details and stored credential fields are excluded. Messages may contain sensitive text you previously entered; keep the downloaded file private. Use a password account; complete MFA first if enabled.</p><form onSubmit={download}><label>Current password<input type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="klin-guide-primary" disabled={busy||!password}>{busy?"Preparing…":"Download text export"}</button></form>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}</section>
}
