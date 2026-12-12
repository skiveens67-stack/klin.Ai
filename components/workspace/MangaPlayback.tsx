"use client";
import {useEffect,useRef,useState} from "react";
import {mangaVoiceStyle,mangaPageDelay,type MangaLine} from "@/lib/manga-voice";
type Props={pageKey:string;language:"ja"|"en-US";lines:readonly MangaLine[];onNext:()=>void;hasNext:boolean;disabled?:boolean;anchor:string};
export default function MangaPlayback({pageKey,language,lines,onNext,hasNext,disabled=false,anchor}:Props){
 const [supported,setSupported]=useState(false),[reading,setReading]=useState(false),[scroll,setScroll]=useState(false),[speed,setSpeed]=useState(1),[seconds,setSeconds]=useState(8),[status,setStatus]=useState(""),[voiceCount,setVoiceCount]=useState(0);
 const session=useRef(0),timer=useRef<number|null>(null),utterance=useRef<SpeechSynthesisUtterance|null>(null),latest=useRef({onNext,hasNext,scroll,reading,disabled});
 useEffect(()=>{latest.current={onNext,hasNext,scroll,reading,disabled};},[onNext,hasNext,scroll,reading,disabled]);
 useEffect(()=>{const ok=typeof window!=="undefined"&&"speechSynthesis" in window&&"SpeechSynthesisUtterance" in window;setSupported(ok);if(!ok)return;const update=()=>setVoiceCount(window.speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase().startsWith(language==="ja"?"ja":"en")).length);update();window.speechSynthesis.addEventListener("voiceschanged",update);return()=>window.speechSynthesis.removeEventListener("voiceschanged",update);},[language]);
 function clear(){session.current++;if(timer.current!==null){window.clearTimeout(timer.current);timer.current=null;}if(utterance.current&&"speechSynthesis" in window){utterance.current.onend=null;utterance.current.onerror=null;window.speechSynthesis.cancel();utterance.current=null;}}
 function stop(){clear();setReading(false);setScroll(false);setStatus("Stopped.");}
 useEffect(()=>{const hide=()=>{if(document.hidden){clear();setReading(false);setScroll(false);setStatus("Playback stopped when reader left the foreground.");}};document.addEventListener("visibilitychange",hide);return()=>{document.removeEventListener("visibilitychange",hide);clear();};},[]);
 useEffect(()=>{
  clear();const run=session.current;
  if(disabled){setReading(false);setScroll(false);return;}
  if(!reading&&!scroll)return;
  if(scroll)document.getElementById(anchor)?.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
  const finish=()=>{if(session.current!==run)return;const now=latest.current;if(now.scroll&&now.hasNext&&!now.disabled){timer.current=window.setTimeout(()=>{if(session.current===run&&!latest.current.disabled)latest.current.onNext();},reading?700:mangaPageDelay(seconds));}else{setReading(false);setScroll(false);setStatus(now.hasNext?"Page finished.":"End of story.");}};
  if(!reading){setStatus("Automatic page scrolling.");finish();return clear;}
  if(!supported){setReading(false);setStatus("Read-aloud is unavailable on this device.");return clear;}
  const voices=window.speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase().startsWith(language==="ja"?"ja":"en")).sort((a,b)=>a.voiceURI.localeCompare(b.voiceURI));
  const speak=(index:number)=>{if(session.current!==run)return;const line=lines[index];if(!line){finish();return;}const style=mangaVoiceStyle(line.speaker,line.mood,speed),u=new SpeechSynthesisUtterance(line.text);u.lang=language==="ja"?"ja-JP":"en-US";u.pitch=style.pitch;u.rate=style.rate;const voice=voices[style.slot%voices.length];if(voice)u.voice=voice;utterance.current=u;setStatus(line.speaker+" · "+line.mood);u.onend=()=>{if(session.current===run){utterance.current=null;speak(index+1);}};u.onerror=()=>{if(session.current===run){clear();setReading(false);setScroll(false);setStatus("Speech unavailable or interrupted. Start again to resume.");}};window.speechSynthesis.speak(u);};
  if(!lines.length){setStatus("Silent page.");timer.current=window.setTimeout(finish,1200);}else speak(0);
  return clear;
 // A changed page, language, or playback setting invalidates the previous sequence.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[pageKey,language,reading,scroll,supported,speed,seconds,disabled,anchor]);
 return <div className="klin-guide-panel" aria-label="Manga playback controls" style={{position:"sticky",top:0,zIndex:2}}><div className="klin-guide-actions"><button type="button" className={reading?"klin-guide-primary":"klin-guide-secondary"} disabled={disabled||!supported} aria-pressed={reading} onClick={()=>{setReading(v=>!v);setStatus("");}}>{reading?"Auto read on":"Auto read"}</button><button type="button" className={scroll?"klin-guide-primary":"klin-guide-secondary"} disabled={disabled} aria-pressed={scroll} onClick={()=>{setScroll(v=>!v);setStatus("");}}>{scroll?"Auto scroll on":"Auto scroll"}</button><button type="button" className="klin-guide-secondary" disabled={disabled||(!reading&&!scroll)} onClick={stop}>Stop</button></div><label>Voice speed <select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={.75}>0.75×</option><option value={1}>1×</option><option value={1.25}>1.25×</option><option value={1.5}>1.5×</option></select></label> <label>Silent scroll interval <select value={seconds} onChange={e=>setSeconds(Number(e.target.value))}><option value={5}>5 sec</option><option value={8}>8 sec</option><option value={15}>15 sec</option><option value={30}>30 sec</option></select></label><p role="status" aria-live="polite">{status||"Read aloud, scroll independently, or enable both to advance after speech."}</p><small>{supported?voiceCount+" matching device voices; different pitch and pacing approximate character emotions. Voice availability varies.":"Device speech synthesis unavailable; manual reading and timed scrolling remain available."}</small></div>;
}
