"use client";
import {useEffect,useRef,useState} from "react";
import {voicePlainText} from "@/lib/klin-voice-text";
import {Mic,MicOff,PhoneOff,Square} from "lucide-react";
import {browserAudioContext,playOnlineVoice,unlockVoicePlayer} from "@/lib/klin-voice-playback";
import {companionSoundEnabled,unlockCompanionSound} from "@/lib/klin-companion-audio";
import KlinFaceScene from "./KlinFaceScene";
import CallProjectActivity from "./CallProjectActivity";
type Props={language:string;voice:string;freeMessages?:boolean;insufficient?:boolean;onTurn:(text:string)=>Promise<string|null>;onInterrupt:()=>void;onEnd:()=>void;};
type Phase="ready"|"connecting"|"listening"|"thinking"|"speaking"|"muted"|"paused";
export default function KlinVoiceCall({language,voice,freeMessages=false,insufficient=false,onTurn,onInterrupt,onEnd}:Props){
 const [phase,setPhase]=useState<Phase>("ready"),[error,setError]=useState(""),[last,setLast]=useState(""),[muted,setMuted]=useState(false);
 const turn=useRef(onTurn);turn.current=onTurn;
 const interrupt=useRef(onInterrupt);interrupt.current=onInterrupt;
 const end=useRef(onEnd);end.current=onEnd;
 const mouth=useRef<HTMLDivElement>(null);
 const actions=useRef<{start:()=>void;mute:(v:boolean)=>void;interrupt:()=>void;resume:()=>void;exhaust:()=>void}>({start:()=>{},mute:()=>{},interrupt:()=>{},resume:()=>{},exhaust:()=>{}});
 useEffect(()=>{
  let alive=true,paused=false,busy=false,starting=false,exhausted=false,generation=0;
  let media:MediaStream|null=null,ctx:AudioContext|null=null,recorder:MediaRecorder|null=null;
  let player:HTMLAudioElement|null=null,analyser:AnalyserNode|null=null,frame=0,timer=0,levelTimer=0,timeout=0;
  let controller:AbortController|null=null;
  let audioSource:MediaStreamAudioSourceNode|null=null;
  let finishSpeech:(()=>void)|null=null;
  function clearRecording(){audioSource?.disconnect();audioSource=null;window.clearInterval(levelTimer);window.clearTimeout(timer);levelTimer=0;timer=0;if(recorder&&recorder.state!=="inactive"){recorder.onstop=null;recorder.stop()}recorder=null;if(media)media.getAudioTracks().forEach(t=>t.enabled=false);}
  function openMouth(level:number){mouth.current?.style.setProperty("--klin-mouth-open",String(level));}
  function stopSpeech(){cancelAnimationFrame(frame);openMouth(0);window.clearTimeout(timeout);player?.pause();if(voice==="device"&&typeof speechSynthesis!=="undefined")speechSynthesis.cancel();finishSpeech?.();finishSpeech=null;}
  async function speak(text:string,epoch:number,signal:AbortSignal){
   if(!alive||paused||epoch!==generation)return;
   setPhase("speaking");
   if(voice!=="device"){
    if(!player)throw Error("Start the microphone to enable voice playback.");
    if(analyser){
     const samples=new Float32Array(analyser.fftSize);
     const sync=()=>{if(!alive||signal.aborted)return;analyser?.getFloatTimeDomainData(samples);let energy=0;for(const sample of samples)energy+=sample*sample;openMouth(Math.min(1,Math.sqrt(energy/samples.length)*7));frame=requestAnimationFrame(sync);};
     frame=requestAnimationFrame(sync);
    }
    try{await playOnlineVoice(player,{text:text.slice(0,5000),voice},signal);}finally{if(epoch===generation)stopSpeech();}
    return;
   }
   if(!alive||paused||epoch!==generation)return;
   if(typeof speechSynthesis==="undefined")throw Error("Voice playback is unavailable on this device.");
   try{await new Promise<void>((resolve,reject)=>{finishSpeech=resolve;const u=new SpeechSynthesisUtterance(text.slice(0,5000));u.lang=language==="auto"?(/[¿¡ñáéíóú]/i.test(text)?"es":"en"):language;const v=speechSynthesis.getVoices().find(x=>x.lang.toLowerCase().startsWith(u.lang.toLowerCase()));if(v)u.voice=v;let boundary=0;u.onboundary=()=>{if(!alive||epoch!==generation)return;openMouth(.75);clearTimeout(boundary);boundary=window.setTimeout(()=>{if(epoch===generation)openMouth(0);},125);};u.onend=()=>{clearTimeout(boundary);resolve();};u.onerror=e=>{clearTimeout(boundary);if(e.error==="interrupted"||e.error==="canceled")resolve();else reject(Error("Device voice unavailable."))};timeout=window.setTimeout(()=>reject(Error("Device speech timed out")),60000);speechSynthesis.resume();speechSynthesis.speak(u)});}finally{if(epoch===generation)stopSpeech();}
  }
  async function handleAudio(blob:Blob,epoch:number){
   if(!alive||paused||epoch!==generation)return;
   busy=true;setPhase("thinking");const current=new AbortController();controller=current;
   try{
    if(blob.size>4*1024*1024)throw Error("Voice recording is too large.");
    const form=new FormData();form.append("audio",blob,"voice."+ (blob.type.includes("mp4")?"mp4":"webm"));form.append("language",language);
    const res=await fetch("/api/voice/transcribe",{method:"POST",credentials:"same-origin",body:form,signal:controller.signal});const data=await res.json() as {transcript?:string;error?:string};
    if(!alive||paused||epoch!==generation)return;
    if(!res.ok){if(res.status===422){return;}throw Error(data.error||"Voice recognition failed.");}
    const text=data.transcript?.trim();if(!text)return;setLast(text);const reply=await turn.current(text);
    if(!alive||paused||epoch!==generation)return;
    if(!reply){paused=true;setPhase("paused");setError("No reply received. Check chat or your Gem balance, then resume.");return;}
    const spoken=voicePlainText(reply);setLast(spoken||"Reply received.");if(spoken)await speak(spoken,epoch,current.signal);
   }catch(e){if(alive&&!paused&&epoch===generation){paused=true;setPhase("paused");setError(e instanceof Error?e.message:"Voice processing failed. Tap Resume to retry.");}}
   finally{busy=false;if(controller===current)controller=null;if(alive&&!paused&&!exhausted)listen();}
  }
  function listen(){
   if(!alive||paused||busy||exhausted||!media||!ctx)return;
   clearRecording();setPhase("listening");setError("");
   media.getAudioTracks().forEach(t=>t.enabled=true);const epoch=++generation;
   const analyser=ctx.createAnalyser();analyser.fftSize=1024;const source=ctx.createMediaStreamSource(media);audioSource=source;source.connect(analyser);
   const samples=new Float32Array(analyser.fftSize);let heard=false,first=0,lastSound=0;let voiceFrames=0;let chunks:Blob[]=[];const started=performance.now();
   const preferred=["audio/webm;codecs=opus","audio/mp4","audio/webm"].find(t=>MediaRecorder.isTypeSupported(t));
   let r:MediaRecorder;try{r=new MediaRecorder(media,preferred?{mimeType:preferred}:undefined)}catch{source.disconnect();paused=true;setPhase("paused");setError("Recording is not supported by this browser.");return;}recorder=r;
   r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   function finish(send:boolean){
    window.clearInterval(levelTimer);window.clearTimeout(timer);source.disconnect();if(audioSource===source)audioSource=null;if(r.state!=="inactive"){
     r.onstop=()=>{if(recorder===r)recorder=null;media?.getAudioTracks().forEach(t=>t.enabled=false);if(!alive||paused||epoch!==generation)return;if(send){const b=new Blob(chunks,{type:r.mimeType||"audio/webm"});chunks=[];if(b.size)void handleAudio(b,epoch);else listen();}else{paused=true;setPhase("paused");setError("Voice call paused after silence. Tap Resume to continue.");}};
     r.stop();
    }
   }
   r.onerror=()=>{source.disconnect();clearRecording();paused=true;setPhase("paused");setError("Microphone recording failed.");};
   r.start(250);
   levelTimer=window.setInterval(()=>{
    if(!alive||paused||epoch!==generation){clearRecording();return;}
    analyser.getFloatTimeDomainData(samples);let sum=0;for(const x of samples)sum+=x*x;const rms=Math.sqrt(sum/samples.length);const now=performance.now();
    if(rms>.018){voiceFrames++;if(voiceFrames>=3){if(!heard){heard=true;first=now;}lastSound=now;}}else voiceFrames=0;
    if(heard&&now-lastSound>1150&&now-first>250)finish(true);
    else if(now-started>28000)finish(heard);
   },70);
   timer=window.setTimeout(()=>finish(heard),30000);
  }
  actions.current={
   start(){void start();},
   mute(v){paused=v;generation++;if(v){clearRecording();controller?.abort();stopSpeech();setPhase("muted");}else if(!busy){setError("");listen();}else{setPhase("thinking");}},
   interrupt(){if(busy){generation++;controller?.abort();interrupt.current();stopSpeech();paused=true;setPhase("paused");setError("Reply interrupted. Tap Resume to speak.");}},
   resume(){
    if(!alive||busy||exhausted)return;
    if(!media||!ctx){void start();return;}
    paused=false;setMuted(false);setError("");if(player)unlockVoicePlayer(player);
    void ctx.resume().then(()=>listen()).catch(()=>setError("Could not resume microphone."));
   },
   exhaust(){
    if(exhausted)return;
    exhausted=true;paused=true;generation++;clearRecording();controller?.abort();stopSpeech();
    media?.getTracks().forEach(track=>track.stop());
    const warning="There aren’t enough Gems for another message. Face Call is ending.";
    setLast(warning);
    if(!player&&!ctx){end.current();return;}
    paused=false;
    const current=new AbortController();controller=current;
    const limit=window.setTimeout(()=>{current.abort();stopSpeech();end.current();},7500);
    void speak(warning,generation,current.signal).catch(()=>{}).finally(()=>{
     window.clearTimeout(limit);if(alive)end.current();
    });
   }
  };
  async function start(){
   if(starting||exhausted)return;
   starting=true;paused=false;setPhase("connecting");setError("");
   const epoch=++generation;
   try{
    const AudioContextClass=browserAudioContext();
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"||!AudioContextClass)throw Error("Face Call requires a browser with microphone access.");
    if(voice!=="device"){
     player??=new Audio();
     unlockVoicePlayer(player);
    }
    if(companionSoundEnabled())void unlockCompanionSound().catch(()=>{});
    ctx??=new AudioContextClass();
    if(player&&!analyser){
     analyser=ctx.createAnalyser();analyser.fftSize=512;
     ctx.createMediaElementSource(player).connect(analyser).connect(ctx.destination);
    }
    const resumed=ctx.resume().then(()=>true,()=>false);
    const incoming=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    if(!alive||epoch!==generation){incoming.getTracks().forEach(track=>track.stop());return;}
    media=incoming;
    if(!await resumed)throw Error("Audio is blocked. Allow audio playback, then tap Resume.");
    if(!alive||epoch!==generation)return;
    listen();
   }catch(e){if(alive&&epoch===generation){media?.getTracks().forEach(track=>track.stop());media=null;paused=true;setPhase("paused");setError(e instanceof Error?e.message:"Microphone unavailable.");}}
   finally{starting=false;}
  }
  const hidden=()=>{if(document.hidden){paused=true;generation++;clearRecording();controller?.abort();stopSpeech();setPhase("paused");setError("Voice paused while the app is in the background.");}};
  document.addEventListener("visibilitychange",hidden);
  return()=>{alive=false;generation++;document.removeEventListener("visibilitychange",hidden);controller?.abort();clearRecording();stopSpeech();media?.getTracks().forEach(t=>t.stop());void ctx?.close().catch(()=>{});};
 },[language,voice]);
 useEffect(()=>{if(insufficient&&!freeMessages)actions.current.exhaust();},[insufficient,freeMessages]);
 const status=phase==="ready"?"Ready":phase==="connecting"?"Connecting microphone…":phase==="listening"?"Listening…":phase==="thinking"?"Thinking…":phase==="speaking"?"Speaking…":phase==="muted"?"Microphone muted":"Paused";
 return <section className="klin-live-call" role="dialog" aria-modal="true" aria-label="Klinie Face Call">
  <header><strong>Klinie Face Call</strong><small>{freeMessages?"Free preview messages":"0.7 Gems per answered message"}</small></header>
  <div className="klin-live-center">
   <KlinFaceScene mouth={mouth} mood={phase==="thinking"?"think":phase==="speaking"?"proud":"idle"}/>
   <h2 aria-live="polite">{status}</h2>
   {last&&<p className="klin-live-transcript" aria-live="polite">{last}</p>}
   {error&&<p role="alert" className="klin-live-error">{error}</p>}
   {phase==="ready"&&<button className="klin-live-resume" onClick={()=>actions.current.start()}>Start microphone</button>}
   {phase==="paused"&&<button className="klin-live-resume" onClick={()=>actions.current.resume()}>Resume</button>}
   <CallProjectActivity/>
  </div>
  <footer>
   <button className="klin-live-control" disabled={phase==="ready"||phase==="connecting"||insufficient} onClick={()=>{setMuted(!muted);actions.current.mute(!muted)}} aria-label={muted?"Unmute":"Mute"}>{muted?<MicOff/>:<Mic/>}<span>{muted?"Unmute":"Mute"}</span></button>
   <button className="klin-live-control" disabled={insufficient||(phase!=="speaking"&&phase!=="thinking")} onClick={()=>actions.current.interrupt()} aria-label="Interrupt reply"><Square/><span>Interrupt</span></button>
   <button className="klin-live-control klin-live-end" onClick={()=>{onInterrupt();onEnd();}} aria-label="End voice call"><PhoneOff/><span>End</span></button>
  </footer>
  <small className="klin-live-note">Camera preview stays on this device. Microphone audio is sent for transcription and voice turns are saved in chat.</small>
 </section>;
}
