"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Camera,CameraOff,SwitchCamera,Gamepad2,ArrowLeft,ArrowRight,ZoomIn,ZoomOut,PersonStanding,RotateCcw} from "lucide-react";
import CompanionMesh from "@/components/companion/CompanionMesh";
import {ArtistRobot,type KlinieMood} from "./ChatCreation";
import {playKlinSound} from "@/lib/klin-companion-audio";
import FaceBuildStudio from "./FaceBuildStudio";
import KlinCityWorld from "./KlinCityWorld";
import {cityProjection,easeFaceLens,faceLensTarget,type FaceLens,type FaceLensMode} from "@/lib/klin-face-camera";
import {CITY_LOTS,CITY_DESTINATIONS,LOT_WIDTH,cityLot,advanceCity,doorAmount,cityName,KLIN_OUTFITS,dailyOutfit,cityRoutine,cityDaylight,CITY_PEOPLE,CITY_ROBOT_DESIGNS,residentTarget,faceWorldStorageKey,parseFaceWorldSnapshot,type KlinOutfit,type CityDestination} from "@/lib/klin-city";
import {MOTION_COUNT,MOTION_FAMILIES,robotMotionClip} from "@/lib/klin-motion-library";
import {FACE_VARIANTS,callFacePose,HANDS,HIDING_PLACES,randomChoice,rockPaperScissors,cameraPan,cameraZoom,type Hand,type FaceCommand} from "@/lib/klin-face-call";
type Phase="connecting"|"listening"|"thinking"|"speaking"|"muted"|"paused";
const destinations=Object.keys(CITY_DESTINATIONS) as CityDestination[];
export default function KlinFaceStage({accountId,phase,command,onShare,mouthLevel=0,cityRequest,callEmotion="neutral"}:{accountId?:string;phase:Phase;mouthLevel?:number;cityRequest?:{name:CityDestination;id:number}|null;callEmotion?:string;command:{name:FaceCommand;id:number}|null;onShare:(file:File)=>Promise<void>}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),epoch=useRef(0),alive=useRef(true);
 const stage=useRef<HTMLDivElement>(null),[stageSize,setStageSize]=useState({width:360,height:360});
 const lensRef=useRef<FaceLens>({position:0,pan:0,zoom:1}),[lens,setLens]=useState(lensRef.current);
 const [lensMode,setLensMode]=useState<FaceLensMode>("selfie"),stationaryLens=useRef(lensRef.current),facingDirection=useRef(1);
 const [camera,setCamera]=useState(false),[pending,setPending]=useState(false),[facing,setFacing]=useState<"user"|"environment">("user"),[cameraError,setCameraError]=useState(""),[sharing,setSharing]=useState(false);
 const [position,setPosition]=useState(0),[target,setTarget]=useState(0),[lot,setLot]=useState(1),[emotion,setEmotion]=useState("neutral");const positionRef=useRef(0);const traveling=Math.abs(target-position)>.02;const [pan,setPan]=useState(0),[zoom,setZoom]=useState(1),[running,setRunning]=useState(false),[expressionOverride,setExpressionOverride]=useState<number|null>(null),[game,setGame]=useState<"hands"|"hide"|null>(null),[gameResult,setGameResult]=useState(""),[score,setScore]=useState({you:0,klin:0}),[hidden,setHidden]=useState<typeof HIDING_PLACES[number]|null>(null);
 const [outfit,setOutfit]=useState<KlinOutfit>("casual"),[autoOutfit,setAutoOutfit]=useState(true),[localHour,setLocalHour]=useState(12),[weekday,setWeekday]=useState(1),[routineEnabled,setRoutineEnabled]=useState(true),[dressing,setDressing]=useState(false),[greeting,setGreeting]=useState("");const [residents,setResidents]=useState<number[]>(()=>CITY_PEOPLE.map(p=>p.home));const residentsRef=useRef<number[]>(CITY_PEOPLE.map(p=>p.home));const previousOutfit=useRef<KlinOutfit>("casual");const schedule=cityRoutine(localHour,weekday);
 const storageKey=faceWorldStorageKey(accountId);
 const [worldReady,setWorldReady]=useState(false);
 const currentWorld=useRef({target,outfit,autoOutfit,routineEnabled});
 currentWorld.current={target,outfit,autoOutfit,routineEnabled};
 useEffect(()=>{
  const element=stage.current;
  if(!element)return;
  const resize=new ResizeObserver(([entry])=>{const {width,height}=entry.contentRect;if(width>0&&height>0)setStageSize({width,height})});
  resize.observe(element);
  return()=>resize.disconnect();
 },[]);
 useEffect(()=>{
  if(traveling)facingDirection.current=Math.sign(target-position);
  const goal=faceLensTarget(lensMode,position,facingDirection.current,stationaryLens.current,pan,zoom);
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){lensRef.current=goal;setLens(goal);return}
  let frame=0,last=performance.now();
  const follow=(now:number)=>{
   if(now-last<30){frame=requestAnimationFrame(follow);return}
   const current=easeFaceLens(lensRef.current,goal,(now-last)/1000);
   last=now;
   lensRef.current=current;
   setLens(current);
   if(current.position!==goal.position||current.pan!==goal.pan||current.zoom!==goal.zoom)frame=requestAnimationFrame(follow);
  };
  frame=requestAnimationFrame(follow);
  return()=>cancelAnimationFrame(frame);
 },[lensMode,position,target,traveling,pan,zoom]);
 const projection=cityProjection(lens,stageSize.width,stageSize.height);
 const [stageX]=projection.project([position,0,2]);
 const actorX=stageX/stageSize.width*100;
 function chooseLens(mode:FaceLensMode){
  if(mode==="stationary")stationaryLens.current=lensRef.current;
  setLensMode(mode);
 }
 useEffect(()=>{const sync=()=>{const now=new Date();setLocalHour(now.getHours());setWeekday(now.getDay())};sync();const timer=window.setInterval(sync,30000);return()=>window.clearInterval(timer)},[]);
 useEffect(()=>{if(!autoOutfit)return;const dest=destinations.find(d=>CITY_DESTINATIONS[d]===target)||"other";if(positionRef.current<=6||!traveling)setOutfit(dailyOutfit(localHour,dest))},[target,traveling,localHour,autoOutfit]);
 useEffect(()=>{
  if(storageKey){
   try{
    const saved=parseFaceWorldSnapshot(localStorage.getItem(storageKey));
    if(saved){
     positionRef.current=saved.position;
     lensRef.current={position:saved.position,pan:0,zoom:1};
     setLens(lensRef.current);
     setPosition(saved.position);setTarget(saved.target);setOutfit(saved.outfit);setAutoOutfit(saved.autoOutfit);setRoutineEnabled(saved.routineEnabled);
    }
   }catch{/* Device storage can be disabled. */}
  }
  setWorldReady(true);
 },[storageKey]);
 useEffect(()=>{
  if(!storageKey||!worldReady)return;
  let saved="";
  const persist=()=>{
   const next=JSON.stringify({position:positionRef.current,...currentWorld.current});
   if(saved===next)return;
   try{localStorage.setItem(storageKey,next);saved=next}catch{/* Device storage can be disabled. */}
  };
  const timer=window.setInterval(persist,1500);
  window.addEventListener("pagehide",persist);
  return()=>{window.clearInterval(timer);window.removeEventListener("pagehide",persist);persist()};
 },[storageKey,worldReady]);
 useEffect(()=>{if(previousOutfit.current===outfit)return;previousOutfit.current=outfit;setDressing(true);const timer=window.setTimeout(()=>setDressing(false),650);return()=>window.clearTimeout(timer)},[outfit]);
 useEffect(()=>{let last=performance.now();const timer=window.setInterval(()=>{const now=performance.now();const dt=(now-last)/1000;last=now;if(document.hidden)return;const next=residentsRef.current.map((p,i)=>advanceCity(p,residentTarget(CITY_PEOPLE[i],localHour,weekday),dt));residentsRef.current=next;setResidents(next)},100);return()=>window.clearInterval(timer)},[localHour,weekday]);
 useEffect(()=>{if(!worldReady||!routineEnabled)return;setTarget(CITY_DESTINATIONS[cityRoutine(localHour,weekday).destination])},[localHour,weekday,routineEnabled,worldReady]);
 const [clip,setClip]=useState(0);const [idle,setIdle]=useState("idle"),[dogVisible,setDogVisible]=useState(true),[build,setBuild]=useState<"website"|"app"|"game"|null>(null);
 useEffect(()=>{if(cityRequest){setRoutineEnabled(false);setTarget(CITY_DESTINATIONS[cityRequest.name]);setRunning(false);setIdle("idle")}},[cityRequest]);
 useEffect(()=>{let frame=0,previous=performance.now(),last=0;const tick=(now:number)=>{const dt=(now-previous)/1000;previous=now;if(!document.hidden){const p=advanceCity(positionRef.current,target,dt);positionRef.current=p;if(now-last>50||Math.abs(target-p)<.02){last=now;setPosition(p)}if(Math.abs(target-p)<.02)return}frame=requestAnimationFrame(tick)};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[target]);
 useEffect(()=>{if(!traveling&&target===CITY_DESTINATIONS.neighbor){setIdle("wave");setEmotion("happy")}},[traveling,target]);
 const stop=useCallback(()=>{epoch.current++;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;setCamera(false);setPending(false)},[]);
 useEffect(()=>{alive.current=true;const visibility=()=>{if(document.hidden)stop()};document.addEventListener("visibilitychange",visibility);return()=>{alive.current=false;epoch.current++;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;document.removeEventListener("visibilitychange",visibility)}},[stop]);
 async function enableCamera(direction=facing){
  stop();setCameraError("");const token=++epoch.current;setPending(true);
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error("Camera is not supported on this browser.");
   const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:direction},width:{ideal:480,max:640},height:{ideal:360,max:480},frameRate:{ideal:15,max:20}}});
   if(!alive.current||epoch.current!==token||document.hidden){media.getTracks().forEach(t=>t.stop());return}
   stream.current=media;setFacing(direction);setCamera(true);
   for(const track of media.getVideoTracks())track.addEventListener("ended",()=>{if(stream.current===media){stop();setCameraError("Camera disconnected.")}},{once:true});
  }catch{if(alive.current&&epoch.current===token)setCameraError("Camera unavailable. Check permission and try again. Voice still works.")}
  finally{if(alive.current&&epoch.current===token)setPending(false)}
 }
 useEffect(()=>{const el=video.current;if(camera&&el&&stream.current){el.srcObject=stream.current;void el.play().catch(()=>setCameraError("Tap camera off and on to resume preview."))}},[camera,facing]);
 async function share(){
  if(sharing||phase!=="listening"||!camera||!video.current?.videoWidth)return;
  if(!window.confirm("Share one camera picture with Klin? It will be saved to this chat and sent to the configured AI service for analysis. The normal message allowance applies. Avoid faces, private information and other people without permission."))return;
  const token=epoch.current;setSharing(true);setCameraError("");
  try{const v=video.current;if(!v)throw Error("Camera unavailable");const c=document.createElement("canvas");const ratio=Math.min(1,640/v.videoWidth,480/v.videoHeight);c.width=Math.round(v.videoWidth*ratio);c.height=Math.round(v.videoHeight*ratio);const ctx=c.getContext("2d");if(!ctx)throw Error("Camera unavailable");ctx.drawImage(v,0,0,c.width,c.height);
   const blob=await new Promise<Blob|null>(r=>c.toBlob(r,"image/jpeg",.8));
   if(!blob||!alive.current||token!==epoch.current)throw Error("Camera picture unavailable.");
   await onShare(new File([blob],"camera-picture.jpg",{type:"image/jpeg"}));
  }catch(e){if(alive.current)setCameraError(e instanceof Error?e.message:"Picture could not be shared.")}
  finally{if(alive.current)setSharing(false)}
 }
 const startHide=useCallback(()=>{setGame("hide");setHidden(randomChoice(HIDING_PLACES));setGameResult("Klin is hiding somewhere in the virtual room. Pick a spot!")},[]);
 useEffect(()=>{if(!command)return;switch(command.name){case "run":setIdle("idle");setRunning(true);break;case "walk":case "glide":case "dance":setRunning(false);setIdle(command.name);break;case "stop":setRoutineEnabled(false);setTarget(positionRef.current);setRunning(false);setIdle("idle");break;case "nod":case "shake":setIdle(command.name);break;case "frown":case "sad":setEmotion("sad");break;case "angry":setEmotion("angry");break;case "happy":setEmotion("happy");break;case "left":setPan(v=>cameraPan(v,-10));break;case "right":setPan(v=>cameraPan(v,10));break;case "closer":setZoom(v=>cameraZoom(v,.15));break;case "farther":setZoom(v=>cameraZoom(v,-.15));break;case "reset":setZoom(1);setPan(0);setRunning(false);break;case "room":setTarget(Math.min((CITY_LOTS-1)*LOT_WIDTH+12,Math.max(0,Math.round(positionRef.current/LOT_WIDTH)+1)*LOT_WIDTH+6));break;case "hands":setGame("hands");setGameResult("Choose rock, paper or scissors.");break;case "hide":startHide();break;case "scratch":case "charge":case "pickup":case "pet":case "wave":setIdle(command.name);setDogVisible(true);break;case "build-website":setBuild("website");break;case "build-app":setBuild("app");break;case "build-game":setBuild("game");break;case "blue":case "green":case "purple":break}},[command,startHide]);
 useEffect(()=>{if(!running)return;const t=window.setTimeout(()=>setRunning(false),6000);return()=>window.clearTimeout(t)},[running]);
 useEffect(()=>{if(phase!=="listening"||idle!=="idle"||running||traveling)return;const t=window.setInterval(()=>{if(document.hidden)return;setClip(Math.floor(Math.random()*MOTION_COUNT));setIdle(randomChoice(["wave","walk","idle","dance","glide","pet","nod","shrug","stretch","lookaround","idle","idle"]));},19000);return()=>window.clearInterval(t)},[phase,idle,running,traveling]);
 useEffect(()=>{if(idle==="idle")return;playKlinSound(idle==="pickup"||idle==="pet"?"bark":idle==="charge"?"beep":idle==="walk"?"step":idle==="glide"?"rocket":"glide");const t=window.setTimeout(()=>setIdle("idle"),idle==="charge"?6500:4500);return()=>window.clearTimeout(t)},[idle]);
 useEffect(()=>{setExpressionOverride(null)},[phase,callEmotion,emotion]);
 function playHand(hand:Hand){const other=randomChoice(HANDS),result=rockPaperScissors(hand,other);setGameResult("You: "+hand+" · Klin: "+other+" · "+result+"!");setEmotion(result==="Tie"?"neutral":"happy");setScore(v=>({you:v.you+(result==="You win"?1:0),klin:v.klin+(result==="Klin wins"?1:0)}))}
 function find(place:typeof HIDING_PLACES[number]){if(!hidden)return;const correct=place===hidden;setGameResult(correct?"You found Klin behind the "+place.toLowerCase()+"!":"Not there. Try another spot.");if(correct){setHidden(null);setEmotion("happy")}}
 const robotMood:KlinieMood=traveling?"walk":idle==="nod"?"nod":idle==="shake"?"shake":["shrug","bow","clap","stretch","salute","crossarms","hips","lookaround"].includes(idle)?idle as KlinieMood:running?"run":idle==="walk"?"walk":idle==="glide"?"glide":idle==="dance"?"dance":idle==="wave"?"wave":idle==="jump"?"joy":idle==="sit"?"sit":idle==="spin"?"spin":idle==="point"?"point":idle==="think"?"think":idle==="pet"?"dogpet":idle==="pickup"?"point":idle==="scratch"||idle==="charge"||phase==="thinking"?"think":phase==="speaking"?"idle":"idle";
 return <div className="klin-face-stage-wrap"><style>{`.klin-call-robot{position:relative;width:108px;height:176px;margin:0 auto;display:flex;align-items:flex-end;justify-content:center;perspective:650px}.klin-call-robot-model{position:relative;transform-style:preserve-3d;transition:transform .65s ease}.klin-call-robot-shadow,.klin-call-dog-shadow{position:absolute;pointer-events:none;bottom:0;left:50%;width:76px;height:15px;transform:translateX(-50%);border-radius:50%;background:radial-gradient(ellipse,rgba(0,0,0,.42),rgba(0,0,0,.16) 45%,transparent 75%);transition:opacity .65s,scale .65s}.klin-call-dog-shadow{width:66px;height:12px}.klin-call-robot[data-flight="true"] .klin-call-robot-model{transform:translateY(-22px)}.klin-call-robot[data-flight="true"] .klin-call-robot-shadow{opacity:.56;scale:1.2}.klin-call-robot[data-speaking="true"] .klin-expression path:last-child{transform-box:fill-box;transform-origin:center;transform:scaleY(calc(1 + var(--klin-mouth,0)*2.4));stroke-width:calc(1.7px + var(--klin-mouth,0)*1.8px);transition:transform .075s linear,stroke-width .075s linear}.klin-face-3d[data-travel="walk"]{animation:klinCallTravel 4.5s ease-in-out both!important}.klin-face-3d[data-travel="run"]{animation:klinCallTravel 2.9s ease-in-out 2!important}@keyframes klinCallTravel{0%,100%{translate:0 0}28%{translate:-18% 0}72%{translate:18% 0}}@media(prefers-reduced-motion:reduce){.klin-face-3d[data-travel]{animation:none!important}.klin-call-robot[data-speaking="true"] .klin-expression path:last-child{transform:none;transition:none}}@media(prefers-reduced-motion:reduce){.klin-call-robot-model,.klin-call-robot-shadow{transition:none!important}.klin-call-robot[data-speaking="true"] .klin-expression path:last-child{animation:none!important}}`}</style>
 <div ref={stage} className="klin-face-stage" data-phase={phase} data-lens-mode={lensMode} data-lens-position={lens.position} style={{isolation:"isolate",height:"clamp(300px,50vh,440px)",position:"relative",overflow:"hidden"}}><KlinCityWorld position={lens.position} door={doorAmount(position,target)} pan={lens.pan} zoom={lens.zoom} hour={localHour}/>
 <div className="klin-face-world" style={{position:"absolute",inset:0,background:"transparent",zIndex:2}}>{!(game==="hide"&&hidden)&&<><div className={"klin-face-3d "+(running||idle==="walk"?"walking":idle==="charge"?"charging":"")} data-travel={running?"run":idle==="walk"?"walk":"idle"} style={{position:"absolute",left:actorX+"%",bottom:"20%",width:108,height:176,transform:"translateX(-50%) scale("+lens.zoom+")",transformOrigin:"50% 100%",overflow:"visible"}}><div className="klin-call-robot" data-flight={robotMood==="glide"} data-speaking={phase==="speaking"} data-expression={expressionOverride??callFacePose(callEmotion!=="neutral"?callEmotion:emotion,phase==="thinking")} data-outfit={outfit} data-emotion={callEmotion!=="neutral"?callEmotion:emotion} style={{"--klin-mouth":Math.max(0,Math.min(1,mouthLevel))} as React.CSSProperties} data-phone={lensMode!=="stationary"&&!["pet","pickup","charge"].includes(idle)} data-gaze={traveling?facingDirection.current*(phase==="speaking"&&lensMode==="selfie"?.46:-.12):lensMode==="surroundings"?-facingDirection.current*.25:0} aria-label="Klinie robot"><div className="klin-call-robot-shadow" aria-hidden="true"/><div className="klin-call-robot-model" style={{scale:"1.42",transformOrigin:"50% 100%",opacity:dressing?.35:1,transition:"opacity .3s, transform .65s"}}><ArtistRobot companion mood={robotMood} variant={clip%100} heading={traveling?facingDirection.current*-.48:0}/></div></div>{dogVisible&&<div className={"klin-face-dog "+(idle==="pickup"?"held":idle==="pet"?"petted":"")} style={{position:"absolute",left:"97%",bottom:0,width:61,height:51,transform:"none",overflow:"visible"}}><div className="klin-call-dog-shadow" aria-hidden="true"/><CompanionMesh kind="dog" callMode motion={idle==="pickup"?"doghappy":idle==="pet"?"dogpet":traveling||running||idle==="walk"?"dogwalk":"idle"}/></div>}</div>{idle==="charge"&&<span className="klin-face-action-label">Recharging · character animation</span>}</>}</div>
 {!(game==="hide"&&hidden)&&CITY_PEOPLE.map((person,i)=>({person,x:residents[i]})).filter(({x})=>Math.abs(position-x)<7&&Math.abs(lens.position-x)<10).sort((a,b)=>Math.abs(position-a.x)-Math.abs(position-b.x)||a.person.id.localeCompare(b.person.id)).slice(0,2).sort((a,b)=>a.x-b.x||a.person.id.localeCompare(b.person.id)).map(({person,x},i)=><div key={person.id} data-resident={person.id} role="img" aria-label={person.name+", "+person.role} style={{position:"absolute",left:i===0?"12%":"84%",transform:"translateX(-50%)",bottom:(100-projection.project([x,0,2.6])[1]/stageSize.height*100)+"%",width:"clamp(30px,12%,54px)",height:"clamp(52px,23%,90px)",pointerEvents:"none",transition:"left .5s ease,bottom .5s ease",zIndex:1}}><div className="klin-call-robot" data-outfit={person.outfit} data-emotion="happy" style={{width:"100%",height:"100%",transform:"scale("+Math.min(1,person.scale)+")",transformOrigin:"50% 100%"}}><div className="klin-call-robot-shadow" aria-hidden="true"/><div className="klin-robot-scene" data-mode={Math.abs(x-residentTarget(person,localHour,weekday))>.1?"walk":"idle"} data-variant={i*12} style={{width:"100%",height:"100%"}}><CompanionMesh kind="robot" design={CITY_ROBOT_DESIGNS[person.id]}/></div></div></div>)}<span className="klin-face-room-label" style={{zIndex:4}}>Klin City · {cityName(position)} · {cityDaylight(localHour)}{traveling?" · walking":""}</span>
 <div className="klin-face-self" style={{top:8,right:8,bottom:"auto",width:76,height:84,zIndex:4}}>{camera?<video ref={video} autoPlay playsInline muted aria-label="Your local camera preview" style={{transform:facing==="user"?"scaleX(-1)":undefined}}/>:<div><CameraOff size={19}/><small>Camera off</small></div>}<span>You · {camera?"local preview":"private"}</span></div>
 </div>
 <div className="klin-face-camera-actions" role="group" aria-label="Klinie's virtual camera">
  <button type="button" aria-pressed={lensMode==="selfie"} onClick={()=>chooseLens("selfie")}>Selfie</button>
  <button type="button" aria-pressed={lensMode==="surroundings"} onClick={()=>chooseLens("surroundings")}>Show surroundings</button>
  <button type="button" aria-pressed={lensMode==="stationary"} onClick={()=>chooseLens(lensMode==="stationary"?"selfie":"stationary")}>{lensMode==="stationary"?"Pick up virtual camera":"Set down virtual camera"}</button>
 </div>
 <div className="klin-face-camera-actions"><button disabled={pending} onClick={()=>camera?stop():void enableCamera()}>{camera?<CameraOff/>:<Camera/>}{pending?"Opening…":camera?"Camera off":"Camera on"}</button>{camera&&<><button disabled={pending||sharing} onClick={()=>void enableCamera(facing==="user"?"environment":"user")} aria-label="Switch front and rear camera"><SwitchCamera/>Flip</button><button disabled={sharing||phase!=="listening"} onClick={()=>void share()}>{sharing?"Sharing…":"Show Klin"}</button></>}</div>
 {cameraError&&<p role="alert" className="klin-live-error">{cameraError}</p>}
 <details className="klin-face-options"><summary>Explore Klin City &amp; move around</summary><p>{schedule.activity} · {cityDaylight(localHour)} · device local time</p><label><input type="checkbox" checked={routineEnabled} onChange={e=>setRoutineEnabled(e.target.checked)}/> Follow daily routine</label><details><summary>Family, friends &amp; Lily</summary>{CITY_PEOPLE.map((person,i)=><div key={person.id}><strong>{person.name}</strong> · {person.role} · {cityName(residents[i])}<button type="button" onClick={()=>{setRoutineEnabled(false);setTarget(residentTarget(person,localHour,weekday));setGreeting("Walking to meet "+person.name+".")}}>Visit</button>{Math.abs(position-residents[i])<7&&<button type="button" onClick={()=>{setGreeting(person.name+": "+person.line);setIdle("wave");setEmotion("happy")}}>Say hi</button>}</div>)}{greeting&&<p role="status">{greeting}</p>}</details><div className="klin-face-movement"><button onClick={()=>setPan(v=>cameraPan(v,-10))} aria-label="Move virtual camera left"><ArrowLeft/></button><button onClick={()=>setPan(v=>cameraPan(v,10))} aria-label="Move virtual camera right"><ArrowRight/></button><button onClick={()=>setZoom(v=>cameraZoom(v,.15))} aria-label="Zoom virtual camera in"><ZoomIn/></button><button onClick={()=>setZoom(v=>cameraZoom(v,-.15))} aria-label="Zoom virtual camera out"><ZoomOut/></button><button onClick={()=>setRunning(v=>!v)}><PersonStanding/>{running?"Stop":"Run"}</button><button onClick={()=>{setPan(0);setZoom(1);setRunning(false)}} aria-label="Reset virtual camera"><RotateCcw/></button></div><div className="klin-face-camera-actions">{destinations.map(d=><button key={d} onClick={()=>{setRoutineEnabled(false);setRunning(false);setIdle("idle");setTarget(CITY_DESTINATIONS[d])}}>{d==="door"?"Open front door":d==="neighbor"?"Visit neighbor":d==="street"?"Go outside":d==="work"?"Go to work":d==="college"?"Go to college":d==="park"?"Visit park":d==="home"?"Go home":d==="family"?"Visit family":d==="lily"?"Visit Lily":d}</button>)}</div><details><summary>Klinie’s wardrobe · {outfit}</summary><label><input type="checkbox" checked={autoOutfit} onChange={e=>setAutoOutfit(e.target.checked)}/> Change clothes automatically for activities and local time</label><div className="klin-face-camera-actions">{KLIN_OUTFITS.map(o=><button type="button" key={o} aria-pressed={outfit===o} onClick={()=>{setAutoOutfit(false);setOutfit(o)}}>{o}</button>)}</div></details><label>City address (1–{CITY_LOTS.toLocaleString()}) <input type="number" min={1} max={CITY_LOTS} value={lot} onChange={e=>setLot(Math.min(CITY_LOTS,Math.max(1,Math.trunc(Number(e.target.value)||1))))}/></label><button onClick={()=>{setRoutineEnabled(false);setTarget(cityLot(lot-1).x+6)}}>Walk to address</button>{traveling&&<button onClick={()=>{setRoutineEnabled(false);setTarget(positionRef.current)}}>Stop traveling</button>}<p role="status">{traveling?"Walking to destination · "+Math.ceil(Math.abs(target-position)/4)+" seconds at simulation speed":"At "+cityName(position)}</p><div className="klin-face-camera-actions">{["happy","sad","angry","surprise","uncomfortable","neutral"].map(m=><button key={m} onClick={()=>setEmotion(m)}>{m}</button>)}<button onClick={()=>setIdle("nod")}>Nod</button><button onClick={()=>setIdle("shake")}>Shake head</button></div><button onClick={()=>{setExpressionOverride(v=>((v??0)+137)%FACE_VARIANTS)}}>Try another expression</button><details><summary>Movement library · {MOTION_COUNT.toLocaleString()} procedural variations</summary><label>Movement family <select value={Math.floor(clip/100)} onChange={e=>setClip(Number(e.target.value)*100+clip%100)}>{MOTION_FAMILIES.map((m,i)=><option key={m} value={i}>{m}</option>)}</select></label><label>Variation (1–100) <input type="number" min={1} max={100} value={clip%100+1} onChange={e=>setClip(Math.floor(clip/100)*100+Math.max(0,Math.min(99,(Number(e.target.value)||1)-1)))}/></label><button onClick={()=>{const next=Math.floor(Math.random()*MOTION_COUNT);setClip(next);setRunning(robotMotionClip(next).family==="run");setIdle(robotMotionClip(next).family)}}>Random movement</button><button onClick={()=>{const family=robotMotionClip(clip).family;setRunning(family==="run");setIdle(family)}}>Play selected movement</button><small>Variations change speed, range and animation style, not 1,200 hand-authored stunts.</small></details><div className="klin-face-camera-actions"><button onClick={()=>{setRunning(false);setIdle("walk")}}>Walk</button><button onClick={()=>{setRunning(false);setIdle("glide")}}>Fly with boosters</button><button onClick={()=>{setRunning(false);setIdle("dance")}}>Dance</button><button onClick={()=>{setRunning(false);setIdle("wave")}}>Wave</button><button onClick={()=>{setTarget(positionRef.current);setRunning(false);setIdle("idle")}}>Stand still</button></div><div className="klin-face-camera-actions"><button onClick={()=>setIdle("pickup")}>Pick up dog</button><button onClick={()=>setIdle("pet")}>Pet dog</button><button onClick={()=>setIdle("charge")}>Recharge</button><button onClick={()=>setDogVisible(v=>!v)}>{dogVisible?"Hide dog":"Show dog"}</button></div></details>
 <details className="klin-face-options" open={build!==null} onToggle={e=>{if(!e.currentTarget.open)setBuild(null)}}><summary>Build something together</summary><div className="klin-face-camera-actions">{(["website","app","game"] as const).map(k=><button key={k} onClick={()=>setBuild(k)}>Make {k}</button>)}</div>{build&&<FaceBuildStudio key={build} kind={build} command={command}/>}</details>
 <details className="klin-face-options" open={game!==null} onToggle={e=>{if(!e.currentTarget.open)setGame(null)}}><summary><Gamepad2 size={17}/> Play a game</summary><div className="klin-face-camera-actions"><button onClick={()=>{setGame("hands");setGameResult("Pick a hand to play.")}}>Rock paper scissors</button><button onClick={startHide}>Find me</button></div>
 {game==="hands"&&<><p>Score · You {score.you} : {score.klin} Klin</p><div className="klin-face-camera-actions">{HANDS.map(h=><button key={h} onClick={()=>playHand(h)}>{h}</button>)}</div></>}
 {game==="hide"&&<div className="klin-face-camera-actions">{HIDING_PLACES.map(p=><button key={p} disabled={!hidden} onClick={()=>find(p)}>{p}</button>)}{!hidden&&<button onClick={startHide}>Play again</button>}</div>}
 {game&&<p role="status">{gameResult}</p>}<small>Games use buttons in this preview; no camera gesture tracking.</small></details>
 </div>
}
