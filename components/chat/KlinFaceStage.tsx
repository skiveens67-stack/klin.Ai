"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Camera,CameraOff,SwitchCamera,Gamepad2,ArrowLeft,ArrowRight,ZoomIn,ZoomOut,PersonStanding,RotateCcw} from "lucide-react";
import {FACE_VARIANTS,faceExpression,HANDS,HIDING_PLACES,randomChoice,rockPaperScissors,cameraPan,cameraZoom,type Hand,type FaceCommand} from "@/lib/klin-face-call";
type Phase="connecting"|"listening"|"thinking"|"speaking"|"muted"|"paused";
const rooms=["Lounge","Garden","Space station"] as const;
const gazes=[[0,0],[-3,0],[3,0],[0,-3],[0,3],[2,-2]];
const mouths=["M83 99 Q100 104 117 99","M83 97 Q100 117 117 97","M83 105 Q100 90 117 105","M86 98 Q100 91 114 98 Q100 118 86 98Z","M94 96 Q100 91 106 96 Q113 109 100 113 Q87 109 94 96Z","M83 98 L117 98 Q100 121 83 98Z","M85 100 Q104 107 117 94","M90 100 Q100 97 110 100"];
function Face({index,speaking,running}:{index:number;speaking:boolean;running:boolean}){
 const f=faceExpression(index),g=gazes[f.gaze],eyeH=[8,5,11,3,9][f.eyes],brow=[0,-4,3,-2,5][f.brows];
 return <svg className={"klin-face-avatar"+(running?" is-running":"")} viewBox="0 0 200 250" aria-label="Animated Klin character" role="img">
 <defs><linearGradient id="klinFaceSkin" x2=".9" y2="1"><stop stopColor="#f2cba9"/><stop offset="1" stopColor="#bf876f"/></linearGradient><linearGradient id="klinFaceCoat" x2="1" y2="1"><stop stopColor="#7ab5d5"/><stop offset="1" stopColor="#294a70"/></linearGradient></defs>
 <ellipse cx="100" cy="239" rx="40" ry="7" fill="#051122" opacity=".3"/>
 <g className="klin-face-body"><path d="M77 173 L73 227 Q76 235 92 231 L100 186 L108 231 Q123 235 128 227 L124 173Z" fill="#233951"/><path d="M73 227 L91 227 L92 239 L62 239 Q60 232 73 227M110 227 L128 227 Q143 232 140 239 L108 239Z" fill="#142132"/><path d="M65 130 Q100 114 135 130 L128 180 Q100 194 72 180Z" fill="url(#klinFaceCoat)"/><path className="klin-face-arm" d="M66 134 Q56 137 49 160 L45 177 Q52 186 61 178 L75 147" fill="#4b82ac"/><path className="klin-face-arm right" d="M134 134 Q144 137 151 160 L155 177 Q148 186 139 178 L125 147" fill="#4b82ac"/><path d="M89 114 L89 133 Q100 143 111 133 L111 114" fill="#c58e73"/>
 <ellipse cx="59" cy="82" rx="7" ry="12" fill="#d5a083"/><ellipse cx="141" cy="82" rx="7" ry="12" fill="#d5a083"/><path d="M60 59 Q61 25 100 24 Q141 23 141 62 L139 92 Q135 121 100 129 Q65 121 61 92Z" fill="url(#klinFaceSkin)"/><path d="M59 73 Q49 45 69 26 Q79 12 103 20 Q137 10 145 43 L143 68 Q130 47 120 42 Q93 58 67 48Z" fill="#2c2434"/><path d="M66 57 Q77 36 100 32" fill="none" stroke="#5b4755" strokeWidth="4" opacity=".6" strokeLinecap="round"/>
 {[-1,1].map(side=><g key={side}><path d={"M"+(100+side*13)+" "+(64+brow)+" Q"+(100+side*25)+" "+(59+brow+(f.brows===4?side*4:0))+" "+(100+side*36)+" "+(64+brow)} stroke="#523b3b" strokeWidth="3.5" fill="none" strokeLinecap="round"/><ellipse cx={100+side*23} cy="78" rx="11" ry={eyeH} fill="#f9f6f1"/><ellipse cx={100+side*23+g[0]} cy={78+g[1]*Math.min(1,eyeH/7)} rx="4.8" ry={Math.min(eyeH,6)} fill="#38586e"/><circle cx={98+side*23+g[0]} cy={76+g[1]*Math.min(1,eyeH/7)} r="1.5" fill="white"/></g>)}
 <path d="M101 79 Q95 92 100 94 L105 92" stroke="#a76859" fill="none" strokeWidth="2" strokeLinecap="round"/>
 <path className={speaking?"klin-face-speaking-mouth":""} d={mouths[f.mouth]} fill={f.mouth>=3&&f.mouth<=5?"#843f46":"none"} stroke="#894b50" strokeWidth="2.5" strokeLinecap="round"/>
 <circle cx="116" cy="149" r="4" fill="#bcecff"/></g></svg>
}
export default function KlinFaceStage({phase,command,onShare}:{phase:Phase;command:{name:FaceCommand;id:number}|null;onShare:(file:File)=>Promise<void>}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),epoch=useRef(0),alive=useRef(true);
 const [camera,setCamera]=useState(false),[pending,setPending]=useState(false),[facing,setFacing]=useState<"user"|"environment">("user"),[cameraError,setCameraError]=useState(""),[sharing,setSharing]=useState(false);
 const [room,setRoom]=useState(0),[pan,setPan]=useState(0),[zoom,setZoom]=useState(1),[running,setRunning]=useState(false),[variant,setVariant]=useState(0),[game,setGame]=useState<"hands"|"hide"|null>(null),[gameResult,setGameResult]=useState(""),[score,setScore]=useState({you:0,klin:0}),[hidden,setHidden]=useState<typeof HIDING_PLACES[number]|null>(null);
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
 useEffect(()=>{if(!command)return;switch(command.name){case "run":setRunning(v=>!v);break;case "left":setPan(v=>cameraPan(v,-10));break;case "right":setPan(v=>cameraPan(v,10));break;case "closer":setZoom(v=>cameraZoom(v,.15));break;case "farther":setZoom(v=>cameraZoom(v,-.15));break;case "reset":setZoom(1);setPan(0);setRunning(false);break;case "room":setRoom(v=>(v+1)%rooms.length);break;case "hands":setGame("hands");setGameResult("Choose rock, paper or scissors.");break;case "hide":startHide();break}},[command,startHide]);
 useEffect(()=>{if(!running)return;const t=window.setTimeout(()=>setRunning(false),6000);return()=>window.clearTimeout(t)},[running]);
 useEffect(()=>{if(document.hidden)return;setVariant(v=>(v+31)%FACE_VARIANTS)},[phase]);
 function playHand(hand:Hand){const other=randomChoice(HANDS),result=rockPaperScissors(hand,other);setGameResult("You: "+hand+" · Klin: "+other+" · "+result+"!");setVariant(v=>(v+(result==="You win"?131:77))%FACE_VARIANTS);setScore(v=>({you:v.you+(result==="You win"?1:0),klin:v.klin+(result==="Klin wins"?1:0)}))}
 function find(place:typeof HIDING_PLACES[number]){if(!hidden)return;const correct=place===hidden;setGameResult(correct?"You found Klin behind the "+place.toLowerCase()+"!":"Not there. Try another spot.");if(correct){setHidden(null);setVariant(v=>(v+75)%FACE_VARIANTS)}}
 const expression=(variant+(phase==="speaking"?75:phase==="thinking"?205:phase==="listening"?25:0))%FACE_VARIANTS;
 return <div className="klin-face-stage-wrap">
 <div className="klin-face-stage" data-room={room} data-phase={phase}>
 <div className="klin-face-world" style={{transform:"translateX("+pan+"%) scale("+zoom+")"}}><div className="klin-face-window"/><div className="klin-face-floor"/><div className="klin-face-prop sofa"/><div className="klin-face-prop plant"/><div className="klin-face-prop door"/>{!(game==="hide"&&hidden)&&<Face index={expression} speaking={phase==="speaking"} running={running}/>}</div>
 <span className="klin-face-room-label">Klin · {rooms[room]}</span>
 <div className="klin-face-self">{camera?<video ref={video} autoPlay playsInline muted aria-label="Your local camera preview" style={{transform:facing==="user"?"scaleX(-1)":undefined}}/>:<div><CameraOff size={19}/><small>Camera off</small></div>}<span>You · {camera?"local preview":"private"}</span></div>
 </div>
 <div className="klin-face-camera-actions"><button disabled={pending} onClick={()=>camera?stop():void enableCamera()}>{camera?<CameraOff/>:<Camera/>}{pending?"Opening…":camera?"Camera off":"Camera on"}</button>{camera&&<><button disabled={pending||sharing} onClick={()=>void enableCamera(facing==="user"?"environment":"user")} aria-label="Switch front and rear camera"><SwitchCamera/>Flip</button><button disabled={sharing||phase!=="listening"} onClick={()=>void share()}>{sharing?"Sharing…":"Show Klin"}</button></>}</div>
 {cameraError&&<p role="alert" className="klin-live-error">{cameraError}</p>}
 <details className="klin-face-options"><summary>Move around &amp; change room</summary><div className="klin-face-movement"><button onClick={()=>setPan(v=>cameraPan(v,-10))} aria-label="Move virtual camera left"><ArrowLeft/></button><button onClick={()=>setPan(v=>cameraPan(v,10))} aria-label="Move virtual camera right"><ArrowRight/></button><button onClick={()=>setZoom(v=>cameraZoom(v,.15))} aria-label="Zoom virtual camera in"><ZoomIn/></button><button onClick={()=>setZoom(v=>cameraZoom(v,-.15))} aria-label="Zoom virtual camera out"><ZoomOut/></button><button onClick={()=>setRunning(v=>!v)}><PersonStanding/>{running?"Stop":"Run"}</button><button onClick={()=>{setPan(0);setZoom(1);setRunning(false)}} aria-label="Reset virtual camera"><RotateCcw/></button></div><label>Background <select value={room} onChange={e=>setRoom(Number(e.target.value))}>{rooms.map((r,i)=><option key={r} value={i}>{r}</option>)}</select></label><button onClick={()=>setVariant(v=>(v+137)%FACE_VARIANTS)}>Try another expression</button></details>
 <details className="klin-face-options" open={game!==null} onToggle={e=>{if(!e.currentTarget.open)setGame(null)}}><summary><Gamepad2 size={17}/> Play a game</summary><div className="klin-face-camera-actions"><button onClick={()=>{setGame("hands");setGameResult("Pick a hand to play.")}}>Rock paper scissors</button><button onClick={startHide}>Find me</button></div>
 {game==="hands"&&<><p>Score · You {score.you} : {score.klin} Klin</p><div className="klin-face-camera-actions">{HANDS.map(h=><button key={h} onClick={()=>playHand(h)}>{h}</button>)}</div></>}
 {game==="hide"&&<div className="klin-face-camera-actions">{HIDING_PLACES.map(p=><button key={p} disabled={!hidden} onClick={()=>find(p)}>{p}</button>)}{!hidden&&<button onClick={startHide}>Play again</button>}</div>}
 {game&&<p role="status">{gameResult}</p>}<small>Games use buttons in this preview; no camera gesture tracking.</small></details>
 </div>
}
