"use client";
import {useEffect,useRef,useState} from "react";
import {DURATION,TARGET,initial,snapshot,type Snapshot} from "@/lib/qa-owner-capacity-model";
type Phase="idle"|"running"|"complete"|"stopped"|"error";
const fmt=(n:number)=>n.toLocaleString("en-US");
const clock=(n:number)=>Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
export default function QACapacityConsole({canRun}:{canRun:boolean}){
 const [phase,setPhase]=useState<Phase>("idle"),[s,setS]=useState(initial),[notice,setNotice]=useState(""),[video,setVideo]=useState(""),[draft,setDraft]=useState(""),[messages,setMessages]=useState<{text:string;reply:string}[]>([]),[probe,setProbe]=useState(""),[report,setReport]=useState("");
 const canvas=useRef<HTMLCanvasElement>(null),rec=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timer=useRef<ReturnType<typeof setInterval>|null>(null),startAt=useRef(0),chunks=useRef<Blob[]>([]),urls=useRef<string[]>([]),latest=useRef<Snapshot>(initial()),outcome=useRef<Phase>("idle"),recordFailed=useRef(false),probeCount=useRef(0);
 useEffect(()=>()=>{if(timer.current)clearInterval(timer.current);const r=rec.current;if(r&&r.state!=="inactive"){r.onstop=null;r.stop();}stream.current?.getTracks().forEach(t=>t.stop());urls.current.forEach(u=>URL.revokeObjectURL(u));},[]);
 function paint(data:Snapshot,status:string){
  const ctx=canvas.current?.getContext("2d");if(!ctx)return;
  ctx.fillStyle="#071429";ctx.fillRect(0,0,960,540);ctx.fillStyle="#eef6ff";ctx.font="bold 30px sans-serif";ctx.fillText("KLIN / PRIVATE OFFLINE QA",28,48);ctx.font="20px sans-serif";ctx.fillText("Console recording only — not real service traffic",28,86);
  ctx.fillStyle="#79d7ee";ctx.font="bold 44px sans-serif";ctx.fillText(clock(data.second)+" / 5:00",28,150);
  ctx.font="24px sans-serif";const lines=["Virtual population: "+fmt(data.active),"Created: "+fmt(data.created)+"   Expired: "+fmt(data.expired),"Modeled served: "+fmt(data.served)+"   Rejected: "+fmt(data.rejected),"Queue: "+fmt(data.queue)+" / 2,000","Emergency stop: "+(data.stopSecond===null?"not triggered":clock(data.stopSecond)),"Manual fixture probes: "+probeCount.current,"Status: "+status];
  lines.forEach((line,i)=>ctx.fillText(line,28,200+i*43));
 }
 function finish(status:Phase){
  if(timer.current){clearInterval(timer.current);timer.current=null;}
  outcome.current=status;paint(latest.current,status);
  if(rec.current?.state==="recording")rec.current.stop();else{stream.current?.getTracks().forEach(t=>t.stop());setPhase("error");setNotice("Recording unavailable; run incomplete.");}
 }
 function start(){
  if(!canRun||phase==="running"||rec.current?.state==="recording")return;
  const el=canvas.current;
  if(!el||typeof MediaRecorder==="undefined"||typeof el.captureStream!=="function"){setNotice("This browser does not support console recording. Use a compatible desktop browser; the test has not started.");return;}
  urls.current.forEach(u=>URL.revokeObjectURL(u));urls.current=[];setVideo("");setReport("");setMessages([]);setProbe("");setDraft("");probeCount.current=0;chunks.current=[];recordFailed.current=false;latest.current=initial();setS(latest.current);
  try{
   paint(latest.current,"starting");const ms=el.captureStream(5);stream.current=ms;const r=new MediaRecorder(ms);rec.current=r;
   r.ondataavailable=e=>{if(e.data.size)chunks.current.push(e.data);};
   r.onerror=()=>{recordFailed.current=true;setNotice("Recording failed; run incomplete.");finish("error");};
   r.onstop=()=>{stream.current?.getTracks().forEach(t=>t.stop());const blob=new Blob(chunks.current,{type:r.mimeType||"video/webm"});if(recordFailed.current||!blob.size){setPhase("error");setNotice("Recording unavailable; run incomplete.");return;}const u=URL.createObjectURL(blob);urls.current.push(u);setVideo(u);const final=latest.current;const reportBlob=new Blob([JSON.stringify({scope:"browser-local arithmetic and synthetic probes only",status:outcome.current,actualElapsedMs:Math.round(performance.now()-startAt.current),target:TARGET,...final,fixtureProbes:probeCount.current,recordingBytes:blob.size,actualKlinCapacity:"unknown"},null,2)],{type:"application/json"});const ru=URL.createObjectURL(reportBlob);urls.current.push(ru);setReport(ru);setPhase(outcome.current);setNotice("Local recording saved in this tab. Play it and download before leaving; no automatic upload.");};
   r.start(1000);startAt.current=performance.now();outcome.current="running";setPhase("running");setNotice("Real-time offline model running. Keep this tab open and visible.");
   timer.current=setInterval(()=>{const elapsed=Math.floor((performance.now()-startAt.current)/1000),next=snapshot(elapsed);latest.current=next;setS(next);paint(next,next.stopSecond===null?"running":"emergency stop — recovery monitoring");if(elapsed>=DURATION)finish("complete");},250);
  }catch{stream.current?.getTracks().forEach(t=>t.stop());setPhase("error");setNotice("Unable to start recording; test not started.");}
 }
 function send(){const text=draft.trim();if(!text||phase!=="running"||messages.length>=50)return;probeCount.current++;setMessages(prev=>[...prev,{text,reply:"Synthetic acknowledgement — no Gemini or live chat request."}]);setDraft("");}
 return <section className="module-card" style={{display:"grid",gap:12}}><h2>Owner capacity test console</h2><p>Five-minute real-time offline model. This does not flood Klin, authenticate temporary accounts or send emails. A separate live Klin tab will not experience this modeled traffic.</p><p>Target: {fmt(TARGET)} · +50,000 every four seconds · automatic emergency stop.</p>{!canRun&&<p>Complete owner MFA before starting a run.</p>}<div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" onClick={start} disabled={!canRun||phase==="running"||rec.current?.state==="recording"}>Start recorded five-minute test</button><button type="button" disabled={phase!=="running"} onClick={()=>finish("stopped")}>Stop test</button><a href="/chat" target="_blank" rel="noopener noreferrer">Open real Klin separately</a></div><p role="status">{notice}</p><canvas ref={canvas} width={960} height={540} style={{width:"100%",maxWidth:960,borderRadius:10,background:"#071429"}} aria-label="Recorded offline simulation dashboard"/><p>Elapsed: {clock(s.second)} / 5:00 · Active: {fmt(s.active)} · Created: {fmt(s.created)} · Expired: {fmt(s.expired)}</p><p>Model served: {fmt(s.served)} · rejected: {fmt(s.rejected)} · queue: {fmt(s.queue)} · emergency stop: {s.stopSecond===null?"not triggered":clock(s.stopSecond)}</p><h3>Interactive synthetic probes</h3><p>Local mock acknowledgements only, not actual chat or OTP verification. Probe content is not included in the video or report.</p><label>Test message<input maxLength={240} disabled={phase!=="running"} value={draft} onChange={e=>setDraft(e.target.value)}/></label><button type="button" disabled={phase!=="running"||!draft.trim()||messages.length>=50} onClick={send}>Send mock message</button><button type="button" disabled={phase!=="running"||!!probe} onClick={()=>{probeCount.current++;setProbe("Mock verification request acknowledged; no code or external email sent.");}}>Check mock verification</button>{probe&&<p>{probe}</p>}{messages.map((m,i)=><div key={i}><p>{m.text}</p><p>{m.reply}</p></div>)}{video&&<><h3>Console evidence — not tester screen footage</h3><video controls playsInline src={video} style={{width:"100%",maxWidth:960}}/><a href={video} download="klin-owner-capacity-console">Save console recording</a><a href={report} download="klin-owner-capacity-report.json">Save sanitized report</a></>}</section>;
}
