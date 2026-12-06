"use client";
import {useState} from "react";
import {createSupabaseBrowserClient} from "@/lib/supabase/browser";
const names=["page-1.webm","page-2.webm","mailbox.webm","mailbox.png","route.png","report.json","capacity-console.webm","capacity-console.mp4"];
export default function QAPrivateEvidence(){
 const [runId,setRunId]=useState(""),[workerId,setWorkerId]=useState("qa-01"),[name,setName]=useState(names[0]),[file,setFile]=useState<File|null>(null),[synthetic,setSynthetic]=useState(false),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[token,setToken]=useState("");
 async function authorize(){setBusy(true);setToken("");try{const r=await fetch("/api/admin/qa/evidence",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"transfer-token",runId,synthetic})});const d=await r.json();if(!r.ok)throw Error(d.error);setToken(d.token);setNotice("Run-scoped authorization expires in two hours. Store only in the CI secret.");}catch(e){setNotice(e instanceof Error?e.message:"Authorization failed.");}finally{setBusy(false);}}
 async function action(action:"upload"|"download"){
  setBusy(true);setNotice("");
  try{
   const r=await fetch("/api/admin/qa/evidence",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,runId,workerId,file:name,synthetic,bytes:file?.size})});
   const d=await r.json();if(!r.ok)throw Error(d.error);
   if(action==="upload"){
    if(!file)throw Error("Select a file first.");
    const mime=name.endsWith(".webm")?"video/webm":name.endsWith(".mp4")?"video/mp4":name.endsWith(".png")?"image/png":"application/json";
    const result=await createSupabaseBrowserClient().storage.from(d.bucket).uploadToSignedUrl(d.path,d.token,file,{contentType:mime,upsert:false});
    if(result.error)throw Error("Private upload failed. Existing evidence cannot be replaced.");
    setNotice("Private evidence uploaded. Verify it by downloading it.");
   }else{const a=document.createElement("a");a.href=d.url;a.rel="noopener noreferrer";a.click();setNotice("Short-lived download requested.");}
  }catch(e){setNotice(e instanceof Error?e.message:"Evidence action failed.");}finally{setBusy(false);}
 }
 return <section className="module-card"><h2>Private QA evidence</h2><p>Owner MFA only. Import synthetic files from a local runner, then retrieve them with a short-lived private download. Automatic transfer is available for authorized isolated runs; no public links.</p><label>Run ID<input value={runId} placeholder="2026-12-05T20-00-00-000Z" onChange={e=>setRunId(e.target.value)}/></label><label>Worker<select value={workerId} onChange={e=>setWorkerId(e.target.value)}>{Array.from({length:59},(_,i)=>"qa-"+String(i+1).padStart(2,"0")).map(w=><option key={w}>{w}</option>)}</select></label><label>Evidence type<select value={name} onChange={e=>setName(e.target.value)}>{names.map(n=><option key={n}>{n}</option>)}</select></label><label>Local evidence file<input type="file" accept="video/webm,video/mp4,image/png,application/json" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><label><input type="checkbox" checked={synthetic} onChange={e=>setSynthetic(e.target.checked)}/>This file contains only disposable synthetic QA evidence, no customer information, secrets or login recordings.</label><button type="button" disabled={busy||!synthetic||!file||file.size>20971520||!runId} onClick={()=>void action("upload")}>Save private evidence</button><button type="button" disabled={busy||!runId} onClick={()=>void action("download")}>Download saved evidence</button><button type="button" disabled={busy||!synthetic||!runId} onClick={()=>void authorize()}>Authorize automatic transfer for this run</button>{token&&<label>Private run token (copy into GitHub Actions secret KLIN_QA_EVIDENCE_TOKEN)<textarea readOnly value={token}/><button type="button" onClick={()=>void navigator.clipboard.writeText(token).catch(()=>{})}>Copy run token</button><button type="button" onClick={()=>setToken("")}>Hide token</button></label>}<p role="status">{notice}</p></section>;
}
