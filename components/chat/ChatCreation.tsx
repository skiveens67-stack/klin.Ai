"use client";
import VideoCheckout from "@/components/billing/VideoCheckout";
import {companionSoundError,companionSoundReady,companionSoundEnabled,setCompanionSound,unlockCompanionSound,playKlinSound} from "@/lib/klin-companion-audio";
import HousePromoVideo from "@/components/ads/HousePromoVideo";
import {companionDogMotion,companionRobotMotion,hasLeash} from "@/lib/klin-companion-motion";
import CompanionMesh from "@/components/companion/CompanionMesh";
import {HumanAvatar,type Appearance} from "@/components/companion/HumanAvatar";
import KlinGem from "@/components/ui/KlinGem";

import {useEffect,useRef,useState} from "react";
import {creationLabel,type CreationRequest} from "@/lib/klin-creation-intent";
type Job={id:string;state:string;cost:number;url?:string|null};
type MediaStatus={videoPurchasedOnly?:boolean;purchasedGems?:number;jobs:Job[];shared:boolean;imageShared?:boolean;videoShared?:boolean;videoSeconds?:number;imageCost:number;videoCost:number;imageLimit?:number;videoLimit?:number;sharedImageLimit?:number;sharedVideoLimit?:number};


type PaintPoint={x:number;y:number};
type PaintStroke={points:PaintPoint[];width:number};
type PaintStep={from:PaintPoint;to:PaintPoint;width:number;length:number;paint:boolean};
/* Extract continuous, high-contrast contours from a downsample of the actual image.
   The full-resolution original is never changed. */
function imageContours(src:HTMLImageElement,w:number,h:number):PaintStroke[]{
 const sw=96,sh=Math.max(32,Math.round(96*h/w)),sample=document.createElement("canvas");
 sample.width=sw;sample.height=sh;
 const g=sample.getContext("2d",{willReadFrequently:true});if(!g)throw Error("No canvas context");
 g.drawImage(src,0,0,sw,sh);
 const rgba=g.getImageData(0,0,sw,sh).data,lum=new Float32Array(sw*sh),mag=new Float32Array(sw*sh);
 for(let i=0;i<lum.length;i++)lum[i]=.2126*rgba[i*4]+.7152*rgba[i*4+1]+.0722*rgba[i*4+2];
 let sum=0;
 for(let y=1;y<sh-1;y++)for(let x=1;x<sw-1;x++){
  const i=y*sw+x;
  const dx=lum[i-sw+1]+2*lum[i+1]+lum[i+sw+1]-lum[i-sw-1]-2*lum[i-1]-lum[i+sw-1];
  const dy=lum[i+sw-1]+2*lum[i+sw]+lum[i+sw+1]-lum[i-sw-1]-2*lum[i-sw]-lum[i-sw+1];
  mag[i]=Math.hypot(dx,dy);sum+=mag[i];
 }
 const threshold=Math.max(55,sum/(sw*sh)*1.65),used=new Uint8Array(sw*sh),paths:PaintStroke[]=[];
 const order=Array.from({length:mag.length},(_,i)=>i).filter(i=>mag[i]>=threshold).sort((a,b)=>mag[b]-mag[a]);
 for(const seed of order){
  if(used[seed])continue;
  const line=[seed];used[seed]=1;
  for(let direction=0;direction<2;direction++){
   if(direction)line.reverse();
   for(let n=0;n<100;n++){
    const i=line[line.length-1],x=i%sw,y=Math.floor(i/sw);
    let next=-1,best=threshold-1;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
     if(!dx&&!dy)continue;
     const nx=x+dx,ny=y+dy;if(nx<1||ny<1||nx>=sw-1||ny>=sh-1)continue;
     const j=ny*sw+nx;if(!used[j]&&mag[j]>best){best=mag[j];next=j}
    }
    if(next<0)break;used[next]=1;line.push(next);
   }
  }
  if(line.length>=4)paths.push({points:line.map(i=>({x:(i%sw+.5)*w/sw,y:(Math.floor(i/sw)+.5)*h/sh})),width:Math.max(3,w/sw*1.3)});
  if(paths.length>=52)break;
 }
 return paths.sort((a,b)=>b.points.length-a.points.length).slice(0,32);
}
function paintingSteps(paths:PaintStroke[],initial:PaintPoint):PaintStep[]{
 let last=initial;const out:PaintStep[]=[];
 const add=(p:PaintPoint,width:number,paint:boolean)=>{const length=Math.hypot(p.x-last.x,p.y-last.y);if(length>.01)out.push({from:last,to:p,width,length,paint});last=p};
 for(const stroke of paths){if(!stroke.points.length)continue;add(stroke.points[0],stroke.width,false);for(const p of stroke.points.slice(1))add(p,stroke.width,true)}
 return out;
}
function paintSweep(w:number,h:number,initial:PaintPoint):PaintStep[]{
 const paths:PaintStroke[]=[];const cols=5,rows=5,tw=w/cols,th=h/rows;
 for(let r=0;r<rows;r++)for(let k=0;k<cols;k++){
  const col=r%2?cols-1-k:k,left=col*tw,right=(col+1)*tw,top=r*th,passes=5,dy=th/passes;
  for(let j=0;j<passes;j++){const y=top+(j+.5)*dy;paths.push({width:dy*1.18,points:j%2?[{x:right,y},{x:left,y}]:[{x:left,y},{x:right,y}]})}
 }
 return paintingSteps(paths,initial);
}
// Pauses are part of the performance, not time spent waiting on the provider.
function artistProgress(f:number,pauses:number){
 const blocks=Math.max(1,pauses),v=Math.max(0,Math.min(1,f))*blocks,n=Math.floor(v);
 if(f>=1)return 1;
 return (n+Math.min(1,(v-n)/.8))/blocks;
}
const ROBOT_CSS=`
@keyframes klinPromoEnter{from{transform:translateY(10px);opacity:.6}to{transform:translateY(0);opacity:1}}
@keyframes klinClothRipple{0%,100%{transform:skewY(-2deg)}50%{transform:skewY(3deg)}}
.klin-mesh-robot{position:absolute;inset:-11px -6px -2px;pointer-events:none}
.klin-shared-contact{position:absolute;left:19px;bottom:0;width:70px;height:12px;border-radius:50%;background:radial-gradient(ellipse,#0008 0%,#0003 45%,transparent 75%);pointer-events:none;transform:translateZ(-8px);transition:opacity .35s,scale .35s}
.klin-robot-scene:is([data-mode="glide"],[data-boost="true"]) .klin-shared-contact{opacity:.42;scale:1.22}
.klin-call-robot .klin-shared-contact{display:none}
.klin-dog3d{position:relative}
.klin-dog3d::before{content:"";position:absolute;bottom:3px;left:19%;width:62%;height:10px;background:radial-gradient(ellipse,#0007,transparent 73%);pointer-events:none}
.klin-dog3d canvas{position:relative}
@media(prefers-reduced-motion:reduce){.klin-promo-motion,.klin-cloth-ripple{animation:none!important}.klin-shared-contact{transition:none}}
`;

export function ArtistRobot({paused=false,walking=false,companion=false,mood,variant=0,tools,heading}:{paused?:boolean;walking?:boolean;companion?:boolean;mood?:KlinieMood;variant?:number;tools?:"brush"|"banner";heading?:number}){
 const mode=mood||(walking?"walk":companion?"idle":"think");
 return <div className="klin-robot-scene" data-paused={paused} data-variant={variant} data-mode={mode} data-heading={heading} style={{position:"relative",width:108,height:146}}>
  <style>{ROBOT_CSS}</style>
  <span className="klin-shared-contact" aria-hidden="true"/>
  <div className="klin-mesh-robot"><CompanionMesh kind="robot" motion={mode} tools={tools}/></div>
 </div>;
}

