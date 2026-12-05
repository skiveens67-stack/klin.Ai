// One device-local audio engine for all companion animations.
export type KlinSound="pencil"|"brush"|"step"|"ladder"|"done"|"bark"|"flip"|"beep"|"pour"|"trip"|"glide";
const KEY="klin-companion-sounds-v2";
let context:AudioContext|null=null,master:GainNode|null=null,enabled=false;
export function companionSoundEnabled(){return enabled}
export function companionSoundReady(){return enabled&&context?.state==="running"}
export function readCompanionSoundPreference(){try{return localStorage.getItem(KEY)==="on"}catch{return false}}
export function setCompanionSound(enabledNext:boolean){enabled=enabledNext;try{localStorage.setItem(KEY,enabled?"on":"off")}catch{}if(master&&context)master.gain.setValueAtTime(enabled ? .55 : 0,context.currentTime);window.dispatchEvent(new Event("klin:sound-change"))}
export async function unlockCompanionSound(){
 const Audio=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
 if(!Audio)throw Error("Sound is not supported in this browser.");
 if(!context||context.state==="closed"){context=new Audio();master=context.createGain();master.gain.value=enabled ? .55 : 0;master.connect(context.destination)}
 // Call resume directly in the tap handler, before any asynchronous work.
 const resumed=context.resume();
 const source=context.createBufferSource();source.buffer=context.createBuffer(1,1,context.sampleRate);source.connect(master!);source.start();source.onended=()=>source.disconnect();
 await Promise.race([resumed,new Promise<void>((_,reject)=>window.setTimeout(()=>reject(Error("Audio is blocked. Tap Test sound again or open in Safari.")),2500))]);
 if(context.state!=="running")throw Error("Audio is blocked. Tap Test sound again.");
}
export function playKlinSound(kind:KlinSound){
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
