"use client";
import {useEffect,useRef,useState} from "react";
import {voicePlainText} from "@/lib/klin-voice-text";
import {Mic,MicOff,PhoneOff,Square} from "lucide-react";
import KlinFaceStage from "./KlinFaceStage";
import {faceCommand,type FaceCommand} from "@/lib/klin-face-call";
type Props={language:string;voice:string;freeMessages?:boolean;onTurn:(text:string)=>Promise<string|null>;onView:(file:File,signal:AbortSignal)=>Promise<string|null>;onEnd:()=>void;};
type Phase="connecting"|"listening"|"thinking"|"speaking"|"muted"|"paused";
export default function KlinVoiceCall({language,voice,freeMessages=false,onTurn,onView,onEnd}:Props){
 const [phase,setPhase]=useState<Phase>("connecting"),[error,setError]=useState(""),[last,setLast]=useState(""),[muted,setMuted]=useState(false);
 const turn=useRef(onTurn);turn.current=onTurn;const view=useRef(onView);view.current=onView;
 const [command,setCommand]=useState<{name:FaceCommand;id:number}|null>(null);
 const actions=useRef<{mute:(v:boolean)=>void;interrupt:()=>void;resume:()=>void;show:(file:File)=>Promise<void>}>({mute:()=>{},interrupt:()=>{},resume:()=>{},show:async()=>{throw Error("Call not ready")}});
 useEffect(()=>{
  let alive=true,paused=false,busy=false,generation=0;let media:MediaStream|null=null,ctx:AudioContext|null=null,recorder:MediaRecorder|null=null,player:HTMLAudioElement|null=null,objectUrl="",timer=0,levelTimer=0,timeout=0;let controller:AbortController|null=null;let audioSource:MediaStreamAudioSourceNode|null=null;let finishSpeech:(()=>void)|null=null;
  function clearRecording(){audioSource?.disconnect();audioSource=null;window.clearInterval(levelTimer);window.clearTimeout(timer);levelTimer=0;timer=0;if(recorder&&recorder.state!=="inactive"){recorder.onstop=null;recorder.stop()}recorder=null;if(media)media.getAudioTracks().forEach(t=>t.enabled=false);}
  function stopSpeech(){window.clearTimeout(timeout);if(player){player.pause();player.src="";player=null;}if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl="";}if(typeof speechSynthesis!=="undefined")speechSynthesis.cancel();finishSpeech?.();finishSpeech=null;}
  async function speak(text:string,epoch:number){
   if(!alive||paused||epoch!==generation)return;
   setPhase("speaking");
   if(voice!=="device"){
    try{
     const response=await fetch("/api/voice/speak",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:text.slice(0,5000),voice}),signal:controller?.signal});
     if(response.ok){const blob=await response.blob();if(!alive||paused||epoch!==generation)return;objectUrl=URL.createObjectURL(blob);player=document.createElement("audio");player.src=objectUrl;player.muted=false;player.volume=1;await new Promise<void>((resolve,reject)=>{finishSpeech=resolve;player!.onended=()=>resolve();player!.onerror=()=>reject(Error("Audio playback failed"));timeout=window.setTimeout(()=>reject(Error("Speech playback timed out")),60000);player!.play().catch(reject)});stopSpeech();return;}
    }catch{stopSpeech();}
   }
   if(!alive||paused||epoch!==generation)return;
   if(typeof speechSynthesis==="undefined")throw Error("Voice playback is unavailable on this device.");
   await new Promise<void>((resolve,reject)=>{finishSpeech=resolve;const u=new SpeechSynthesisUtterance(text.slice(0,5000));u.lang=language==="auto"?(/[¿¡ñáéíóú]/i.test(text)?"es":"en"):language;const v=speechSynthesis.getVoices().find(x=>x.lang.toLowerCase().startsWith(u.lang.toLowerCase()));if(v)u.voice=v;u.onend=()=>resolve();u.onerror=e=>{if(e.error==="interrupted"||e.error==="canceled")resolve();else reject(Error("Device voice unavailable."))};timeout=window.setTimeout(()=>reject(Error("Device speech timed out")),60000);speechSynthesis.resume();speechSynthesis.speak(u)});
   stopSpeech();
  }
  async function handleAudio(blob:Blob,epoch:number){
   if(!alive||paused||epoch!==generation)return;
   busy=true;setPhase("thinking");controller=new AbortController();
   try{
    if(blob.size>4*1024*1024)throw Error("Voice recording is too large.");
    const form=new FormData();form.append("audio",blob,"voice."+ (blob.type.includes("mp4")?"mp4":"webm"));form.append("language",language);
    const res=await fetch("/api/voice/transcribe",{method:"POST",credentials:"same-origin",body:form,signal:controller.signal});const data=await res.json() as {transcript?:string;error?:string};
    if(!alive||paused||epoch!==generation)return;
    if(!res.ok){if(res.status===422){return;}throw Error(data.error||"Voice recognition failed.");}
    const text=data.transcript?.trim();if(!text)return;setLast(text);const local=faceCommand(text);if(local)setCommand({name:local,id:Date.now()});const reply=local?(local==="hands"?"Choose rock, paper or scissors on the screen.":local==="hide"?"I am hiding in the virtual room. Try to find me.":"Okay, I changed my virtual view."):await turn.current(text);
    if(!alive||paused||epoch!==generation)return;
    if(!reply){paused=true;setPhase("paused");setError("No reply received. Check chat or your Gem balance, then resume.");return;}
    const spoken=voicePlainText(reply);setLast(spoken||"Reply received.");if(spoken)await speak(spoken,epoch);
   }catch(e){if(alive&&!paused&&epoch===generation){paused=true;setPhase("paused");setError(e instanceof Error?e.message:"Voice processing failed. Tap Resume to retry.");}}
   finally{busy=false;controller=null;if(alive&&!paused)listen();}
  }
  function listen(){
   if(!alive||paused||busy||!media||!ctx)return;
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
   async show(file){if(!alive||paused||busy||!media)throw Error("Wait until Klin is listening.");clearRecording();const epoch=++generation;busy=true;setPhase("thinking");controller=new AbortController();try{const result=await view.current(file,controller.signal);if(!alive||paused||epoch!==generation)return;if(!result)throw Error("No visual reply received. Try again.");const spoken=voicePlainText(result);setLast(spoken||"Picture shared.");if(spoken)await speak(spoken,epoch)}finally{busy=false;controller=null;if(alive&&!paused)listen()}},
   mute(v){paused=v;generation++;if(v){clearRecording();controller?.abort();stopSpeech();setPhase("muted");}else if(!busy){setError("");listen();}else{setPhase("thinking");}},
   interrupt(){if(busy){generation++;controller?.abort();stopSpeech();paused=true;setPhase("paused");setError("Reply interrupted. Tap Resume to speak.");}},
   resume(){if(!alive||busy||!media||!ctx){setError("End the call and try again if microphone access failed.");return;}paused=false;setMuted(false);setError("");void ctx.resume().then(()=>listen()).catch(()=>setError("Could not resume microphone."));}
  };
  async function start(){try{if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"||typeof AudioContext==="undefined")throw Error("Voice calls require a supported browser.");media=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});if(!alive){media.getTracks().forEach(t=>t.stop());return;}media.getAudioTracks().forEach(t=>t.enabled=false);ctx=new AudioContext();await ctx.resume();if(!alive)return;listen();}catch(e){if(alive){paused=true;setPhase("paused");setError("Sorry, I’m having trouble right now. Try again later.");}}}
  const hidden=()=>{if(document.hidden){paused=true;generation++;clearRecording();controller?.abort();stopSpeech();setPhase("paused");setError("Voice paused while the app is in the background.");}};
  document.addEventListener("visibilitychange",hidden);void start();
  return()=>{alive=false;generation++;document.removeEventListener("visibilitychange",hidden);controller?.abort();clearRecording();stopSpeech();media?.getTracks().forEach(t=>t.stop());void ctx?.close().catch(()=>{});};
 },[language,voice]);
 const status=phase==="connecting"?"Connecting microphone…":phase==="listening"?"Listening…":phase==="thinking"?"Thinking…":phase==="speaking"?"Speaking…":phase==="muted"?"Microphone muted":"Paused";
 return <section className="klin-live-call" role="dialog" aria-modal="true" aria-label="Klin Face Call"><header><strong>Klin Face Call</strong><small>{freeMessages?"Free preview messages":"0.7 Gems per answered message"}</small></header><div className="klin-live-center"><KlinFaceStage phase={phase} command={command} onShare={file=>actions.current.show(file)}/><h2 aria-live="polite">{status}</h2><p className="klin-live-transcript" aria-live="polite">{last||"Talk naturally, turn on your camera, or ask Klin to play a game."}</p>{error&&<p role="alert" className="klin-live-error">{error}</p>}{phase==="paused"&&<button className="klin-live-resume" onClick={()=>actions.current.resume()}>Resume</button>}</div><footer><button className="klin-live-control" onClick={()=>{setMuted(!muted);actions.current.mute(!muted)}} aria-label={muted?"Unmute":"Mute"}>{muted?<MicOff/>:<Mic/>}<span>{muted?"Unmute":"Mute"}</span></button><button className="klin-live-control" disabled={phase!=="speaking"&&phase!=="thinking"} onClick={()=>actions.current.interrupt()} aria-label="Interrupt reply"><Square/><span>Interrupt</span></button><button className="klin-live-control klin-live-end" onClick={onEnd} aria-label="End face call"><PhoneOff/><span>End</span></button></footer><small className="klin-live-note">Camera preview stays on your device. Only pictures you choose to share are sent to Klin. Voice turns are saved in chat.</small></section>
}