// Decorative companion: no network, no Gem charges, no message or input interception.
export type KlinieMood="shrug"|"bow"|"clap"|"stretch"|"salute"|"crossarms"|"hips"|"lookaround"|"nod"|"shake"|"dogwalk"|"dogroll"|"dogstretch"|"dogfetch"|"dogpet"|"dogfeed"|"dogplay"|"run"|"sleep"|"laugh"|"cry"|"angry"|"safe"|"idle"|"walk"|"wave"|"joy"|"think"|"sad"|"surprise"|"tired"|"banner"|"bannerdown"|"point"|"proud"|"flip"|"dance"|"glide"|"walkdog"|"human"|"exit"|"sit"|"spin"|"dogsit"|"dogstand"|"dogpaw"|"dogwave"|"dogjump"|"dogspin"|"dogbow"|"dogsleep"|"dogbark"|"doglook"|"dogrun";
export function ChatCompanion({areaRef,mood="idle",reaction=0,command=false}:{areaRef:React.RefObject<HTMLDivElement|null>;mood?:KlinieMood;reaction?:number;command?:boolean}){
 const layer=useRef<HTMLDivElement>(null),robot=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=layer.current,actor=robot.current,area=areaRef.current,host=el?.parentElement;if(!el||!actor||!area||!host)return;
  const scene=actor.querySelector<HTMLElement>(".klin-robot-scene");if(!scene)return;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");let timer=0,raf=0,alive=true;
  const layout=()=>{const a=area.getBoundingClientRect(),h=host.getBoundingClientRect();el.style.left=(a.left-h.left)+"px";el.style.top=(a.top-h.top)+"px";el.style.width=a.width+"px";el.style.height=a.height+"px"};
  layout();const observer=new ResizeObserver(layout);observer.observe(area);observer.observe(host);
  const stop=()=>{cancelAnimationFrame(raf);window.clearTimeout(timer);el.style.visibility="hidden"};
  const schedule=(delay:number)=>{timer=window.setTimeout(play,delay)};
  const play=()=>{
   if(!alive||reduced.matches||document.hidden)return;
   if(!command&&document.activeElement?.tagName==="TEXTAREA"){schedule(30000);return}
   layout();const width=el.clientWidth,height=el.clientHeight;if(width<160||height<105){schedule(10000);return}
   const mode=command?mood:Math.random()<.6?"glide":"walkdog",side=1,from=-100,to=width+100;
   const travel=["glide","walk","walkdog","run","dogwalk","dogrun","dogfetch"].includes(mode),length=mode==="exit"?2600:travel?Math.max(4500,Math.min(8500,width*12+1800)):5300;
   const y=Math.max(100,height*.55),scale=width<480?.72:.82;const started=performance.now();let lastAudio=0;
   scene.dataset.mode=travel?(mode==="glide"?"glide":"walk"):companionRobotMotion(mode);el.style.visibility="visible";
   actor.dataset.action=mode;actor.dataset.dogMotion=companionDogMotion(mode);
   const tick=(now:number)=>{if(!alive)return;if(document.hidden||reduced.matches){stop();return}const f=Math.min(1,(now-started)/length);
    const exitStart=.76,exit=f>exitStart?(f-exitStart)/(1-exitStart):0;const eased=exit*exit*(3-2*exit);
    const entry=travel?Math.min(1,f/exitStart):Math.min(1,f/.12);
    const endX=travel?width*.79:width*.56;
    const baseX=mode==="exit"?width*.5:from+(endX-from)*entry;
    const x=baseX+(width+120-baseX)*eased;
    const baseY=y-(mode==="glide"?Math.sin(f*Math.PI)*22:0);
    const top=baseY+(-145-baseY)*eased;
    const performing=f>=.12&&f<=exitStart;
    scene.dataset.mode=exit>0?"glide":travel?(mode==="glide"?"glide":"walk"):performing?companionRobotMotion(mode):"walk";
    actor.dataset.action=performing?mode:"walk";actor.dataset.dogMotion=performing?companionDogMotion(mode):"dogwalk";
    if(companionSoundEnabled()&&now-lastAudio>500){lastAudio=now;if(exit>0||mode==="glide")playKlinSound("rocket");else if(travel||!performing)playKlinSound("step");else if(mode==="dogbark")playKlinSound("bark");else if(mode==="flip")playKlinSound("flip");else if(mode!=="dogsleep"&&mode!=="sit")playKlinSound("beep");}
    actor.style.left=x+"px";actor.style.top=top+"px";actor.style.transform="translate(-50%,-82%) scale("+(scale*(1-eased*.22))+") rotateY("+((travel||!performing)?35:0)+"deg)";actor.style.opacity="1";
    if(f<1)raf=requestAnimationFrame(tick);else{el.style.visibility="hidden";scene.dataset.mode="idle";schedule(110000+Math.random()*100000)}
   };raf=requestAnimationFrame(tick)
  };
  if(!reduced.matches)schedule(command?20:120000+Math.random()*120000);
  return()=>{alive=false;stop();observer.disconnect()};
 },[areaRef,command,reaction,mood]);
 return <div ref={layer} aria-hidden="true" style={{position:"absolute",left:0,top:0,width:0,height:0,pointerEvents:"none",overflow:"hidden",visibility:"hidden",zIndex:9}}><div ref={robot} className="klin-roaming-actor" style={{position:"absolute",width:108,height:146,opacity:0,transformStyle:"preserve-3d",pointerEvents:"none"}}><ArtistRobot companion/><div className="klin-roaming-dog" style={{position:"absolute",top:65,left:-86}}><FlyingRobotDog motion={companionDogMotion(mood)}/></div>{hasLeash(mood)&&<svg aria-hidden="true" className="klin-roaming-leash" viewBox="0 0 180 135" style={{position:"absolute",left:-86,top:20,width:180,height:135,pointerEvents:"none",overflow:"visible"}}><path d="M111 64 Q83 102 48 90" fill="none" stroke="#ffd386" strokeWidth="3.5" strokeLinecap="round"/></svg>}{["dogfetch","dogplay","dogfeed"].includes(mood)&&<div className={"klin-dog-prop "+(mood==="dogfeed"?"bowl":"ball")} aria-hidden="true"/>}</div></div>
}
export function FlyingRobotDog({motion="idle"}:{motion?:string}={}){return <div className="klin-dog3d" style={{width:96,height:80}}><CompanionMesh kind="dog" motion={motion}/></div>}
export function CompanionDock({mood="idle",reaction=0,guide}:{mood?:KlinieMood;reaction?:number;guide?:{label:string;phase:number}|null}){
 const [pose,setPose]=useState<KlinieMood>("idle");
 useEffect(()=>{if(guide){setPose(guide.phase===1?"walk":guide.phase===2?"point":"proud");return}if(mood!=="idle"){setPose(mood);return}setPose("idle");const timer=window.setInterval(()=>{setPose((["wave","joy","think","proud","surprise","idle"] as KlinieMood[])[Math.floor(Math.random()*6)])},6500);return()=>window.clearInterval(timer)},[mood,reaction,guide]);
 return <div className="klin-companion-dock" data-pose={pose} aria-hidden="true" style={{position:"relative",height:120,minWidth:184,flexShrink:0,pointerEvents:"none"}}><div className="klin-dock-robot" style={{position:"absolute",width:108,height:146,top:4,left:-8,transform:"scale(.77) rotateY("+(pose==="walk"||pose==="walkdog"?-30:0)+"deg)",transformOrigin:"50% 0"}}><ArtistRobot companion mood={companionRobotMotion(pose) as KlinieMood}/></div><div className="klin-dock-dog" style={{position:"absolute",left:99,top:47,transform:"scale(.75)",transformOrigin:"0 0"}}><FlyingRobotDog motion={companionDogMotion(pose)}/></div>{hasLeash(pose)&&<svg className="klin-dock-leash" viewBox="0 0 184 104" style={{position:"absolute",inset:0,width:184,height:104,pointerEvents:"none"}}><path d="M76 64 Q105 92 140 69" fill="none" stroke="#ffd386" strokeWidth="2.5" strokeLinecap="round"/></svg>}{["dogfetch","dogplay","dogfeed"].includes(pose)&&<span className={"klin-dock-prop "+(pose==="dogfeed"?"bowl":"ball")}/>}</div>
}

