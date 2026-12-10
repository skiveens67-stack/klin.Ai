"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Camera,CameraOff,SwitchCamera,Gamepad2,ArrowLeft,ArrowRight,ZoomIn,ZoomOut,PersonStanding,RotateCcw} from "lucide-react";
import CompanionMesh from "@/components/companion/CompanionMesh";
import {DEFAULT_APPEARANCE} from "@/components/companion/HumanAvatar";
import {playKlinSound} from "@/lib/klin-companion-audio";
import FaceBuildStudio from "./FaceBuildStudio";
import {FACE_VARIANTS,HANDS,HIDING_PLACES,randomChoice,rockPaperScissors,cameraPan,cameraZoom,type Hand,type FaceCommand} from "@/lib/klin-face-call";
type Phase="connecting"|"listening"|"thinking"|"speaking"|"muted"|"paused";
const rooms=["Lounge","Garden","Space station","Workshop","Beach","Forest","City rooftop","Snow cabin","Library","Game room","Sunset deck","Underwater lab"] as const;
export default function KlinFaceStage({phase,command,onShare}:{phase:Phase;command:{name:FaceCommand;id:number}|null;onShare:(file:File)=>Promise<void>}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),epoch=useRef(0),alive=useRef(true);
 const [camera,setCamera]=useState(false),[pending,setPending]=useState(false),[facing,setFacing]=useState<"user"|"environment">("user"),[cameraError,setCameraError]=useState(""),[sharing,setSharing]=useState(false);
 const [room,setRoom]=useState(0),[pan,setPan]=useState(0),[zoom,setZoom]=useState(1),[running,setRunning]=useState(false),[variant,setVariant]=useState(0),[game,setGame]=useState<"hands"|"hide"|null>(null),[gameResult,setGameResult]=useState(""),[score,setScore]=useState({you:0,klin:0}),[hidden,setHidden]=useState<typeof HIDING_PLACES[number]|null>(null);
 const [idle,setIdle]=useState("idle"),[dogVisible,setDogVisible]=useState(true),[build,setBuild]=useState<"website"|"app"|"game"|null>(null);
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
 useEffect(()=>{if(!command)return;switch(command.name){case "run":setRunning(v=>!v);break;case "left":setPan(v=>cameraPan(v,-10));break;case "right":setPan(v=>cameraPan(v,10));break;case "closer":setZoom(v=>cameraZoom(v,.15));break;case "farther":setZoom(v=>cameraZoom(v,-.15));break;case "reset":setZoom(1);setPan(0);setRunning(false);break;case "room":setRoom(v=>(v+1)%rooms.length);break;case "hands":setGame("hands");setGameResult("Choose rock, paper or scissors.");break;case "hide":startHide();break;case "scratch":case "charge":case "pickup":case "pet":case "wave":setIdle(command.name);setDogVisible(true);break;case "build-website":setBuild("website");break;case "build-app":setBuild("app");break;case "build-game":setBuild("game");break;case "blue":case "green":case "purple":break}},[command,startHide]);
 useEffect(()=>{if(!running)return;const t=window.setTimeout(()=>setRunning(false),6000);return()=>window.clearTimeout(t)},[running]);
 useEffect(()=>{if(phase!=="listening"&&phase!=="paused")return;const t=window.setInterval(()=>{if(document.hidden)return;setIdle(randomChoice(["wave","scratch","charge","pickup","pet","walk","idle"]));setVariant(v=>(v+137)%FACE_VARIANTS)},11000);return()=>window.clearInterval(t)},[phase]);
 useEffect(()=>{if(idle==="idle")return;playKlinSound(idle==="pickup"||idle==="pet"?"bark":idle==="charge"?"beep":idle==="walk"?"step":"glide");const t=window.setTimeout(()=>setIdle("idle"),idle==="charge"?6500:4500);return()=>window.clearTimeout(t)},[idle]);
 useEffect(()=>{if(document.hidden)return;setVariant(v=>(v+31)%FACE_VARIANTS)},[phase]);
 function playHand(hand:Hand){const other=randomChoice(HANDS),result=rockPaperScissors(hand,other);setGameResult("You: "+hand+" · Klin: "+other+" · "+result+"!");setVariant(v=>(v+(result==="You win"?131:77))%FACE_VARIANTS);setScore(v=>({you:v.you+(result==="You win"?1:0),klin:v.klin+(result==="Klin wins"?1:0)}))}
 function find(place:typeof HIDING_PLACES[number]){if(!hidden)return;const correct=place===hidden;setGameResult(correct?"You found Klin behind the "+place.toLowerCase()+"!":"Not there. Try another spot.");if(correct){setHidden(null);setVariant(v=>(v+75)%FACE_VARIANTS)}}
 const expression=(variant+(phase==="speaking"?108:phase==="thinking"?365:phase==="listening"?36:0))%FACE_VARIANTS;
 return <div className="klin-face-stage-wrap">
 <div className="klin-face-stage" data-room={room} data-phase={phase}>
 <div className="klin-face-world" style={{transform:"translateX("+pan+"%) scale("+zoom+")"}}><div className="klin-face-window"/><div className="klin-face-floor"/><div className="klin-face-prop sofa"/><div className="klin-face-prop plant"/><div className="klin-face-prop door"/>{!(game==="hide"&&hidden)&&<><div className={"klin-face-3d "+(running||idle==="walk"?"walking":idle==="charge"?"charging":"")}><CompanionMesh kind="human" appearance={DEFAULT_APPEARANCE} motion={running?"run":phase==="speaking"?"idle":idle} callMode faceIndex={expression} speaking={phase==="speaking"}/>{dogVisible&&<div className={"klin-face-dog "+(idle==="pickup"?"held":idle==="pet"?"petted":"")}><CompanionMesh kind="dog" callMode motion={idle==="pickup"?"doghappy":idle==="pet"?"dogpet":"dogsit"}/></div>}</div>{idle==="charge"&&<span className="klin-face-action-label">Recharging · character animation</span>}</>}</div>
 <span className="klin-face-room-label">Klin · {rooms[room]}</span>
 <div className="klin-face-self">{camera?<video ref={video} autoPlay playsInline muted aria-label="Your local camera preview" style={{transform:facing==="user"?"scaleX(-1)":undefined}}/>:<div><CameraOff size={19}/><small>Camera off</small></div>}<span>You · {camera?"local preview":"private"}</span></div>
 </div>
 <div className="klin-face-camera-actions"><button disabled={pending} onClick={()=>camera?stop():void enableCamera()}>{camera?<CameraOff/>:<Camera/>}{pending?"Opening…":camera?"Camera off":"Camera on"}</button>{camera&&<><button disabled={pending||sharing} onClick={()=>void enableCamera(facing==="user"?"environment":"user")} aria-label="Switch front and rear camera"><SwitchCamera/>Flip</button><button disabled={sharing||phase!=="listening"} onClick={()=>void share()}>{sharing?"Sharing…":"Show Klin"}</button></>}</div>
 {cameraError&&<p role="alert" className="klin-live-error">{cameraError}</p>}
 <details className="klin-face-options"><summary>Move around &amp; change room</summary><div className="klin-face-movement"><button onClick={()=>setPan(v=>cameraPan(v,-10))} aria-label="Move virtual camera left"><ArrowLeft/></button><button onClick={()=>setPan(v=>cameraPan(v,10))} aria-label="Move virtual camera right"><ArrowRight/></button><button onClick={()=>setZoom(v=>cameraZoom(v,.15))} aria-label="Zoom virtual camera in"><ZoomIn/></button><button onClick={()=>setZoom(v=>cameraZoom(v,-.15))} aria-label="Zoom virtual camera out"><ZoomOut/></button><button onClick={()=>setRunning(v=>!v)}><PersonStanding/>{running?"Stop":"Run"}</button><button onClick={()=>{setPan(0);setZoom(1);setRunning(false)}} aria-label="Reset virtual camera"><RotateCcw/></button></div><label>Background <select value={room} onChange={e=>setRoom(Number(e.target.value))}>{rooms.map((r,i)=><option key={r} value={i}>{r}</option>)}</select></label><button onClick={()=>setVariant(v=>(v+137)%FACE_VARIANTS)}>Try another expression</button><div className="klin-face-camera-actions"><button onClick={()=>setIdle("pickup")}>Pick up dog</button><button onClick={()=>setIdle("pet")}>Pet dog</button><button onClick={()=>setIdle("charge")}>Recharge</button><button onClick={()=>setDogVisible(v=>!v)}>{dogVisible?"Hide dog":"Show dog"}</button></div></details>
 <details className="klin-face-options" open={build!==null} onToggle={e=>{if(!e.currentTarget.open)setBuild(null)}}><summary>Build something together</summary><div className="klin-face-camera-actions">{(["website","app","game"] as const).map(k=><button key={k} onClick={()=>setBuild(k)}>Make {k}</button>)}</div>{build&&<FaceBuildStudio key={build} kind={build} command={command}/>}</details>
 <details className="klin-face-options" open={game!==null} onToggle={e=>{if(!e.currentTarget.open)setGame(null)}}><summary><Gamepad2 size={17}/> Play a game</summary><div className="klin-face-camera-actions"><button onClick={()=>{setGame("hands");setGameResult("Pick a hand to play.")}}>Rock paper scissors</button><button onClick={startHide}>Find me</button></div>
 {game==="hands"&&<><p>Score · You {score.you} : {score.klin} Klin</p><div className="klin-face-camera-actions">{HANDS.map(h=><button key={h} onClick={()=>playHand(h)}>{h}</button>)}</div></>}
 {game==="hide"&&<div className="klin-face-camera-actions">{HIDING_PLACES.map(p=><button key={p} disabled={!hidden} onClick={()=>find(p)}>{p}</button>)}{!hidden&&<button onClick={startHide}>Play again</button>}</div>}
 {game&&<p role="status">{gameResult}</p>}<small>Games use buttons in this preview; no camera gesture tracking.</small></details>
 </div>
}
