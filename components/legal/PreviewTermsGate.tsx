"use client";
import {useEffect,useState,type ReactNode} from "react";
import {PREVIEW_TERMS_VERSION,PREVIEW_TERMS} from "@/lib/klin-preview-terms";
export default function PreviewTermsGate({children}:{children:ReactNode}){
 const [ready,setReady]=useState(false),[accepted,setAccepted]=useState(false),[agree,setAgree]=useState(false),[privacy,setPrivacy]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function load(){setError("");try{const r=await fetch("/api/preview-terms",{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);setAccepted(d.accepted===true);setReady(true)}catch{setError("Cannot check acceptance. Please retry.")}}
 useEffect(()=>{void load()},[]);
 async function save(){if(!agree||!privacy||busy)return;setBusy(true);try{const r=await fetch("/api/preview-terms",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({version:PREVIEW_TERMS_VERSION,agree,privacy})});const d=await r.json();if(!r.ok||!d.accepted)throw Error(d.error);setAccepted(true)}catch{setError("Unable to save acceptance. Try again.")}finally{setBusy(false)}}
 if(accepted)return <>{children}</>;
 return <main style={{padding:18,maxWidth:650,margin:"auto",color:"#edf5ff",overflow:"auto"}}><h1>Welcome to Klin</h1>{!ready?<><p>Checking your account terms…</p>{error&&<button onClick={()=>void load()}>Retry</button>}</>:<><h2>Preview terms &amp; privacy notice</h2><p>Review these testing conditions before continuing.</p>{PREVIEW_TERMS.map(([title,body])=><section key={title}><h3>{title}</h3><p>{body}</p></section>)}<p><small>Version {PREVIEW_TERMS_VERSION}</small></p><label style={{display:"flex",gap:8,margin:"12px 0"}}><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/>I agree to the preview terms.</label><label style={{display:"flex",gap:8,margin:"12px 0"}}><input type="checkbox" checked={privacy} onChange={e=>setPrivacy(e.target.checked)}/>I have read the privacy notice.</label><button disabled={!agree||!privacy||busy} onClick={()=>void save()}>{busy?"Saving…":"Accept and continue"}</button><p role="status">{error}</p></>}</main>
}