export function CompanionFormViewer(){
 const [form,setForm]=useState<"robot"|"human"|"dog">("robot");const [pose,setPose]=useState("idle"),[poseRun,setPoseRun]=useState(0);
 return <section style={{padding:12,border:"1px solid #456a8e",borderRadius:12,background:"#102741"}}>
 <strong>Companion forms</strong><div style={{display:"flex",flexWrap:"wrap",gap:5,margin:"8px 0"}}>{([["robot","Klinie robot"],["human","Human avatar example"],["dog","Robot dog"]] as const).map(([id,label])=><button key={id} type="button" aria-pressed={form===id} onClick={()=>{setForm(id);setPose("idle");setPoseRun(n=>n+1)}} style={{padding:"6px 8px",borderRadius:8,background:form===id?"#326790":"#173550",color:"#eefaff"}}>{label}</button>)}</div>
 <div style={{height:168,display:"grid",placeItems:"center",position:"relative",overflow:"hidden",background:"radial-gradient(ellipse at 50% 90%,#36678f55,transparent 70%)"}}>
 {form==="robot"?<div style={{width:108,height:146,transform:"scale(.86)"}}><ArtistRobot key={poseRun} companion mood={pose as KlinieMood}/></div>:form==="dog"?<div style={{transform:"scale(2)"}}><FlyingRobotDog key={poseRun} motion={pose}/></div>:<div key={form} style={{transform:"scale(1.25)"}}><HumanAvatar appearance={{skin:"#d9a078",hair:"#6aa9e8",outfit:"#397cc6",style:"short"}} motion="wave"/></div>}
 </div>{(form==="dog"||form==="robot")&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:8}}>{(form==="dog"?[["idle","Idle"],["dogsit","Sit"],["dogstand","Stand up"],["dogpaw","Give paw"],["dogwave","Wave paw"],["dogjump","Jump"],["dogbow","Bow"],["dogsleep","Rest"],["dogspin","Spin"],["dogbark","Bark motion"],["doglook","Look at me"],["dogrun","Run"],["walk","Walk"]]:[["idle","Idle"],["wave","Wave"],["joy","Jump"],["flip","Backflip"],["dance","Dance"],["spin","Spin"],["sit","Sit"],["point","Point"],["walk","Walk"],["think","Think"],["sad","Sad"],["surprise","Surprised"]]).map(([id,label])=><button type="button" key={id} aria-pressed={pose===id} onClick={()=>{setPose(id);setPoseRun(n=>n+1)}}>{label}</button>)}</div>}</section>
}
export function OilStatus({state,onRefresh,refreshing=false,source="creation",onDismiss}:{appearance?:Appearance;state:"gems"|"capacity"|"refilled";onRefresh?:()=>void;refreshing?:boolean;showRobot?:boolean;source?:"chat"|"creation";onDismiss?:()=>void}){
 if(state==="refilled")return null;
 const capacity=state==="capacity";
 return <section className="klin-service-notice" role="status" style={{display:"grid",gap:6,padding:"9px 11px",marginBottom:6,border:"1px solid #406183",borderRadius:12,background:"#112741",color:"#e5f0ff",fontSize:12}}>
 <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}><strong>{capacity?source==="creation"?"Creation temporarily unavailable":"Chat temporarily unavailable":"Not enough Gems"}</strong>{onDismiss&&capacity&&<button type="button" onClick={onDismiss} aria-label="Dismiss notification" style={{minWidth:28,minHeight:28}}>×</button>}</div>
 <p style={{margin:0,color:"#b8cce2"}}>{capacity?source==="creation"?"Try again later or choose a saved drawing. Chat remains available.":"Try sending your message again later.":"Add Gems to continue chatting."}</p>
 <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>{capacity&&source==="creation"&&<a href="/art-library" style={{color:"#bdeaff"}}>Use saved image</a>}{!capacity&&<a href="/rewards" style={{color:"#bdeaff"}}>Earn Gems</a>}{onRefresh&&<button type="button" disabled={refreshing} onClick={onRefresh} style={{padding:"5px 9px",fontSize:12}}>{refreshing?"Checking…":capacity?"Check availability":"Check Gems"}</button>}</div>
 </section>
}
function WalkingRobot({paused}:{paused:boolean}){
 const ref=useRef<HTMLDivElement>(null),pause=useRef(paused);
 useEffect(()=>{pause.current=paused},[paused]);
 useEffect(()=>{
  const el=ref.current,scene=el?.querySelector<HTMLElement>(".klin-robot-scene");if(!el||!scene)return;
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){el.style.left="50%";scene.dataset.mode="think";return}
  let frame=0,last=0,time=0,alive=true;
  // An oval route: heading is the tangent, not a spin in place.
  const tick=(now:number)=>{
   if(!alive)return;
   if(last&&!pause.current)time+=Math.min(100,now-last);last=now;
   const a=time/13000*2*Math.PI;
   const x=50+29*Math.sin(a),depth=14*Math.cos(a);
   const yaw=Math.atan2(29*Math.cos(a),-14*Math.sin(a));
   el.style.left=x+"%";el.style.bottom=(12+depth*.32)+"%";el.style.transform="translateX(-50%) scale("+(1+depth*.004)+")";
   scene.dataset.mode="walk";scene.dataset.heading=String(yaw);
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);return()=>{alive=false;cancelAnimationFrame(frame)};
 },[]);
 return <div ref={ref} style={{position:"absolute",left:"50%",bottom:"12%",width:108,transformStyle:"preserve-3d",transform:"translateX(-50%)"}}><ArtistRobot paused={paused} walking/></div>
}
function KliniePaintAnimation({image,alt,reveal,onLoad,onComplete,paused=false}:{image?:string;alt?:string;reveal?:boolean;onLoad?:()=>void;onComplete?:()=>void;paused?:boolean}){
 const robotRef=useRef<HTMLDivElement>(null);const [soundEnabled,setSoundEnabled]=useState(false),[soundError,setSoundError]=useState("");
 async function toggleSound(){setSoundError("");if(companionSoundReady()){setCompanionSound(false);return}setCompanionSound(true);try{await unlockCompanionSound();setSoundEnabled(true);playKlinSound("rocket")}catch(e){setCompanionSound(false);setSoundError(e instanceof Error?e.message:"Sound unavailable.")}}
 useEffect(()=>{const sync=()=>{setSoundEnabled(companionSoundReady());setSoundError(companionSoundError())};sync();window.addEventListener("klin:sound-change",sync);return()=>window.removeEventListener("klin:sound-change",sync)},[]);
 const canvasRef=useRef<HTMLCanvasElement>(null),imgRef=useRef<HTMLImageElement>(null),notify=useRef(onLoad);
 const [done,setDone]=useState(false),[failed,setFailed]=useState(false),[phase,setPhase]=useState("Preparing canvas…");const skipped=useRef(false);const pauseRef=useRef(paused),completeRef=useRef(onComplete);
 useEffect(()=>{pauseRef.current=paused;completeRef.current=onComplete},[paused,onComplete]);
 useEffect(()=>{if(done){completeRef.current?.()}},[done]);
 useEffect(()=>{notify.current=onLoad},[onLoad]);
 useEffect(()=>{
  skipped.current=false;setDone(false);setFailed(false);
  if(image&&(!reveal||window.matchMedia("(prefers-reduced-motion: reduce)").matches)){setDone(true);return}
  if(!image&&window.matchMedia("(prefers-reduced-motion: reduce)").matches){const cg=canvasRef.current?.getContext("2d");if(cg){cg.fillStyle="#10243e";cg.fillRect(0,0,300,150);cg.fillStyle="#eaf4ff";cg.font="12px system-ui";cg.textAlign="center";cg.fillText("Generating animation…",150,75)}return}
  const canvas=canvasRef.current,g=canvas?.getContext("2d");if(!canvas||!g){if(image)setDone(true);return}
  let alive=true,raf=0,timeout=0,watchdog=0,source:HTMLImageElement|null=null;
  const finish=()=>{if(!alive)return;skipped.current=true;cancelAnimationFrame(raf);window.clearTimeout(timeout);window.clearTimeout(watchdog);setDone(true)};
  const lightMode=window.matchMedia("(pointer: coarse)").matches||navigator.hardwareConcurrency<=4;
  const frameInterval=lightMode?48:32;
  let canvasWidth=canvas.clientWidth||320;
  const resize=new ResizeObserver(entries=>{canvasWidth=entries[0]?.contentRect.width||canvasWidth});resize.observe(canvas);
  const w=480,h=480,pad=18,aw=w-pad*2,ah=h-pad*2;
  canvas.width=w;canvas.height=h;
  const mask=document.createElement("canvas"),rendered=document.createElement("canvas"),sketch=document.createElement("canvas");mask.width=rendered.width=sketch.width=aw;mask.height=rendered.height=sketch.height=ah;
  const mg=mask.getContext("2d"),rg=rendered.getContext("2d"),sg=sketch.getContext("2d");
  if(!mg||!rg||!sg){finish();return}
  const begin=performance.now();let lastFrame=0,elapsedActive=0,duration=45,lastPhase="",steps:PaintStep[]=[],sweep:PaintStep[]=[],lastEdge=0,lastSweep=0,edgeIndex=0,sweepIndex=0,edgeUsed=0,sweepUsed=0;
  let point:PaintPoint={x:aw*.65,y:ah*.35},previousPoint={...point},contact=false;let anchorX=0,anchorY=0;
  let airborne=false,lastSound=0;let smoothX=-60,smoothY=h*.5,smoothYaw=0;let edgeTotal=0,sweepTotal=0;const wantsTrip=!lightMode&&Math.random()<.16,wantsMistake=!lightMode&&Math.random()<.36,wantsTear=wantsMistake&&Math.random()<.28;let tripped=false,mistaken=false,artEvent:{kind:"trip"|"mistake"|"tear";time:number}|null=null;
  const total=(arr:PaintStep[])=>arr.reduce((n,p)=>n+p.length,0);
  const advance=(arr:PaintStep[],target:number,phase:"edge"|"fill")=>{
   let index=phase==="edge"?edgeIndex:sweepIndex,used=phase==="edge"?edgeUsed:sweepUsed;
   if(!mg)return;
   while(index<arr.length&&used<target){
    const q=arr[index],end=phase==="edge"?lastEdge:lastSweep;
    const a=Math.max(0,(used-end)/q.length),b=Math.min(1,(target-end)/q.length);
    const at=(f:number)=>({x:q.from.x+(q.to.x-q.from.x)*f,y:q.from.y+(q.to.y-q.from.y)*f});
    const p0=at(a),p1=at(b);point=p1;
    contact=q.paint;
    if(q.paint){const pen=phase==="edge"?sg:mg;if(pen){pen.strokeStyle=phase==="edge"?"#394b61":"#fff";pen.lineCap="round";pen.lineJoin="round";pen.lineWidth=phase==="edge"?Math.max(1,q.width*.28):q.width;pen.beginPath();pen.moveTo(p0.x,p0.y);pen.lineTo(p1.x,p1.y);pen.stroke()}}
    used=end+b*q.length;
    if(b>=.999999){index++;if(phase==="edge")lastEdge=end+q.length;else lastSweep=end+q.length;used=end+q.length}else break;
   }
   if(phase==="edge"){edgeIndex=index;edgeUsed=used}else{sweepIndex=index;sweepUsed=used}
  };
  if(image){
   const img=new Image();img.crossOrigin="anonymous";img.referrerPolicy="no-referrer";
   timeout=window.setTimeout(()=>{if(alive&&!source)finish()},12000);
   img.onload=()=>{if(!alive)return;try{
    // The supplied image output is square; keep original proportions in the preview.
    if(!mg||!rg)throw Error("Canvas unavailable");
    const ratio=Math.min(aw/img.naturalWidth,ah/img.naturalHeight),iw=img.naturalWidth*ratio,ih=img.naturalHeight*ratio;
    // Analyze a fitted copy so stroke coordinates and displayed pixels align.
    const fit=document.createElement("canvas");fit.width=aw;fit.height=ah;const fg=fit.getContext("2d");if(!fg)throw Error("Canvas unavailable");fg.fillStyle="#0b1c38";fg.fillRect(0,0,aw,ah);fg.drawImage(img,(aw-iw)/2,(ah-ih)/2,iw,ih);
    const fitted=new Image();fitted.onload=()=>{if(!alive)return;try{const contours=imageContours(fitted,aw,ah);steps=paintingSteps(contours,point);sweep=paintSweep(aw,ah,steps.length?steps[steps.length-1].to:point);duration=Math.round(Math.min(85,Math.max(32,28+contours.reduce((n,s)=>n+s.points.length,0)*.05)));edgeTotal=total(steps);sweepTotal=total(sweep);source=fitted;window.clearTimeout(timeout);lastFrame=0}catch{finish()}};fitted.onerror=()=>finish();fit.toBlob(blob=>{if(!alive)return;if(!blob){finish();return}const url=URL.createObjectURL(blob);const loaded=fitted.onload;fitted.onload=e=>{URL.revokeObjectURL(url);loaded?.call(fitted,e)};fitted.onerror=()=>{URL.revokeObjectURL(url);if(alive)finish()};fitted.src=url},"image/png");
   }catch{finish()}};
   img.onerror=()=>{if(alive)finish()};img.src=image;
  }
  const tick=(now:number)=>{
   if(!alive||skipped.current)return;
   try{
   // Painting is a decorative reveal: cap expensive layout and compositing work at ~30 FPS.
   if(lastFrame&&now-lastFrame<frameInterval){raf=requestAnimationFrame(tick);return;}
   const frameDelta=lastFrame?Math.min(250,Math.max(0,now-lastFrame)):0;lastFrame=now;
   if(pauseRef.current||document.hidden){raf=requestAnimationFrame(tick);return;}
   if(source){if(artEvent){artEvent.time+=frameDelta/1000;const length=artEvent.kind==="tear"?4.2:artEvent.kind==="mistake"?2.3:1.25;if(artEvent.time>=length){if(artEvent.kind==="tear"){sg.clearRect(0,0,aw,ah);mg.clearRect(0,0,aw,ah);edgeIndex=sweepIndex=edgeUsed=sweepUsed=lastEdge=lastSweep=0;elapsedActive=duration*.075;}artEvent=null;}}else elapsedActive+=frameDelta/1000;}
   const t=(now-begin)/1000;g.clearRect(0,0,w,h);
   const bg=g.createRadialGradient(w*.5,h*.35,20,w*.5,h*.5,w*.8);bg.addColorStop(0,"#1b3a60");bg.addColorStop(1,"#07152c");g.fillStyle=bg;g.fillRect(0,0,w,h);
   g.strokeStyle="#5b83b655";g.lineWidth=1;g.strokeRect(pad,pad,aw,ah);
   let yaw=Math.PI,brush=false,walking=false,rx=point.x+pad,ry=point.y+pad;contact=false;
   if(source&&mg&&rg){
    const elapsed=elapsedActive,progress=Math.min(1,elapsed/duration);
    if(progress>=1){playKlinSound("done");finish();return;}
    let label="Thinking about your image…";
    const edge=Math.max(0,Math.min(1,(progress-.075)/.355));
    const color=Math.max(0,Math.min(1,(progress-.46)/.49));
    if(!artEvent&&progress>=.075&&edgeUsed<edgeTotal)advance(steps,edgeTotal*artistProgress(edge,4),"edge");
    if(!artEvent&&progress>=.46&&sweepUsed<sweepTotal)advance(sweep,sweepTotal*artistProgress(color,5),"fill");
    if(progress>=.95){mg.fillStyle="#fff";mg.fillRect(0,0,aw,ah)}
    // Pencil contours appear on paper before actual image colors are painted over them.
    g.fillStyle="#eef2f5";g.fillRect(pad,pad,aw,ah);g.drawImage(sketch,pad,pad);
    rg.clearRect(0,0,aw,ah);rg.globalCompositeOperation="source-over";rg.drawImage(source,0,0,aw,ah);rg.globalCompositeOperation="destination-in";rg.drawImage(mask,0,0);rg.globalCompositeOperation="source-over";g.drawImage(rendered,pad,pad);
    rx=point.x+pad;ry=point.y+pad;
    if(progress<.045){const fly=Math.min(1,progress/.045),a=fly*Math.PI/2;rx=-55+(rx+55)*Math.sin(a);ry+=35*Math.cos(a);yaw=Math.PI/2+a;walking=true;label="Approaching canvas…";}
    else if(progress<.075){yaw=Math.PI-.35*Math.sin(t*1.8);ry-=4+Math.sin(t*2)*3;}
    else if(progress<.43){brush=contact&&(edge*4)%1<.8;walking=!brush&&Math.hypot(point.x-previousPoint.x,point.y-previousPoint.y)>.1;label=brush?"Sketching outlines…":walking?"Moving to the next outline…":"Inspecting the sketch…";}
    else if(progress<.46){yaw=Math.PI-.65;rx-=20;ry-=8;label="Choosing colors…";}
    else if(progress<.95){brush=contact&&(color*5)%1<.8;walking=!brush&&Math.hypot(point.x-previousPoint.x,point.y-previousPoint.y)>.1;label=brush?(progress>.81?"Adding color and details…":"Coloring inside the image…"):walking?"Moving to the next section…":"Checking the colors…";}
    else {const exit=Math.max(0,Math.min(1,(progress-.95)/.05));yaw=Math.PI-Math.PI/2*exit;rx=point.x+pad+(w+120-point.x-pad)*exit*exit;ry=point.y+pad+(-120-point.y-pad)*exit*exit;walking=true;brush=false;label="Finishing touches…";}
    // Follow actual brush coordinates while hovering; no ladder, frozen anchor or climb delay.
    airborne=progress<.045||progress>=.95||(airborne?point.y<ah*.50:point.y<ah*.33);
    if(airborne&&!brush&&progress>=.075&&progress<.95){walking=false;label="Hovering with rocket boosters…";}
    if(!airborne&&!artEvent){if(wantsTrip&&!tripped&&progress>.023&&progress<.075){tripped=true;artEvent={kind:"trip",time:0}}else if(wantsMistake&&!mistaken&&progress>.19&&progress<.39){mistaken=true;artEvent={kind:wantsTear?"tear":"mistake",time:0}}}
    if(artEvent){const a=artEvent;brush=false;walking=false;yaw=Math.PI-.35;label=a.kind==="trip"?"Catching his balance…":a.kind==="tear"?a.time<1.3?"Oops, the paper tore…":a.time<2.8?"Replacing the paper…":"Trying again…":"Fixing a sketch mistake…";if(a.kind==="mistake"||a.kind==="tear"){g.save();if(a.time<1.1){g.strokeStyle="#a44855";g.lineWidth=4;g.beginPath();g.moveTo(rx-15,ry);g.lineTo(rx+10,ry-14);g.lineTo(rx-8,ry+16);g.stroke()}if(a.kind==="tear"&&a.time>=.8){const q=Math.min(1,(a.time-.8)/1.3);g.strokeStyle="#15283c";g.lineWidth=3;g.beginPath();g.moveTo(w*.45,pad);for(let j=1;j<=10;j++)g.lineTo(w*.45+(j%2?9:-9),pad+ah*j/10*q);g.stroke();if(a.time>1.8){g.fillStyle="#11243b";g.fillRect(pad,pad,aw,ah);g.fillStyle="#eef2f5";const rise=Math.min(1,(a.time-2.4)/1.2);if(rise>0)g.fillRect(pad,pad+ah*(1-rise),aw,ah*rise)}}g.restore()}}
    if(label!==lastPhase){lastPhase=label;setPhase(label);}

   }else{
    // Do not draw imaginary outlines before the actual image arrives.
    airborne=true;const entrance=Math.min(1,t/.9);rx=-45+(w*.67+45)*(1-Math.pow(1-entrance,3));ry=h*.44+Math.sin(t*2.5)*6;
    yaw=Math.PI*Math.min(1,Math.max(0,(t-.85)/.85));brush=t>1.65;
    g.fillStyle="#bcd9fa";g.font="500 15px system-ui";g.textAlign="center";g.fillText("Generating animation…",w/2,h-40);
   }
   if(robotRef.current){
    const el=robotRef.current,dx=point.x-previousPoint.x;previousPoint={...point};
    if(walking&&Math.abs(dx)>1&&elapsedActive/duration>.075&&elapsedActive/duration<.95)yaw=dx>0?Math.PI/2:Math.PI*1.5;
    if(brush)yaw=Math.PI-.48;
    const scene=el.querySelector<HTMLElement>(".klin-robot-scene"),mode=artEvent?(artEvent.kind==="trip"?"trip":"think"):brush?"paint":airborne?"glide":walking?"walk":"think";
    if(scene){const boost=String(airborne&&!artEvent);if(scene.dataset.boost!==boost)scene.dataset.boost=boost;if(scene.dataset.mode!==mode)scene.dataset.mode=mode;const expression=artEvent?"think":elapsedActive/duration>=.95?"proud":brush?(elapsedActive/duration>.46?"happy":"focus"):"think";if(scene.dataset.expression!==expression)scene.dataset.expression=expression;}
    const blend=1-Math.exp(-frameDelta/90);smoothX+=(rx-smoothX)*blend;smoothY+=(ry-smoothY)*blend;const delta=Math.atan2(Math.sin(yaw-smoothYaw),Math.cos(yaw-smoothYaw));smoothYaw+=delta*blend;el.style.visibility="visible";el.style.left=(smoothX/w*100)+"%";el.style.top=(smoothY/h*100)+"%";
    if(!brush){anchorX*=.7;anchorY*=.7;}
    const robotScale=Math.max(.35,canvasWidth/480*.72);const pose="translate(-50%, -50%) scale("+robotScale+")";if(scene)scene.dataset.heading=String(smoothYaw-Math.PI);
    el.style.transform="translate("+anchorX+"px,"+anchorY+"px) "+pose;
    if(!lightMode&&brush){const tip=el.querySelector<HTMLElement>('[data-tool-anchor="brush-tip"][data-ready="true"]');if(tip){
     const bounds=canvas.getBoundingClientRect(),r=tip.getBoundingClientRect();
     const tx=bounds.left+rx/w*bounds.width,ty=bounds.top+ry/h*bounds.height;
     anchorX=Math.max(-150,Math.min(150,anchorX+Math.max(-8,Math.min(8,tx-(r.left+r.width/2)))));anchorY=Math.max(-150,Math.min(150,anchorY+Math.max(-8,Math.min(8,ty-(r.top+r.height/2)))));
     el.style.transform="translate("+anchorX+"px,"+anchorY+"px) "+pose;
    }}
    if(companionSoundEnabled()&&now-lastSound>(brush?220:450)&&(brush||walking||airborne||artEvent)){lastSound=now;playKlinSound(artEvent?"trip":airborne&&!brush?"rocket":walking?"step":elapsedActive/duration<.43?"pencil":"brush");}
   }
   raf=requestAnimationFrame(tick);
   }catch{finish()}
  };
  watchdog=window.setTimeout(finish,310000);
  raf=requestAnimationFrame(tick);
  return()=>{alive=false;resize.disconnect();cancelAnimationFrame(raf);window.clearTimeout(timeout);window.clearTimeout(watchdog)};
 },[image,reveal]);
 return <div style={{position:"relative",overflow:"hidden",borderRadius:19,background:"#0b1c38"}}>
  {!done&&<><div style={{position:"relative",aspectRatio:"1",overflow:"hidden"}}><canvas ref={canvasRef} aria-label="Klinie painting animation" style={{display:"block",width:"100%",height:"auto",aspectRatio:"1"}}/><div ref={robotRef} aria-hidden="true" style={{position:"absolute",visibility:"hidden",left:"50%",top:"50%",width:108,pointerEvents:"none",transformStyle:"preserve-3d",perspective:500}}><ArtistRobot paused={paused} tools="brush"/></div></div><div role="status" aria-live="polite" style={{padding:"10px 12px",minHeight:40,color:"#e2edff",fontSize:13}}>{paused?"Animation paused":phase}</div></>}
  {image&&done&&!failed&&<img ref={imgRef} src={image} alt={alt||"Generated image"} referrerPolicy="no-referrer" onLoad={()=>notify.current?.()} onError={()=>setFailed(true)} style={{display:"block",width:"100%",height:"auto"}}/>}
  {image&&failed&&<p role="status" style={{padding:12}}>Image preview unavailable. Use the original download link below.</p>}
  {image&&!done&&<button type="button" aria-pressed={soundEnabled} onClick={toggleSound} style={{display:"block",margin:"0 10px 8px auto",padding:"7px 10px",borderRadius:10,background:"#102c50",color:"#e7f3ff",border:"1px solid #42628a",fontSize:11}}>{soundEnabled?"Mute drawing sounds":"Enable drawing sounds"}</button>}{soundError&&<p role="status" style={{fontSize:12,padding:8}}>{soundError}</p>}
  {image&&!done&&<div style={{display:"flex",justifyContent:"flex-end",padding:"0 10px 10px"}}><button type="button" onClick={()=>{skipped.current=true;setDone(true)}} style={{padding:"8px 12px",borderRadius:12,background:"#102c50",color:"#e7f3ff",border:"1px solid #42628a",fontSize:13}}>Skip animation</button></div>}
 </div>;
}


