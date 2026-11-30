"use client";
import {useEffect,useRef,useState} from "react";
import {Film} from "lucide-react";
import {creationLabel,type CreationRequest} from "@/lib/klin-creation-intent";
type Job={id:string;state:string;cost:number;url?:string|null};
type MediaStatus={jobs:Job[];shared:boolean;imageCost:number;videoCost:number;imageLimit?:number;videoLimit?:number;sharedImageLimit?:number;sharedVideoLimit?:number};

/* Klinie's paint performance is decorative until the provider returns real pixels.
   The final reveal uses the actual image, never a fabricated intermediate result. */
const sketchPath="M 78 100 C 125 57 206 73 278 100 S 233 133 168 130 S 72 139 78 160 S 213 180 278 164 S 276 201 206 198 S 81 200 78 225 S 209 259 278 236";
const revealPath="M 24 34 L 336 34 L 336 102 L 24 102 L 24 170 L 336 170 L 336 238 L 24 238 L 24 306 L 336 306";
function PaintMascot({brush=true}:{brush?:boolean}){
 return <g aria-hidden="true">
  <path d="M-59 -17 Q-78 -22 -91 -13 M-57 -7 Q-75 -6 -83 3" fill="none" stroke="#8cc6ff" strokeWidth="2.5" strokeLinecap="round" opacity=".65"/>
  <ellipse cx="-35" cy="-11" rx="30" ry="12" fill="#529dff" opacity=".11"/>
  <path d="M-54 -24 Q-70 -44 -78 -32 Q-77 -16 -56 -10 M-18 -27 Q-5 -43 4 -36 Q6 -21 -14 -13" fill="#80b8ff" fillOpacity=".42" stroke="#a4d6ff" strokeWidth="1.5"/>
  <rect x="-61" y="-45" width="43" height="39" rx="15" fill="#183e83" stroke="#a7d5ff" strokeWidth="1.6"/>
  <rect x="-56" y="-40" width="33" height="29" rx="11" fill="#0a1735"/>
  <path d="M-48 -32 L-46 -20 M-39 -35 L-37 -18 M-30 -31 L-29 -23" stroke="#e3f2ff" strokeWidth="4" strokeLinecap="round"/>
  <path d="M-42 -5 L-45 2 M-32 -5 L-27 1" stroke="#7cb9fa" strokeWidth="3" strokeLinecap="round"/>
  {brush&&<g className="klin-paint-brush"><path d="M-20 -15 Q-14 -23 -10 -17" fill="none" stroke="#b7deff" strokeWidth="5" strokeLinecap="round"/><path d="M-14 -19 L-4 -5" stroke="#eab979" strokeWidth="5" strokeLinecap="round"/><path d="M-6 -8 L-1 -3" stroke="#e8eef8" strokeWidth="5"/><path d="M-3 -5 Q5 -2 0 0 Q-6 3 -3 -5" fill="#f9bd72"/></g>}
 </g>;
}
function KliniePaintAnimation({image,alt,reveal,onLoad}:{image?:string;alt?:string;reveal?:boolean;onLoad?:()=>void}){
 const [loaded,setLoaded]=useState(false);
 const animate=Boolean(image&&reveal&&loaded);
 return <div className={"klin-paint-scene"+(image?" klin-paint-finished":"")+(animate?" klin-paint-reveal":"")} style={{position:"relative",overflow:"hidden",borderRadius:19,background:"#0b1c38",aspectRatio:image?undefined:"1",isolation:"isolate"}}>
 <style>{`
 .klin-paint-stroke{stroke-dasharray:1;stroke-dashoffset:1;animation:klinPaintSketch 5.5s linear 1.2s infinite}
 .klin-paint-brush{transform-box:fill-box;transform-origin:left center;animation:klinBrushAppear .45s ease-out .65s both}
 .klin-paint-reveal .klin-paint-real{animation:klinPaintReveal 3s steps(5,end) both}
 .klin-paint-reveal .klin-paint-overlay{animation:klinPaintDismiss 3.35s linear both}
 .klin-paint-static{display:none}
 @keyframes klinPaintSketch{0%{stroke-dashoffset:1;opacity:.95}85%{stroke-dashoffset:0;opacity:.95}100%{stroke-dashoffset:0;opacity:.12}}
 @keyframes klinBrushAppear{from{opacity:0;transform:scale(.05) rotate(-35deg)}to{opacity:1;transform:scale(1) rotate(0)}}
 @keyframes klinPaintReveal{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0)}}
 @keyframes klinPaintDismiss{0%,89%{opacity:1}100%{opacity:0;visibility:hidden}}
 @media(prefers-reduced-motion:reduce){.klin-paint-motion,.klin-paint-overlay{display:none!important}.klin-paint-static{display:grid;place-items:center;position:absolute;inset:0;color:#d9eaff}.klin-paint-real{animation:none!important;clip-path:none!important}}
 `}</style>
 {image?<><img className="klin-paint-real" src={image} alt={alt||"Generated image"} onLoad={()=>{setLoaded(true);onLoad?.()}} referrerPolicy="no-referrer" style={{display:"block",width:"100%",height:"auto",visibility:reveal&&!loaded?"hidden":"visible"}}/>{animate&&<svg className="klin-paint-overlay" viewBox="0 0 360 340" preserveAspectRatio="none" aria-hidden="true" style={{position:"absolute",inset:0,width:"100%",height:"100%",pointerEvents:"none"}}><g><animateMotion path={revealPath} dur="3s" fill="freeze" calcMode="paced"/><PaintMascot/></g></svg>}</>:<>
 <svg className="klin-paint-motion" viewBox="0 0 360 360" aria-hidden="true" style={{display:"block",width:"100%",height:"100%"}}>
 <rect x="0" y="0" width="360" height="360" fill="#0b1c38"/>
 <rect x="34" y="44" width="292" height="240" rx="19" fill="#112949" stroke="#3e679a" strokeWidth="1.2"/>
 <rect x="46" y="56" width="268" height="216" rx="13" fill="#152f53" stroke="#28517d" strokeWidth="1"/>
 <path d="M 46 110 H 314 M 46 164 H 314 M 46 218 H 314 M 113 56 V 272 M 180 56 V 272 M 247 56 V 272" stroke="#8ab8eb" strokeOpacity=".07"/>
 <path d={sketchPath} pathLength="1" className="klin-paint-stroke" stroke="#91c7ff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
 <g><animateMotion path="M -20 65 Q 14 7 78 100" dur="1.2s" fill="freeze"/><animateMotion path={sketchPath} begin="1.2s" dur="5.5s" repeatCount="indefinite" calcMode="paced"/><PaintMascot/></g>
 <circle cx="91" cy="303" r="6" fill="#8cbcff"/><circle cx="111" cy="303" r="6" fill="#f5be80"/><circle cx="131" cy="303" r="6" fill="#8ee7d4"/>
 <text x="180" y="332" fill="#dbeaff" textAnchor="middle" fontSize="13" fontWeight="600">Klinie is painting…</text>
 </svg><div className="klin-paint-static">Creating image…</div>
 </>}
 </div>;
}

