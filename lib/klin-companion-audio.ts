// One device-local audio engine for all companion animations.
export type KlinSound="pencil"|"brush"|"step"|"ladder"|"done"|"bark"|"flip"|"beep"|"pour"|"trip"|"glide";
const KEY="klin-companion-sounds-v2";
let context:AudioContext|null=null,master:GainNode|null=null,enabled=false;
let media:HTMLAudioElement|null=null,mediaReady=false,mediaMode=false,lastMedia=0,mediaError="";
const clips=new Map<KlinSound,string>();
export function companionSoundError(){return mediaError}
function clip(kind:KlinSound){
 const cached=clips.get(kind);if(cached)return cached;
 const rate=22050,d=kind==="beep"?0.48:kind==="done"?0.55:kind==="bark"?0.29:kind==="brush"?0.24:kind==="pencil"?0.18:0.24,n=Math.floor(rate*d);
 const bytes=new Uint8Array(44+n*2),v=new DataView(bytes.buffer);
 const write=(offset:number,s:string)=>{for(let i=0;i<s.length;i++)bytes[offset+i]=s.charCodeAt(i)};
 write(0,"RIFF");v.setUint32(4,36+n*2,true);write(8,"WAVE");write(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);write(36,"data");v.setUint32(40,n*2,true);
 const noise=["pencil","brush","pour","trip"].includes(kind);let filtered=0;
 for(let i=0;i<n;i++){const t=i/rate,p=t/d,env=Math.min(1,t/.012)*Math.pow(1-p,.8);const freq=kind==="beep"?(p<.5?660:880):kind==="bark"?290:kind==="step"?115:kind==="ladder"?740:kind==="done"?740:420;filtered=.7*filtered+.3*(Math.random()*2-1);
 const phase=2*Math.PI*(freq*t+(kind==="bark"?-160:kind==="flip"?650:50)*t*t/2);const sample=noise?(Math.random()-.5)*.65+filtered*.65:Math.sin(phase)*.75+Math.sin(phase*2)*.18;v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,sample*env*.65))*32767),true);}
 let raw="";for(let i=0;i<bytes.length;i++)raw+=String.fromCharCode(bytes[i]);const url="data:audio/wav;base64,"+btoa(raw);clips.set(kind,url);return url;
}
function mediaBlocked(){mediaReady=false;mediaError="Playback blocked. Tap Enable sound again or open Klin in Safari.";window.dispatchEvent(new Event("klin:sound-change"))}
function isAppleMobile(){return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1)}

export function companionSoundEnabled(){return enabled}
export function companionSoundReady(){return enabled&&(mediaMode?mediaReady:context?.state==="running")}
export function readCompanionSoundPreference(){try{return localStorage.getItem(KEY)==="on"}catch{return false}}
export function setCompanionSound(enabledNext:boolean){enabled=enabledNext;if(!enabled){media?.pause();mediaReady=false;}try{localStorage.setItem(KEY,enabled?"on":"off")}catch{}if(master&&context)master.gain.setValueAtTime(enabled ? .8 : 0,context.currentTime);window.dispatchEvent(new Event("klin:sound-change"))}
export async function unlockCompanionSound(){
 mediaError="";
 if(isAppleMobile()||!window.AudioContext){mediaMode=true;media??=document.createElement("audio");media.volume=.8;media.preload="auto";media.muted=false;media.src=clip("beep");try{await media.play();mediaReady=true;lastMedia=performance.now();window.dispatchEvent(new Event("klin:sound-change"));return}catch{mediaBlocked();throw Error(mediaError)}}
 const Audio=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
 if(!Audio)throw Error("Sound is not supported in this browser.");
 if(!context||context.state==="closed"){context=new Audio();master=context.createGain();master.gain.value=enabled ? .8 : 0;master.connect(context.destination)}
 // Call resume directly in the tap handler, before any asynchronous work.
 const resumed=context.resume();
 const source=context.createBufferSource();source.buffer=context.createBuffer(1,1,context.sampleRate);source.connect(master!);source.start();source.onended=()=>source.disconnect();
 await Promise.race([resumed,new Promise<void>((_,reject)=>window.setTimeout(()=>reject(Error("Audio is blocked. Tap Test sound again or open in Safari.")),2500))]);
 if(context.state!=="running")throw Error("Audio is blocked. Tap Test sound again.");
}
export function playKlinSound(kind:KlinSound){
 if(mediaMode){if(!enabled||!mediaReady||!media||document.hidden||performance.now()-lastMedia<140)return;lastMedia=performance.now();media.src=clip(kind);void media.play().catch(mediaBlocked);return;}
 const ctx=context,out=master;if(!enabled||!ctx||!out||ctx.state!=="running"||document.hidden)return;
 const t=ctx.currentTime,d=kind==="brush"?.24:kind==="pencil"?.15:kind==="pour"?.30:kind==="bark"?.18:kind==="done"?.45:kind==="flip"?.32:.16;
 const volume=kind==="pencil"?.20:kind==="brush"?.24:kind==="bark"?.30:.22;
 const gain=ctx.createGain();gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+d);gain.connect(out);
 if(["pencil","brush","pour","trip"].includes(kind)){
 const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*d),ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(.65+.35*Math.sin(i*.017));
 const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();source.buffer=buffer;filter.type="bandpass";filter.frequency.value=kind==="pencil"?2400:kind==="brush"?1200:kind==="pour"?650:320;filter.Q.value=.8;source.connect(filter);filter.connect(gain);source.start(t);source.stop(t+d);source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect()};
 }else{
 const osc=ctx.createOscillator();osc.type=kind==="bark"||kind==="step"?"triangle":"sine";
 const frequencies:Partial<Record<KlinSound,[number,number]>>={bark:[400,150],step:[190,75],ladder:[920,280],done:[520,1040],flip:[320,1200],glide:[880,440],beep:[620,930]};
 const [a,b]=frequencies[kind]||[600,300];osc.frequency.setValueAtTime(a,t);osc.frequency.exponentialRampToValueAtTime(b,t+d);osc.connect(gain);osc.start(t);osc.stop(t+d);osc.onended=()=>{osc.disconnect();gain.disconnect()};
 }
}