type CreationPromotion={id:string;headline:string;message:string;destination:string;company_name?:string;duration_seconds?:number;image_urls?:string[];video_url?:string|null;house?:boolean};
const EXTERNAL_RECOMMENDATIONS:CreationPromotion[]=[
 {id:"klin-games",headline:"Play with your friends",company_name:"Klin",message:"Try the avatar playground and invite friends with a room code.",destination:"/games",house:true,duration_seconds:16},
 {id:"klin-avatar",headline:"Design your own avatar",company_name:"Klin",message:"Explore 240 styles and draw your own shirt.",destination:"/avatar-shop",house:true,duration_seconds:16},
 {id:"klin-ads",headline:"Make your own advertisement",company_name:"Klin",message:"Create a campaign draft with images, video and a company banner.",destination:"/ads",house:true,duration_seconds:16},
 {id:"klin-social",headline:"Share your creations",company_name:"Klin",message:"Discover creator projects and give feedback in Klin Social.",destination:"/social",house:true,duration_seconds:16},
 {id:"klin-work",headline:"Plan your next business",company_name:"Klin",message:"Explore the work tools and prepare project estimates.",destination:"/work",house:true,duration_seconds:16},
 {id:"klin-video",headline:"Create a short video",company_name:"Klin",message:"Describe your video and check generation availability.",destination:"/chat",house:true,duration_seconds:16},
 {id:"klin-images",headline:"Create images with Klin",company_name:"Klin",message:"Turn your ideas into artwork and watch Klinie paint.",destination:"/chat",house:true,duration_seconds:16},
 {id:"klin-rewards",headline:"Earn Gems",company_name:"Klin",message:"Complete daily quests and celebrate milestones.",destination:"/rewards",house:true,duration_seconds:16},
 {id:"klin-shop",headline:"Explore Klin Shop",company_name:"Klin",message:"Discover marketplace listings and projects.",destination:"/shop",house:true,duration_seconds:16},
 {id:"youtube",headline:"YouTube",message:"Discover videos and creators.",destination:"https://www.youtube.com/",duration_seconds:15},
 {id:"tiktok",headline:"TikTok",message:"Discover short videos and creators.",destination:"https://www.tiktok.com/",duration_seconds:15}
];
function useCreationPromotion(paused:boolean){
 const [sponsor,setSponsor]=useState<CreationPromotion|null>(null),[slot,setSlot]=useState(0),[elapsed,setElapsed]=useState(0);
 useEffect(()=>{let alive=true;void fetch("/api/promotions",{cache:"no-store"}).then(async r=>{if(!r.ok)return;const d=await r.json();if(alive&&d.sponsor&&typeof d.sponsor.headline==="string"&&typeof d.sponsor.message==="string"&&typeof d.sponsor.destination==="string"&&d.sponsor.destination.startsWith("https://")){setSponsor(d.sponsor);setElapsed(0)}}).catch(()=>{});return()=>{alive=false}},[]);
 useEffect(()=>{setSlot(Math.floor(Math.random()*EXTERNAL_RECOMMENDATIONS.length))},[]);
 const card=sponsor||EXTERNAL_RECOMMENDATIONS[slot],duration=Math.max(15,Math.min(180,card.duration_seconds||15));
 useEffect(()=>{if(paused)return;const timer=window.setInterval(()=>{if(!document.hidden)setElapsed(t=>t+1)},1000);return()=>window.clearInterval(timer)},[paused]);
 useEffect(()=>{if(elapsed>=duration){setSponsor(null);setSlot(i=>(i+1)%EXTERNAL_RECOMMENDATIONS.length);setElapsed(0)}},[elapsed,duration]);
 return {sponsor,card,elapsed,duration,paused};
}
export function BannerPerformance({name,elapsed,paused}:{name:string;elapsed:number;paused:boolean}){
 const stage=useRef<HTMLDivElement>(null),flag=useRef<HTMLDivElement>(null),last=useRef({x:0,y:0,w:0});
 useEffect(()=>{let frame=0;const tick=()=>{const el=stage.current,b=flag.current;if(!el||!b)return;const box=el.getBoundingClientRect(),grips=Array.from(el.querySelectorAll<HTMLElement>('[data-tool-anchor$="-grip"][data-ready="true"]'));if(grips.length===2&&elapsed<3){const a=grips[0].getBoundingClientRect(),z=grips[1].getBoundingClientRect();last.current={x:Math.min(a.left,z.left)-box.left,y:(a.top+z.top)/2-box.top,w:Math.abs(a.left-z.left)}}const {x,y,w}=last.current;b.style.visibility=w>0?"visible":"hidden";b.style.left=x+"px";b.style.top=(elapsed>=3?box.height-40:y)+"px";b.style.width=w+"px";frame=requestAnimationFrame(tick)};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[elapsed,paused]);
 return <div ref={stage} style={{height:132,position:"relative",overflow:"hidden",perspective:420}}><div style={{position:"absolute",left:elapsed===0?"24%":"50%",top:0,width:108,height:146,transition:paused?"none":"left .9s ease-in-out",transform:"translateX(-50%) scale(.66)",transformOrigin:"50% 20%"}}><ArtistRobot companion paused={paused} mood={elapsed>=2?"bannerdown":"banner"} tools="banner"/></div><div ref={flag} style={{position:"absolute",height:40,transition:elapsed>=3&&!paused?"top .8s ease":"none",zIndex:3,pointerEvents:"none"}}><div style={{height:4,borderRadius:2,background:"linear-gradient(#d6f6ff,#365b81)"}}/><div className="klin-cloth-ripple" style={{maxHeight:48,overflow:"hidden",padding:"4px 2px",background:"linear-gradient(110deg,#124777,#54bad6,#164b88)",border:"1px solid #8fdef8",fontSize:10,textAlign:"center",overflowWrap:"anywhere",transformOrigin:"top",animation:paused?"none":"klinClothRipple 1.2s ease-in-out infinite"}}>{name}</div></div></div>
}

function PromotionCard({sponsor,card,elapsed=0,duration=15,paused=false}:{sponsor:CreationPromotion|null;card:CreationPromotion;elapsed?:number;duration?:number;paused?:boolean}){
 const video=useRef<HTMLVideoElement>(null),banner=elapsed<4,images=Array.isArray(card.image_urls)?card.image_urls.filter(x=>typeof x==="string"&&x.startsWith("https://")):[];
 useEffect(()=>{const v=video.current;if(!v)return;if(paused||document.hidden)v.pause();else void v.play().catch(()=>{})},[paused,card.id,elapsed]);
 return <aside className="klin-promo-motion" aria-label={sponsor?"Sponsored":card.house?"Klin feature":"External recommendation"} style={{animation:paused?"none":"klinPromoEnter .35s ease-out",display:"grid",gap:7,padding:"10px 12px",background:"#102542",border:"1px solid #385b80",borderRadius:12,overflow:"hidden"}}>
 <style>{ROBOT_CSS}</style><small style={{color:"#a8bbd2"}}>{sponsor?"Sponsored":card.house?"Klin feature · house promotion":"External recommendation · unpaid"} · {Math.max(0,duration-elapsed)}s</small>
 {banner?<BannerPerformance key={card.id} name={card.company_name||card.headline} elapsed={elapsed} paused={paused}/>:<>{images.length>0&&<img src={images[Math.floor(Math.max(0,elapsed-4)/5)%images.length]} referrerPolicy="no-referrer" alt={card.company_name||card.headline} style={{width:"100%",maxHeight:160,objectFit:"contain",borderRadius:9}}/>}{card.video_url?.startsWith("https://")&&<video ref={video} src={card.video_url} muted playsInline controls preload="metadata" style={{width:"100%",maxHeight:170,borderRadius:9}}/>}{card.house&&<HousePromoVideo key={card.id} id={card.id} paused={paused}/>}{card.house&&!images.length&&<div style={{display:"flex",alignItems:"center",gap:8,background:"#173b5b",padding:12,borderRadius:10}}><KlinGem size={38}/><img src="/klin-logo.svg" alt="Klin" style={{width:76,maxHeight:40}}/></div>}</>}
 <strong>{card.headline}</strong><span style={{fontSize:12}}>{card.message}</span><a href={card.destination} target={card.house?undefined:"_blank"} rel={sponsor?"noopener noreferrer sponsored":"noopener noreferrer"} style={{color:"#b7dcff",fontSize:13}}>Visit {card.company_name||card.headline}</a></aside>
}

function CreationLoading({kind,stage,paused=false}:{kind:"image"|"video";stage:"preparing"|"generating"|"finishing";paused?:boolean}){
 const image=kind==="image";
 const promotion=useCreationPromotion(paused);const {sponsor,card}=promotion;
 const title=paused?"Chat resumed · creation continues":stage==="preparing"?"Preparing creation…":stage==="finishing"?"Generating animation…":image?"Generating image & animation…":"Generating animation…";
 return <div role="status" aria-live="polite" style={{display:"grid",gap:9}} className={paused?"klin-creation-paused":undefined}>
  <div className="klin-creation-preview" aria-hidden="true" style={{position:"relative",overflow:"hidden",isolation:"isolate",aspectRatio:image?"1":"16/9",borderRadius:22,background:"#102440",border:"1px solid #345879"}}>
   <div className="klin-creation-aura" style={{position:"absolute",inset:"-35%",background:"conic-gradient(from 40deg,#0b1834,#365c9a,#75a6c8,#1a345f,#0b1834)",filter:"blur(52px)",opacity:.5,animation:"klinMediaOrbit 9s linear infinite"}}/>
   <div style={{position:"absolute",inset:14,border:"1px solid #b8d6ff30",borderRadius:15,overflow:"hidden",background:"linear-gradient(145deg,#08182c88,#41669333)"}}>
    <div className="klin-creation-shimmer" style={{position:"absolute",inset:0,background:"linear-gradient(110deg,transparent 25%,#b5dbff42 48%,transparent 70%)",animation:"klinCreationSweep 2.8s ease-in-out infinite"}}/>
    <div style={{position:"absolute",inset:0,perspective:620,overflow:"hidden"}}>
     <div style={{position:"absolute",left:0,right:0,bottom:0,height:"32%",background:"linear-gradient(180deg,#132b49,#071426)",borderTop:"1px solid #82b8e04d"}}/>
     <div style={{position:"absolute",top:"8%",left:"8%",right:"8%",padding:"7px 12px",textAlign:"center",borderRadius:10,background:"#0c1c35cc",border:"1px solid #9bc6e155",boxShadow:"0 4px 16px #040a1688",color:"#e4f0ff"}}><small style={{display:"block",fontSize:10,letterSpacing:1,color:"#aac4e0"}}>{sponsor?"SPONSORED":card.house?"KLIN FEATURE":"EXTERNAL RECOMMENDATION"}</small><strong style={{fontSize:13,display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{card.headline}</strong></div>
     <WalkingRobot paused={paused}/>
    </div>
   </div>
  </div>
  <div style={{display:"flex",alignItems:"center",gap:9,color:"#e5efff",fontSize:14}}><span className="klin-creation-spinner" aria-hidden="true" style={{width:12,height:12,border:"2px solid #345a83",borderTopColor:"#c7e6ff",borderRadius:"50%",animation:"klinMediaOrbit 1s linear infinite"}}/>{title}</div>
  <small style={{color:"#9cb6d2"}}>{stage==="preparing"?"Checking availability":stage==="finishing"?"Preparing the finished result":"Creating your media…"}</small>
  <PromotionCard {...promotion}/>
 </div>;
}


/* Private animation smoke test. This is explicitly a sample, not an AI-generated
   answer, and it never reserves Gems or calls a provider. */
export function PrivateCreationTest(){
 const [run,setRun]=useState(0);
 const sample="data:image/svg+xml;charset=utf-8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#142c53"/><stop offset=".65" stop-color="#d898a0"/><stop offset="1" stop-color="#f0bc90"/></linearGradient><linearGradient id="l" x2="0" y2="1"><stop stop-color="#537e93"/><stop offset="1" stop-color="#142c48"/></linearGradient></defs><rect width="720" height="720" fill="url(#s)"/><circle cx="518" cy="226" r="77" fill="#f5d5a2"/><path d="M0 424L156 190 290 375 392 258 602 453 720 348V720H0Z" fill="#375477"/><path d="M156 190L99 279 151 259 184 286 204 263Z M392 258L346 327 389 308 425 333 444 307Z" fill="#e2eaf1"/><path d="M0 440Q186 368 348 458T720 425V720H0Z" fill="#203c55"/><path d="M0 516Q210 465 361 522T720 483V720H0Z" fill="url(#l)"/><path d="M500 544Q590 525 659 545M457 582Q567 562 702 587M67 634Q180 607 300 630" fill="none" stroke="#c2c3b1" stroke-opacity=".65" stroke-width="5" stroke-linecap="round"/><g fill="#122b3d"><path d="M75 572L126 431 177 572H144V621H108V572Z"/><path d="M15 632L57 502 99 632H73V674H41V632Z"/><path d="M574 615L624 456 674 615H642V671H606V615Z"/></g></svg>');
 return <div style={{display:"grid",gap:8,maxWidth:360,width:"100%"}}><button type="button" onClick={()=>setRun(n=>n+1)} style={{border:"1px solid #42628a",borderRadius:10,padding:"8px 12px",background:"#17365a",color:"#e7f3ff"}}>{run?"Replay sample animation":"Test painting animation (free sample)"}</button>{run>0&&<><small>Sample artwork only — no AI request or Gem charge.</small><KliniePaintAnimation key={run} image={sample} alt="Sample mountain lake artwork" reveal/></>}</div>;
}

export default function ChatCreation({request,id,onBalance,autoCost,onAutoStart,onGrow,onActivity,onOil,paused=false,skipAnimation=false,animateSaved=false,onSavedDrawn}:{request:CreationRequest;id:string;onBalance:()=>void;autoCost?:number;onAutoStart?:()=>void;onGrow?:()=>void;onActivity?:(id:string,active:boolean)=>void;onOil?:(reason:"gems"|"capacity"|"refilled")=>void;paused?:boolean;skipAnimation?:boolean;animateSaved?:boolean;onSavedDrawn?:()=>void}){
 const [savedFallback,setSavedFallback]=useState<string|null>(null);
 const localArt=request.libraryArtId||savedFallback;
 const isStockPhoto=Boolean(localArt&&/^(?:photo-|stock-)/.test(localArt));
 const [photo,setPhoto]=useState<{description:string;author:string;license:string;licenseUrl:string;source:string}|null>(null);
 useEffect(()=>{let alive=true;setPhoto(null);if(isStockPhoto&&localArt)void fetch("/api/art-library/"+encodeURIComponent(localArt)+"?credit=1",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(alive&&d)setPhoto(d)}).catch(()=>{});return()=>{alive=false}},[localArt,isStockPhoto]);
 const media=!localArt&&!request.ownedArtId&&!request.sharedArtId&&(request.kind==="image"||request.kind==="video");
 const [data,setData]=useState<MediaStatus|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[quote,setQuote]=useState<null|{project:{id:string;title:string};quote:{estimated_active_hours:number;estimated_total_low_usd:number;estimated_total_high_usd:number}}>(null);
 const [features,setFeatures]=useState(()=>Math.min(100,Math.max(1,Number(request.prompt.match(/\b(\d{1,2})[ -]+pages?\b/i)?.[1]||1)))),[integrations,setIntegrations]=useState(0),[assets,setAssets]=useState(0);
 const lock=useRef(false),autoAttempt=useRef(false),loadSequence=useRef(0);
 const [paintReveal,setPaintReveal]=useState(false),[paintingDone,setPaintingDone]=useState(false);
 async function load(){const seq=++loadSequence.current;try{const r=await fetch("/api/creative/generate?id="+encodeURIComponent(id),{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);if(seq===loadSequence.current)setData(d)}catch(e){if(seq===loadSequence.current&&!lock.current)setNotice("Unable to check creation status. Please try again.")}}
 useEffect(()=>{if(media&&request.prompt)void load()},[id,media,request.prompt]);
 const job=data?.jobs[0];const [paintingUrl,setPaintingUrl]=useState<string|null>(null);
 useEffect(()=>{if(job?.state==="ready"&&job.url)setPaintingUrl(current=>current||job.url||null)},[job?.state,job?.url]);
 const cost=request.kind==="image"?data?.imageCost:data?.videoCost;
 const requiresPurchase=request.kind==="video"&&data?.videoPurchasedOnly===true&&cost!==undefined&&(data.purchasedGems??0)<cost;
 const providerReady=request.kind==="image"?(data?.imageShared??data?.shared):(data?.videoShared??data?.shared);
 async function generate(){if(lock.current||!providerReady||cost===undefined||job||requiresPurchase)return;lock.current=true;setBusy(true);if(request.kind==="image"){setPaintReveal(true);setPaintingDone(false)}setNotice("");try{const r=await fetch("/api/creative/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,kind:request.kind,prompt:request.prompt,own:false,confirmed:true,expected_cost:cost,...(request.sourceImageId?{source_image_id:request.sourceImageId,allow_canva_source:true}:request.sharedSourceId?{shared_source_id:request.sharedSourceId,allow_canva_source:true}:{})})});const d=await r.json();if(r.ok&&typeof d.libraryArtId==="string"){setSavedFallback(d.libraryArtId);onOil?.("refilled");return;}if(!r.ok){if(r.status===402)onOil?.("gems");else if(r.status===429&&d.reason==="capacity")onOil?.("capacity");throw Error(d.error||"Image service temporarily unavailable.");}onOil?.("refilled");setNotice("Created · "+d.cost+" Gems used.");}catch(e){setNotice(e instanceof Error?e.message:"Generation unavailable. Check the status before retrying.")}finally{await load();onBalance();lock.current=false;setBusy(false)}}
 async function buildQuote(){if(lock.current||quote)return;lock.current=true;setBusy(true);setNotice("");try{const r=await fetch("/api/builder/quotes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:request.prompt.slice(0,120),description:request.prompt,project_type:request.kind,feature_count:features,integrations_count:integrations,asset_count:assets})});const d=await r.json();if(!r.ok){setNotice(r.status===409&&Number.isFinite(d.required_hours)&&Number.isFinite(d.plan_max_hours)?`Estimated ${d.required_hours} hours exceeds your ${d.plan_max_hours}-hour plan limit. Reduce the scope or review your plan. No payment collected.`:r.status===401?"Sign in again to save your project estimate.":r.status===503?"Project estimates are temporarily unavailable. No payment collected.":"Unable to save this project estimate. No payment collected. Try again.");return;}setQuote(d);setNotice("Quote saved. No payment collected and no build started.");}catch{setNotice("Could not connect to project estimates. No payment was requested. Try again.")}finally{lock.current=false;setBusy(false)}}
 useEffect(()=>{if(!media||!request.prompt||request.sourceImageId||request.sharedSourceId||autoCost===undefined||requiresPurchase||!providerReady||cost!==autoCost||job||autoAttempt.current)return;autoAttempt.current=true;onAutoStart?.();void generate()},[media,request.prompt,autoCost,data,cost,job]);
 useEffect(()=>{if(!media||job?.state==="ready"||(!busy&&job?.state!=="reserved"))return;const timer=setInterval(()=>void load(),3500);return()=>clearInterval(timer)},[media,job?.state,busy,id]);
 const savedDrawing=Boolean((localArt||request.sharedArtId||request.ownedArtId)&&(animateSaved||paintReveal)&&!paintingDone&&!skipAnimation);
 const active=savedDrawing||Boolean(media&&request.prompt&&(busy||job?.state==="reserved"||(!request.sourceImageId&&!request.sharedSourceId&&!requiresPurchase&&autoCost!==undefined&&!notice&&!job&&(!data||(providerReady&&cost===autoCost)))||(job?.state==="ready"&&job.url&&paintReveal&&!paintingDone&&!skipAnimation)));
 useEffect(()=>{onActivity?.(id,active);return()=>onActivity?.(id,false)},[id,active,onActivity]);
 useEffect(()=>{if(media||localArt||request.sharedArtId||request.ownedArtId)onGrow?.()},[busy,job?.state,job?.url,media,localArt,request.sharedArtId,request.ownedArtId,onGrow]);
 if(!request.prompt)return null;
 if(localArt){const url="/api/art-library/"+encodeURIComponent(localArt);return <section className="klin-inline-media"><p>{isStockPhoto?(localArt.startsWith("stock-")?"Reused AI artwork · no generation charge.":"Previously saved photograph · no generation charge."):"Saved Klin illustration · reused artwork · no generation charge."}</p><KliniePaintAnimation image={url} alt={photo?.description??"Matching saved Klin illustration"} reveal={(animateSaved||paintReveal)&&!skipAnimation} paused={paused} onComplete={()=>{setPaintingDone(true);onSavedDrawn?.()}} onLoad={onGrow}/><a href={url} download>Save artwork</a>{photo&&<p style={{fontSize:12}}>Photo: {photo.author} · <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer">{photo.license}</a> · <a href={photo.source} target="_blank" rel="noopener noreferrer">Original source</a>. Resized for display.</p>}</section>;}
 if(request.ownedArtId){const url="/api/art-library/owned/"+encodeURIComponent(request.ownedArtId);return <section className="klin-inline-media"><p>Your saved image · no image-generation charge.</p><KliniePaintAnimation image={url} alt={request.prompt} reveal={animateSaved&&!skipAnimation} paused={paused} onComplete={()=>{setPaintingDone(true);onSavedDrawn?.()}} onLoad={onGrow}/><a href={url} download>Save artwork</a><p>Ask for a change to edit this original.</p></section>;}
 if(request.sharedArtId){const url="/api/art-library/shared/"+encodeURIComponent(request.sharedArtId);return <section className="klin-inline-media"><p>Reused approved shared artwork · no generation charge.</p><KliniePaintAnimation image={url} alt={request.prompt} reveal={animateSaved&&!skipAnimation} paused={paused} onComplete={()=>{setPaintingDone(true);onSavedDrawn?.()}} onLoad={onGrow}/><a href={url} download>Save artwork</a><p>Ask for a change to edit this original, or ask for a new image.</p></section>;}
 if(media){
   const waiting=busy||job?.state==="reserved"||(!data&&!notice)||(!request.sourceImageId&&!request.sharedSourceId&&!requiresPurchase&&autoCost!==undefined&&!!providerReady&&cost===autoCost&&!job&&!autoAttempt.current);
   return <section className="klin-inline-media" aria-label={creationLabel(request.kind)+" generation"} style={{width:"min(100%,440px)",display:"grid",gap:8,marginTop:9,color:"#eaf4ff"}}>
     <style>{`@keyframes klinCubeSpin{from{transform:rotateX(-18deg) rotateY(0deg)}to{transform:rotateX(-18deg) rotateY(360deg)}} @keyframes klinMediaOrbit{to{transform:rotate(360deg)}} @keyframes klinCreationSweep{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}} @keyframes klinCreationFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}} .klin-creation-paused .klin-creation-cube,.klin-creation-paused .klin-creation-aura,.klin-creation-paused .klin-creation-shimmer,.klin-creation-paused .klin-creation-float,.klin-creation-paused .klin-creation-spinner{animation-play-state:paused!important} @media(prefers-reduced-motion:reduce){.klin-creation-cube,.klin-media-glow,.klin-creation-spinner,.klin-creation-aura,.klin-creation-shimmer,.klin-creation-float{animation:none!important}}`}</style>
     {request.libraryEdit&&request.sourceImageId&&!job&&<div><p>Selected from your saved images. The original will be preserved.</p><img src={"/api/art-library/owned/"+encodeURIComponent(request.sourceImageId)} alt="Original saved image for the requested edit" style={{maxWidth:160,borderRadius:12}}/></div>}
     {request.kind==="image"&&(request.sourceImageId||request.sharedSourceId)&&<p style={{fontSize:12}}>Editing your saved original. Confirming permits processing of that image by the selected external service when needed.</p>}
     {job?.state==="ready"&&job.url?<><div style={{borderRadius:19,overflow:"hidden",background:"#102542"}}>{request.kind==="image"?<KliniePaintAnimation image={paintingUrl||job.url} alt={request.prompt} reveal={paintReveal&&!skipAnimation} paused={paused} onComplete={()=>setPaintingDone(true)} onLoad={()=>onGrow?.()}/>:<video src={job.url} controls playsInline onLoadedMetadata={()=>onGrow?.()} style={{display:"block",width:"100%",height:"auto"}}/>}</div><div style={{display:"flex",justifyContent:"space-between",fontSize:12,color:"#b1c7e2"}}><span><KlinGem size={15}/> {job.cost} Gems</span><a href={job.url} target="_blank" rel="noopener noreferrer">Open or download</a></div></>:waiting?<>{skipAnimation?<p role="status" style={{padding:12}}>Generating your {request.kind}. Animation skipped; generation continues.</p>:<CreationLoading paused={paused} kind={request.kind==="image"?"image":"video"} stage={job?.state==="ready"?"finishing":busy||job?.state==="reserved"?"generating":"preparing"}/>}<small>{cost!==undefined&&<KlinGem size={16}/>} {cost===undefined?"Checking availability":cost+" Gems"}{request.kind==="video"?" · "+(data?.videoSeconds??3)+"-second plan clip":""}</small></>:job?.state==="ready"?<><p>Creation saved.</p><button type="button" onClick={()=>void load()}>Load media</button></>:job?<p role="status">No finished result is available. Your previous artwork remains unchanged. Start a new request when capacity is available.</p>:<>{requiresPurchase?<VideoCheckout balance={data?.purchasedGems??0} required={cost??30}/>:data&&!providerReady?<div><p>Generation is unavailable right now. No matching saved artwork was found for this request.</p><a href="/art-library">Browse saved artwork</a></div>:data&&cost!==undefined?<button type="button" onClick={()=>void generate()}>{(request.sourceImageId||request.sharedSourceId)?"Edit original":"Create "+request.kind} · {cost} Gems</button>:<button type="button" onClick={()=>void load()}>Check availability</button>}</>}
     {notice&&!waiting&&job?.state!=="ready"&&<p role="status">{notice}</p>}
   </section>;
 }
 return <section className="klin-message-draft" style={{maxWidth:"100%",minWidth:0}}><strong>Prepare {creationLabel(request.kind)}</strong><p>{request.prompt}</p>{<><p>Start from your description. Review an estimate before approving any paid work. Automatic building is not enabled yet.</p>{!quote?<><button type="button" disabled={busy} onClick={()=>void buildQuote()}>{busy?"Estimating…":"Get project estimate"}</button><details><summary>Optional: refine project scope</summary><label>Features<input type="number" min={0} max={100} value={features} onChange={e=>setFeatures(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><label>Integrations<input type="number" min={0} max={100} value={integrations} onChange={e=>setIntegrations(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><label>Assets<input type="number" min={0} max={100} value={assets} onChange={e=>setAssets(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><p>Counts are rough estimates, not confirmed requirements.</p></details></>:<p>{quote.project.title}: {quote.quote.estimated_active_hours} active hours; estimated ${quote.quote.estimated_total_low_usd}–${quote.quote.estimated_total_high_usd}. No build started.</p>}</>}{notice&&<p role="status">{notice}</p>}</section>
}