export default function ChatCreation({request,id,onBalance,autoCost,onAutoStart,onGrow}:{request:CreationRequest;id:string;onBalance:()=>void;autoCost?:number;onAutoStart?:()=>void;onGrow?:()=>void}){
 const media=request.kind==="image"||request.kind==="video";
 const [data,setData]=useState<MediaStatus|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[quote,setQuote]=useState<null|{project:{id:string;title:string};quote:{estimated_active_hours:number;estimated_total_low_usd:number;estimated_total_high_usd:number}}>(null);
 const [features,setFeatures]=useState(1),[integrations,setIntegrations]=useState(0),[assets,setAssets]=useState(0);
 const lock=useRef(false),autoAttempt=useRef(false);
 const [paintReveal,setPaintReveal]=useState(false);
 async function load(){try{const r=await fetch("/api/creative/generate?id="+encodeURIComponent(id),{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);setData(d)}catch(e){setNotice("Sorry, I’m having trouble right now. Try again later.")}}
 useEffect(()=>{if(media&&request.prompt)void load()},[id,media,request.prompt]);
 const job=data?.jobs[0];const cost=request.kind==="image"?data?.imageCost:data?.videoCost;
 async function generate(){if(lock.current||!data?.shared||cost===undefined||job)return;lock.current=true;setBusy(true);if(request.kind==="image")setPaintReveal(true);setNotice("");try{const r=await fetch("/api/creative/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,kind:request.kind,prompt:request.prompt,own:false,confirmed:true,expected_cost:cost})});const d=await r.json();if(!r.ok)throw Error(d.error||"Generation failed.");setNotice("Created · "+d.cost+" Gems used.");}catch(e){setNotice(e instanceof Error?e.message:"Generation unavailable. Check the status before retrying.")}finally{await load();onBalance();lock.current=false;setBusy(false)}}
 async function buildQuote(){if(lock.current||quote)return;lock.current=true;setBusy(true);setNotice("");try{const r=await fetch("/api/builder/quotes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:request.prompt.slice(0,120),description:request.prompt,project_type:request.kind,feature_count:features,integrations_count:integrations,asset_count:assets})});const d=await r.json();if(!r.ok)throw Error(d.error||"Unable to estimate project.");setQuote(d);setNotice("Quote saved. No payment collected and no build started.");}catch(e){setNotice("Sorry, I’m having trouble right now. Try again later.")}finally{lock.current=false;setBusy(false)}}
 useEffect(()=>{if(!media||!request.prompt||autoCost===undefined||!data?.shared||cost!==autoCost||job||autoAttempt.current)return;autoAttempt.current=true;onAutoStart?.();void generate()},[media,request.prompt,autoCost,data,cost,job]);
 useEffect(()=>{if(!media||job?.state!=="reserved"||busy)return;const timer=setInterval(()=>void load(),4000);return()=>clearInterval(timer)},[media,job?.state,busy,id]);
 useEffect(()=>{if(media)onGrow?.()},[busy,job?.state,job?.url,media,onGrow]);
 if(!request.prompt)return null;
 if(media){
   const waiting=busy||job?.state==="reserved"||(!data&&!notice)||(autoCost!==undefined&&!!data?.shared&&cost===autoCost&&!job&&!autoAttempt.current);
   return <section className="klin-inline-media" aria-label={creationLabel(request.kind)+" generation"} style={{width:"min(100%,440px)",display:"grid",gap:8,marginTop:9,color:"#eaf4ff"}}>
     <style>{`@keyframes klinMediaOrbit{to{transform:rotate(360deg)}} @media(prefers-reduced-motion:reduce){.klin-media-glow{animation:none!important}}`}</style>
     {job?.state==="ready"&&job.url?<><div style={{borderRadius:19,overflow:"hidden",background:"#102542"}}>{request.kind==="image"?<KliniePaintAnimation image={job.url} alt={request.prompt} reveal={paintReveal} onLoad={()=>onGrow?.()}/>:<video src={job.url} controls playsInline onLoadedMetadata={()=>onGrow?.()} style={{display:"block",width:"100%",height:"auto"}}/>}</div><div style={{display:"flex",justifyContent:"space-between",fontSize:12,color:"#b1c7e2"}}><span>{job.cost} Gems</span><a href={job.url} target="_blank" rel="noopener noreferrer">Open or download</a></div></>:waiting?<>{request.kind==="image"?<div role="status" aria-live="polite" aria-label="Klinie is painting while your image generates"><KliniePaintAnimation/></div>:<div role="status" aria-live="polite" style={{position:"relative",overflow:"hidden",borderRadius:19,isolation:"isolate",background:"#102542",aspectRatio:"16/9",display:"grid",placeItems:"center",border:"1px solid #335779"}}><div className="klin-media-glow" style={{position:"absolute",inset:"-40%",background:"conic-gradient(from 30deg,#0b1935,#1e4981,#406eb0,#10234e,#183f76,#0b1935)",filter:"blur(28px)",animation:"klinMediaOrbit 7s linear infinite",opacity:.75}}/><div style={{position:"relative",zIndex:1,display:"grid",justifyItems:"center",gap:10,color:"#edf6ff",fontSize:14,fontWeight:600}}><Film size={26}/><span>Creating video…</span></div></div>}<small>{cost===undefined?"Checking availability":cost+" Gems"}{request.kind==="video"?" · 3-second clip":""}</small></>:job?.state==="ready"?<><p>Creation saved.</p><button type="button" onClick={()=>void load()}>Load media</button></>:job?<p role="status">Generation did not complete. Start a new request to try again.</p>:<>{data&&!data.shared?<p>Generation is unavailable right now.</p>:data&&cost!==undefined?<button type="button" onClick={()=>void generate()}>Create {request.kind} · {cost} Gems</button>:<button type="button" onClick={()=>void load()}>Check availability</button>}</>}
     {notice&&!waiting&&<p role="status">{notice}</p>}
   </section>;
 }
 return <section className="klin-message-draft" style={{maxWidth:"100%",minWidth:0}}><strong>Prepare {creationLabel(request.kind)}</strong><p>{request.prompt}</p>{<><p>Project estimate only. Automatic execution is not enabled.</p>{!quote?<><label>Features<input type="number" min={0} max={100} value={features} onChange={e=>setFeatures(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><label>Integrations<input type="number" min={0} max={100} value={integrations} onChange={e=>setIntegrations(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><label>Assets<input type="number" min={0} max={100} value={assets} onChange={e=>setAssets(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><button type="button" disabled={busy} onClick={()=>void buildQuote()}>{busy?"Estimating…":"Estimate and save project"}</button></>:<p>{quote.project.title}: {quote.quote.estimated_active_hours} active hours; estimated ${quote.quote.estimated_total_low_usd}–${quote.quote.estimated_total_high_usd}. No build started.</p>}</>}{notice&&<p role="status">{notice}</p>}</section>
}
