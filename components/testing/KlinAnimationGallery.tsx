"use client";

import {useState} from "react";
import {ArtistRobot,BannerPerformance,PrivateCreationTest,type KlinieMood} from "@/components/chat/ChatCreation";
import {FACE_VARIANTS,faceExpression} from "@/lib/klin-face-call";
import {MOTION_COUNT,MOTION_FAMILIES,motionIndex,robotMotionClip} from "@/lib/klin-motion-library";

function boundedId(value:string,count:number){
 const id=Number(value);
 return Number.isFinite(id)?Math.max(0,Math.min(count-1,Math.trunc(id))):0;
}

export default function KlinAnimationGallery(){
 const [view,setView]=useState<"expression"|"movement">("expression");
 const [expressionId,setExpressionId]=useState(0),[movementId,setMovementId]=useState(0);
 const [paused,setPaused]=useState(false);
 const [bannerLowered,setBannerLowered]=useState(false);
 const expression=faceExpression(expressionId),movement=robotMotionClip(movementId);
 const showingFace=view==="expression";
 const count=showingFace?FACE_VARIANTS:MOTION_COUNT;
 const selected=showingFace?expressionId:movementId;
 const setSelected=showingFace?setExpressionId:setMovementId;
 return <section aria-label="Klinie animation gallery" style={{display:"grid",gap:16}}>
  <label>Library <select value={view} onChange={event=>setView(event.target.value==="movement"?"movement":"expression")}>
   <option value="expression">Facial expressions</option><option value="movement">Movements</option>
  </select></label>
  {!showingFace&&<label>Movement family <select value={movement.family} onChange={event=>setMovementId(motionIndex(event.target.value,movementId%100))}>
   {MOTION_FAMILIES.map(family=><option key={family}>{family}</option>)}
  </select></label>}
  <div style={{display:"flex",flexWrap:"wrap",gap:8,alignItems:"center"}}>
   <button type="button" disabled={!selected} onClick={()=>setSelected(selected-1)}>Previous</button>
   <label>{showingFace?"Expression ID":"Movement ID"} <input type="number" min={0} max={count-1} value={selected} onChange={event=>setSelected(boundedId(event.target.value,count))}/></label>
   <button type="button" disabled={selected===count-1} onClick={()=>setSelected(selected+1)}>Next</button>
  </div>
  <div className="klin-call-robot" data-expression={showingFace?expressionId:0} style={{display:"grid",placeItems:"center",height:252,borderRadius:14,background:"radial-gradient(ellipse at 50% 74%, #406b8d, #142337)"}}>
   <div style={{transform:"scale(1.48)"}}>
    <ArtistRobot key={view+selected} companion paused={paused} mood={(showingFace?"idle":movement.family) as KlinieMood} variant={showingFace?0:movementId%100}/>
   </div>
  </div>
  <button type="button" aria-pressed={paused} onClick={()=>setPaused(!paused)}>{paused?"Resume animation":"Pause animation"}</button>
  <dl style={{display:"grid",gridTemplateColumns:"max-content 1fr",gap:"4px 14px",margin:0}}>
   {Object.entries(showingFace?expression:movement).map(([label,value])=><div key={label} style={{display:"contents"}}><dt>{label}</dt><dd style={{margin:0}}>{value}</dd></div>)}
  </dl>
  <p>These are procedural poses and movement settings. A gallery entry records a configuration for review.</p>
  <details><summary>Creation animations</summary>
   <BannerPerformance name="Klin" elapsed={bannerLowered?2:1} paused={paused}/>
   <button type="button" onClick={()=>setBannerLowered(!bannerLowered)}>{bannerLowered?"Raise banner":"Lower banner"}</button>
   <PrivateCreationTest/>
  </details>
 </section>;
}
