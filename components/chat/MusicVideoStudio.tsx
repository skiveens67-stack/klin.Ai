"use client";

import Link from "next/link";
import {useCallback, useEffect, useRef, useState} from "react";
import {exportMusicVideo, makeSoundtrack, musicVideoMime, soundtrackWav, MUSIC_STYLES, MUSIC_VIDEO_SECONDS, recordingMime, type MusicVideoStyle, type MusicVideoVisual} from "@/lib/klin-music-video";
import {musicVideoPreset} from "@/lib/klin-music-request";
import CompanionMesh from "@/components/companion/CompanionMesh";
import styles from "./MusicVideoStudio.module.css";

const photoSlots = ["Front photo", "Left side photo", "Right side photo", "Back photo"] as const;
const photoAccept = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";
const videoAccept = "video/mp4,video/quicktime,video/webm,video/x-m4v,.mov,.m4v";
const audioAccept = "audio/*,.m4a,.mp3,.wav,.aac,.ogg,.webm";

async function loadVisual(file: File, signal: AbortSignal): Promise<MusicVideoVisual> {
  const video = /^video\/(mp4|webm|quicktime|x-m4v)$/.test(file.type) || /\.(mp4|mov|m4v|webm)$/i.test(file.name);
  const photo = /^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
  if (!file.size || file.size > (video ? 80 : 12) * 1024 * 1024 || (!video && !photo)) {
    throw Error("Choose JPEG, PNG, WebP or HEIC photos up to 12 MB, or MOV, MP4 or WebM clips up to 80 MB.");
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
      const error = () => { finish(); reject(Error(`Could not open ${file.name}. For photos try JPEG. For dance clips try H.264 MP4.`)); };
      const loaded = () => { finish(); resolve(); };
      const timer = setTimeout(error, 10000);
      if (signal.aborted) { cancel(); return; }
      signal.addEventListener("abort", cancel, { once: true });
      element.onerror = error;
      if (element instanceof HTMLVideoElement) {
        element.loop = true;
        element.muted = true;
        element.defaultMuted = true;
        element.playsInline = true;
        element.preload = "auto";
        element.onloadeddata = loaded;
      } else element.onload = loaded;
      element.src = objectUrl;
    });
    const width = element instanceof HTMLVideoElement ? element.videoWidth : element.naturalWidth;
    const height = element instanceof HTMLVideoElement ? element.videoHeight : element.naturalHeight;
    if (!width || !height || width * height > 20_000_000) throw Error("Choose a smaller photo or video frame.");
    if (element instanceof HTMLVideoElement) {
      if (!Number.isFinite(element.duration) || element.duration > 60) throw Error("Choose dance clips under one minute.");
      return element;
    }
    const frame = document.createElement("canvas"), scale = Math.min(1,960 / Math.max(width,height));
    frame.width = Math.max(1,Math.round(width*scale));
    frame.height = Math.max(1,Math.round(height*scale));
    const frameContext = frame.getContext("2d");
    if (!frameContext) throw Error("Could not prepare a photo for the video.");
    frameContext.drawImage(element,0,0,frame.width,frame.height);
    element.removeAttribute("src");
    URL.revokeObjectURL(objectUrl);
    return frame;
  } catch (error) {
    element.removeAttribute("src");
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

export default function MusicVideoStudio({request="",onClose}:{request?:string;onClose?:()=>void}) {
  const [photos, setPhotos] = useState<Record<string, File>>({});
  const [danceClip, setDanceClip] = useState<File|null>(null);
  const [extra, setExtra] = useState<File[]>([]);
  const [consent, setConsent] = useState(false);
  const [style, setStyle] = useState<MusicVideoStyle>(()=>musicVideoPreset(request));
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState<number>(8);
  const [recording, setRecording] = useState(false);
  const [voice, setVoice] = useState<Blob | null>(null);
  const [voiceUrl, setVoiceUrl] = useState("");
  const [output, setOutput] = useState<{ url: string; suffix: string } | null>(null);
  const [songUrl, setSongUrl] = useState("");
  const [makingSong, setMakingSong] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [validOutput, setValidOutput] = useState(false);
  const [videoSupported, setVideoSupported] = useState<boolean|null>(null);
  const render = useRef<AbortController | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const encoder = useRef<MediaRecorder | null>(null);
  const micTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const micAttempt = useRef(0);
  const mounted = useRef(false);
  const dialog = useRef<HTMLDialogElement|null>(null);

  const stopRecording=useCallback((discard: boolean) => {
    if (discard) ++micAttempt.current;
    if (micTimer.current) clearTimeout(micTimer.current);
    if (encoder.current?.state === "recording") encoder.current.stop();
    mic.current?.getTracks().forEach(track => track.stop());
    mic.current = null;
    if (discard || !encoder.current) {
      encoder.current = null;
      if (mounted.current) setRecording(false);
    }
  }, []);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    setVideoSupported(Boolean(musicVideoMime()));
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
  useEffect(() => () => { if (songUrl) URL.revokeObjectURL(songUrl); }, [songUrl]);
  useEffect(() => { setSongUrl(""); },[style,duration,voice]);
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
        if (micTimer.current) clearTimeout(micTimer.current);
        stream.getTracks().forEach(track=>track.stop());
        mic.current = null;
        encoder.current = null;
        setRecording(false);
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

  async function create(videoRequested: boolean) {
    if (render.current || recording || !consent) return;
    if (typeof AudioContext === "undefined" || typeof OfflineAudioContext === "undefined") { setMessage("Audio mixing is unavailable in this browser."); return; }
    const controller = new AbortController();
    render.current = controller;
    setMessage("");
    if (videoRequested) { setOutput(null); setValidOutput(false); setProgress(0); }
    else setMakingSong(true);
    const visuals: MusicVideoVisual[] = [];
    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      const audio=context;
      await new Promise<void>((resolve,reject)=>{
        const stop=()=>reject(Error("Audio could not start. Check the device output and try again."));
        const limit=setTimeout(stop,4000);
        controller.signal.addEventListener("abort",stop,{once:true});
        audio.resume().then(resolve,reject).finally(()=>{clearTimeout(limit);controller.signal.removeEventListener("abort",stop)});
      });
      controller.signal.throwIfAborted();
      const soundtrack = await makeSoundtrack(context,duration,style,voice,controller.signal);
      if (!mounted.current || controller.signal.aborted) return;
      setSongUrl(URL.createObjectURL(soundtrackWav(soundtrack)));
      if (!videoRequested) return;
      const files = [...(danceClip ? [danceClip] : []), ...photoSlots.flatMap(slot => photos[slot] ? [photos[slot]] : []), ...extra];
      if (files.reduce((bytes,file)=>bytes+file.size,0)>160*1024*1024) throw Error("Choose up to 160 MB of footage and photos in total.");
      for (const file of files) visuals.push(await loadVisual(file, controller.signal));
      const video = await exportMusicVideo({ context, visuals, soundtrack, duration, style, title:title.trim(),
        signal: controller.signal, onProgress: setProgress });
      if (!mounted.current || controller.signal.aborted) return;
      setProgress(99);
      setOutput({ url: URL.createObjectURL(video), suffix: video.type.startsWith("video/mp4") ? "mp4" : "webm" });
    } catch (error) {
      if (mounted.current) {
        if(videoRequested)setProgress(null);
        setMessage(controller.signal.aborted ? "Export cancelled." : error instanceof Error && error.name === "Error" ? error.message : "The video could not be exported in this browser.");
      }
    } finally {
      await context?.close().catch(() => {});
      for (const visual of visuals) {
        if (visual instanceof HTMLVideoElement) {
          URL.revokeObjectURL(visual.src);
          visual.removeAttribute("src");
          visual.load();
        } else {
          visual.width=0;
          visual.height=0;
        }
      }
      if (render.current === controller) render.current = null;
      if (mounted.current) setMakingSong(false);
    }
  }

  const exporting = progress !== null && progress < 100;
  const busy = recording || exporting || makingSong;
  function rejectPlayback() {
    setOutput(null);setProgress(null);setMessage("The exported file failed playback validation.");
  }
  const studio = <section className={styles.studio}>
    <header className={styles.header}>
      <h1 id="klin-music-studio-title">Music video studio</h1>
      {onClose ? <button type="button" onClick={onClose}>Close studio</button> : <Link href="/chat">Back to chat</Link>}
    </header>
    <p>Add a video of you dancing, photos, or both. Then record vocals or let Klin compose an instrumental. Your files stay on this device.</p>
    {request&&<p className={styles.request}>Your request: {request.slice(0,320)}</p>}
    <fieldset disabled={busy}>
      <legend>Add your photos and dance footage</legend>
      <label>Your dance video <input type="file" accept={videoAccept} onChange={e=>setDanceClip(e.target.files?.[0]??null)}/></label>
      <small>Choose a dance clip from your phone. Add front, side or back photos to cut between shots. You can skip this step for animated dancers.</small>
      <div className={styles.photos}>{photoSlots.map(slot=><label key={slot}>{slot} <input type="file" accept={photoAccept} onChange={e=>{
        const file=e.target.files?.[0];
        setPhotos(current=>{const next={...current};if(file)next[slot]=file;else delete next[slot];return next});
      }}/></label>)}</div>
      <label>More performers’ photos or dance clips (up to four) <input type="file" accept={`${photoAccept},${videoAccept}`} multiple onChange={e=>{
        const files=Array.from(e.target.files??[]);
        if(files.length>4){e.target.value="";setExtra([]);setMessage("Choose up to four additional files.");return}setExtra(files);
      }}/></label>
    </fieldset>
    <fieldset disabled={exporting||makingSong}>
      <legend>Make your song</legend>
      <div className={styles.options}>
        <label>Style <select value={style} disabled={recording} onChange={e=>setStyle(e.target.value as MusicVideoStyle)}>{Object.entries(MUSIC_STYLES).map(([value,genre])=><option key={value} value={value}>{genre.label}</option>)}</select></label>
        <label>Length <select value={duration} disabled={recording} onChange={e=>setDuration(Number(e.target.value))}>{MUSIC_VIDEO_SECONDS.map(seconds=><option key={seconds} value={seconds}>{seconds} seconds</option>)}</select></label>
      </div>
      <label className={styles.consent}><input type="checkbox" checked={consent} disabled={recording} onChange={e=>setConsent(e.target.checked)}/> I have permission to use these photos and clips. Any vocals I add are my own.</label>
      <div className={styles.actions}>
        <button type="button" disabled={!consent} onClick={()=>recording?stopRecording(!encoder.current):void record()}>{recording?"Stop voice recording":"Record my voice"}</button>
        <button type="button" disabled={!consent||recording} onClick={()=>void create(false)}>Make soundtrack</button>
      </div>
      <label>Upload my vocals instead <input type="file" accept={audioAccept} disabled={!consent||recording} onChange={e=>{
        const file=e.target.files?.[0]; if(!file)return;
        if(!file.size||file.size>12*1024*1024){e.target.value="";setMessage("Choose an audio file up to 12 MB.");return;}
        setMessage("");setVoice(file);
      }}/></label>
      {voiceUrl&&<><audio controls src={voiceUrl} aria-label="Your recorded vocal track"/><button type="button" disabled={recording} onClick={()=>setVoice(null)}>Remove vocals</button></>}
    </fieldset>
    <label className={styles.title}>Video title (optional) <input type="text" value={title} maxLength={72} disabled={busy} onChange={e=>setTitle(e.target.value)}/></label>
    {videoSupported===false&&<p role="status">This browser can make the soundtrack. Open Klin in a current Safari or Chrome browser to export a video.</p>}
    <div className={styles.actions}><button type="button" className={styles.primary} disabled={!consent||busy||videoSupported!==true} onClick={()=>void create(true)}>Create music video</button>
      {(exporting&&!output||makingSong)&&<button type="button" onClick={()=>render.current?.abort()}>Cancel export</button>}</div>
    {makingSong&&<p role="status">Composing your soundtrack…</p>}
    {progress!==null&&<label className={styles.progress}>{progress===100?"Video ready · 100%":progress===99?"Checking video playback…":`Rendering video · ${progress}%`}
      {exporting&&<span className={styles.mascotTrack} aria-hidden="true"><span className={styles.mascot} style={{left:`${progress}%`}}><CompanionMesh kind="robot" motion="walk"/><span>{progress<45?"Mixing":progress<99?"Editing":"Checking"}</span></span></span>}
      <progress value={progress} max={100}/></label>}
    {message&&<p role="alert">{message}</p>}
    {songUrl&&<section className={styles.result}><h2>Your soundtrack</h2><audio controls src={songUrl} aria-label="Your finished soundtrack"/><a href={songUrl} download="klin-soundtrack.wav">Download soundtrack</a></section>}
    {output&&<><video controls playsInline preload="auto" src={output.url} aria-label="Your music video" style={{width:"100%"}} onLoadedData={({currentTarget:video})=>{
      if (video.videoWidth && video.videoHeight) {setValidOutput(true);setProgress(100);}
      else rejectPlayback();
    }} onError={rejectPlayback}/>
      {validOutput&&<a href={output.url} download={`klin-music-video.${output.suffix}`}>Download music video</a>}</>}
  </section>;
  return onClose ? <dialog ref={dialog} className={styles.dialog} aria-labelledby="klin-music-studio-title" onCancel={e=>{e.preventDefault();onClose();}}>{studio}</dialog> : studio;
}
