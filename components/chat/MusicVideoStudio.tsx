"use client";

import Link from "next/link";
import {useCallback, useEffect, useRef, useState} from "react";
import {exportMusicVideo, MUSIC_VIDEO_SECONDS, recordingMime, type MusicVideoStyle, type MusicVideoVisual} from "@/lib/klin-music-video";

const photoSlots = ["Front photo", "Left side photo", "Right side photo", "Back photo"] as const;
const accept = "image/jpeg,image/png,image/webp,video/mp4,video/webm";

async function loadVisual(file: File, signal: AbortSignal): Promise<MusicVideoVisual> {
  const video = /^video\/(mp4|webm)$/.test(file.type);
  if (!file.size || file.size > (video ? 24 : 6) * 1024 * 1024 || (!video && !/^image\/(jpeg|png|webp)$/.test(file.type))) {
    throw Error("Choose JPEG, PNG or WebP photos up to 6 MB, or MP4 and WebM clips up to 24 MB.");
  }
  const objectUrl = URL.createObjectURL(file);
  const element = video ? document.createElement("video") : new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        element.onerror = null;
        if (element instanceof HTMLVideoElement) element.onloadeddata = null;
        else element.onload = null;
      };
      const cancel = () => { finish(); reject(new DOMException("Cancelled", "AbortError")); };
      const error = () => { finish(); reject(Error("One selected file could not be read.")); };
      const loaded = () => { finish(); resolve(); };
      const timer = setTimeout(error, 6000);
      if (signal.aborted) { cancel(); return; }
      signal.addEventListener("abort", cancel, { once: true });
      element.onerror = error;
      if (element instanceof HTMLVideoElement) {
        element.loop = true;
        element.muted = true;
        element.playsInline = true;
        element.preload = "auto";
        element.onloadeddata = loaded;
      } else element.onload = loaded;
      element.src = objectUrl;
    });
    const width = element instanceof HTMLVideoElement ? element.videoWidth : element.naturalWidth;
    const height = element instanceof HTMLVideoElement ? element.videoHeight : element.naturalHeight;
    if (!width || !height || width * height > 20_000_000) throw Error("Choose a smaller photo or video frame.");
    if (element instanceof HTMLVideoElement && (!Number.isFinite(element.duration) || element.duration > 60)) throw Error("Choose dance clips under one minute.");
    return element;
  } catch (error) {
    element.removeAttribute("src");
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

export default function MusicVideoStudio() {
  const [photos, setPhotos] = useState<Record<string, File>>({});
  const [extra, setExtra] = useState<File[]>([]);
  const [consent, setConsent] = useState(false);
  const [style, setStyle] = useState<MusicVideoStyle>("pop");
  const [duration, setDuration] = useState<number>(8);
  const [recording, setRecording] = useState(false);
  const [voice, setVoice] = useState<Blob | null>(null);
  const [voiceUrl, setVoiceUrl] = useState("");
  const [output, setOutput] = useState<{ url: string; suffix: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [validOutput, setValidOutput] = useState(false);
  const render = useRef<AbortController | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const encoder = useRef<MediaRecorder | null>(null);
  const micTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const micAttempt = useRef(0);
  const mounted = useRef(false);

  const stopRecording=useCallback((discard: boolean) => {
    if (discard) ++micAttempt.current;
    if (micTimer.current) clearTimeout(micTimer.current);
    if (encoder.current?.state === "recording") encoder.current.stop();
    mic.current?.getTracks().forEach(track => track.stop());
    mic.current = null;
    encoder.current = null;
    if (mounted.current) setRecording(false);
  }, []);

  useEffect(() => {
    mounted.current = true;
    const suspend = () => { if (document.hidden) { render.current?.abort(); stopRecording(true); } };
    document.addEventListener("visibilitychange", suspend);
    return () => { mounted.current = false; render.current?.abort(); stopRecording(true); document.removeEventListener("visibilitychange", suspend); };
  }, [stopRecording]);
  useEffect(() => {
    const url = voice ? URL.createObjectURL(voice) : "";
    setVoiceUrl(url);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [voice]);
  useEffect(() => () => { if (output) URL.revokeObjectURL(output.url); }, [output]);
  useEffect(() => {
    if (!output || validOutput) return;
    const limit=setTimeout(()=>{setOutput(null);setProgress(null);setMessage("Playback validation timed out. Try exporting again.")},8000);
    return ()=>clearTimeout(limit);
  }, [output,validOutput]);

  async function record() {
    if (!consent || render.current || recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setMessage("Microphone recording is unavailable in this browser."); return; }
    const attempt = ++micAttempt.current;
    setMessage("");
    setRecording(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (attempt !== micAttempt.current || !mounted.current || document.hidden) { stream.getTracks().forEach(track => track.stop()); return; }
      mic.current = stream;
      const mimeType = recordingMime(["audio/webm;codecs=opus", "audio/mp4", "audio/webm"]);
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      encoder.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => { if (micAttempt.current === attempt) { stopRecording(true); setMessage("Your recording was interrupted. Try again."); } };
      recorder.onstop = () => {
        if (!mounted.current || micAttempt.current !== attempt) return;
        const take = new Blob(chunks, { type: recorder.mimeType });
        if (take.size) setVoice(take);
        else setMessage("The microphone recording was empty. Try again.");
      };
      recorder.start(250);
      micTimer.current = setTimeout(() => stopRecording(false), 20000);
    } catch {
      if (attempt === micAttempt.current && mounted.current) { stopRecording(true); setMessage("Microphone unavailable. Check permission and try again."); }
    }
  }

  async function create() {
    if (render.current || recording || !consent) return;
    if (typeof AudioContext === "undefined") { setMessage("Audio mixing is unavailable in this browser."); return; }
    const controller = new AbortController();
    render.current = controller;
    setMessage(""); setOutput(null); setValidOutput(false); setProgress(0);
    const visuals: MusicVideoVisual[] = [];
    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      const audio=context;
      const resumeTimeout=AbortSignal.timeout(3000);
      const ready=AbortSignal.any([controller.signal,resumeTimeout]);
      await new Promise<void>((resolve,reject)=>{
        const stop=()=>reject(Error("Audio could not start. Check the device output and try again."));
        ready.addEventListener("abort",stop,{once:true});
        audio.resume().then(resolve,reject).finally(()=>ready.removeEventListener("abort",stop));
      });
      controller.signal.throwIfAborted();
      const files = [...photoSlots.flatMap(slot => photos[slot] ? [photos[slot]] : []), ...extra];
      for (const file of files) visuals.push(await loadVisual(file, controller.signal));
      const video = await exportMusicVideo({ context, visuals, voice, duration, style, bpm: style === "pop" ? 115 : 128,
        signal: controller.signal, onProgress: setProgress });
      if (!mounted.current || controller.signal.aborted) return;
      setProgress(99);
      setOutput({ url: URL.createObjectURL(video), suffix: video.type.startsWith("video/mp4") ? "mp4" : "webm" });
    } catch (error) {
      if (mounted.current) {
        setProgress(null);
        setMessage(controller.signal.aborted ? "Export cancelled." : error instanceof Error && error.name === "Error" ? error.message : "The video could not be exported in this browser.");
      }
    } finally {
      await context?.close().catch(() => {});
      for (const visual of visuals) {
        URL.revokeObjectURL(visual.src);
        visual.removeAttribute("src");
      }
      if (render.current === controller) render.current = null;
    }
  }

  const exporting = progress !== null && progress < 100;
  return <main style={{maxWidth:680,margin:"0 auto",padding:"16px 16px 32px",display:"grid",gap:14}}>
    <Link href="/chat">Back to chat</Link>
    <h1>Music video studio</h1>
    <p>Mix a locally composed beat, your own recording, and photos or dance clips. Files stay on this device until you choose to share the download.</p>
    <label><input type="checkbox" checked={consent} disabled={recording||exporting} onChange={e=>setConsent(e.target.checked)}/> I have permission to use every person’s photos and footage, and any voice recording is my own.</label>
    <fieldset disabled={recording||exporting} style={{display:"grid",gap:8,minWidth:0}}>
      <legend>Photos and clips</legend>
      {photoSlots.map(slot=><label key={slot} style={{display:"grid",gap:4}}>{slot} <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
        const file=e.target.files?.[0];
        setPhotos(current=>{const next={...current};if(file)next[slot]=file;else delete next[slot];return next});
      }}/></label>)}
      <label style={{display:"grid",gap:4}}>More performers’ photos or dance clips (up to four) <input type="file" accept={accept} multiple onChange={e=>{
        const files=Array.from(e.target.files??[]);
        if(files.length>4){e.target.value="";setExtra([]);setMessage("Choose up to four additional files.");return}setExtra(files);
      }}/></label>
      <small>Photos get beat-timed framing. Upload dance clips for real dancing footage. With no files, the video uses original animated figures.</small>
    </fieldset>
    <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:8}}>
      <button type="button" disabled={!consent||exporting} onClick={()=>recording?stopRecording(!encoder.current):void record()}>{recording?"Stop voice recording":"Record my voice"}</button>
      {voiceUrl&&<><audio controls src={voiceUrl} aria-label="Your recorded vocal track"/><button type="button" disabled={recording||exporting} onClick={()=>setVoice(null)}>Remove recording</button></>}
    </div>
    <fieldset disabled={recording||exporting} style={{display:"flex",flexWrap:"wrap",gap:12}}>
      <legend>Soundtrack</legend>
      <label>Style <select value={style} onChange={e=>setStyle(e.target.value==="electronic"?"electronic":"pop")}><option value="pop">Pop</option><option value="electronic">Electronic</option></select></label>
      <label>Length <select value={duration} onChange={e=>setDuration(Number(e.target.value))}>{MUSIC_VIDEO_SECONDS.map(seconds=><option key={seconds} value={seconds}>{seconds} seconds</option>)}</select></label>
    </fieldset>
    <div style={{display:"flex",gap:8}}><button type="button" disabled={!consent||recording||exporting} onClick={()=>void create()}>Create music video</button>
      {exporting&&!output&&<button type="button" onClick={()=>render.current?.abort()}>Cancel export</button>}</div>
    {progress!==null&&<label style={{display:"grid",gap:4}}>{progress===100?"Video ready":`Rendering video · ${progress}%`} <progress value={progress} max={100}/></label>}
    {message&&<p role="alert">{message}</p>}
    {output&&<><video controls playsInline preload="auto" src={output.url} aria-label="Your music video" style={{width:"100%"}} onLoadedData={()=>{setValidOutput(true);setProgress(100)}} onError={()=>{setOutput(null);setProgress(null);setMessage("The exported file failed playback validation.")}}/>
      {validOutput&&<a href={output.url} download={`klin-music-video.${output.suffix}`}>Download music video</a>}</>}
  </main>;
}
