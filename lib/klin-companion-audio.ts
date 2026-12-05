import {soundSamples,SOUND_RATE,type KlinSound} from "./klin-sound-wave";
export type {KlinSound} from "./klin-sound-wave";
const KEY="klin-companion-sounds-v2";
let context:AudioContext|null=null,master:GainNode|null=null,enabled=false,media:HTMLAudioElement|null=null,mode:"web"|"native"="web",nativeReady=false,error="",lastSound=0;
let pending:Promise<void>|null=null;
const buffers=new Map<KlinSound,AudioBuffer>();
const notify=()=>window.dispatchEvent(new Event("klin:sound-change"));
export function companionSoundError(){return error}
export function companionSoundEnabled(){return enabled}
export function companionSoundReady(){return enabled&&(mode==="native"?nativeReady:context?.state==="running")}
export function readCompanionSoundPreference(){try{return localStorage.getItem(KEY)==="on"}catch{return false}}
function audioSession(type:"playback"|"auto"){try{const session=(navigator as Navigator & {audioSession?:{type:string}}).audioSession;if(session)session.type=type}catch{}}
export function setCompanionSound(value:boolean){
 enabled=value;error="";
 try{localStorage.setItem(KEY,value?"on":"off")}catch{}
 if(master&&context)master.gain.setValueAtTime(value ? .80 : 0,context.currentTime);
 if(!value){media?.pause();nativeReady=false;audioSession("auto")}
 notify();
}
function failed(message:string){error=message;notify()}
function nativePlay(kind:KlinSound):Promise<void>{
 media??=document.createElement("audio");media.preload="auto";media.muted=false;media.volume=1;
 const src="/api/companion-sound/"+kind;
 if(!media.src.endsWith(src))media.src=src;else{try{media.currentTime=0}catch{}}
 return media.play().then(()=>{nativeReady=true;error="";notify()},()=>{nativeReady=false;failed("Browser blocked sound. Tap Test sound or the native audio player in Chat settings.");throw Error(error)});
}
function emit(kind:KlinSound){
 if(!enabled||!context||!master||context.state!=="running")return;
 let buffer=buffers.get(kind);if(!buffer){const data=soundSamples(kind);buffer=context.createBuffer(1,data.length,SOUND_RATE);buffer.getChannelData(0).set(data);buffers.set(kind,buffer)}
 const node=context.createBufferSource();node.buffer=buffer;node.connect(master);node.onended=()=>node.disconnect();node.start();
}
// Only call from a real user gesture. Explicit test plays exactly one audible clip.
export async function unlockCompanionSound(test?:KlinSound){
 if(!enabled)return;
 audioSession("playback");error="";
 if(pending){await pending;if(test)playKlinSound(test);return}
 const Audio=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
 if(!Audio||mode==="native"){mode="native";if(!nativeReady||test)await nativePlay(test||"beep");return}
 if(!context||context.state==="closed"){
  try{context=new Audio();master=context.createGain();master.gain.value=.8;master.connect(context.destination);buffers.clear();
   context.onstatechange=()=>{if(enabled&&context?.state!=="running")failed("Audio paused by the browser. Tap Test sound to resume.");else if(context?.state==="running"){error="";notify()}};
  }catch{mode="native";await nativePlay(test||"beep");return}
 }
 if(context.state==="running"){if(test)emit(test);notify();return}
 const ctx=context;
 // Start a real audible buffer after resume rather than an empty or rapidly replaced clip.
 const resume=ctx.resume();
 let timer=0;
 pending=Promise.race([resume,new Promise<void>((_,reject)=>{timer=window.setTimeout(()=>reject(Error("Audio session could not start.")),3500)})]).then(()=>{
  if(ctx.state!=="running")throw Error("Audio session is not running.");
  error="";if(test)emit(test);notify();
 }).catch(e=>{failed("Audio is blocked or interrupted. Try the native audio player in Chat settings.");throw e}).finally(()=>{window.clearTimeout(timer);pending=null});
 await pending;
}
export async function useNativeCompanionSound(){setCompanionSound(true);mode="native";audioSession("playback");if(master&&context)master.gain.setValueAtTime(0,context.currentTime);await nativePlay("beep")}
export function playKlinSound(kind:KlinSound){
 if(!enabled||document.hidden)return;
 if(!companionSoundReady())return;
 const now=performance.now();if(now-lastSound<105)return;lastSound=now;
 if(mode==="native"){if(media&&!media.paused&&!media.ended)return;void nativePlay(kind).catch(()=>{});return}
 emit(kind);
}
