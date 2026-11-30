"use client";
import {useEffect,useState,useCallback} from "react";
import {ImagePlus} from "lucide-react";
type Media={status:string;mime_type:string;reason?:string|null;url?:string|null};
export default function ProfileMediaEditor(){
 const [media,setMedia]=useState<Media|null>(null),[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState(""),[duration,setDuration]=useState<number|null>(null);
 const load=useCallback(async()=>{try{const r=await fetch("/api/account/profile-media",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error);setMedia(d.media);}catch(e){setError(e instanceof Error?e.message:"Unable to load profile media.");}},[]);
 useEffect(()=>{void load()},[load]);
 useEffect(()=>{if(!file){setPreview("");return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url)},[file]);
 const video=file?.type.startsWith("video/")===true;
 async function upload(){if(!file||busy)return;setError("");setNotice("");if(file.size>3*1024*1024){setError("Choose a file no larger than 3 MB.");return;}if(video&&(duration===null||!Number.isFinite(duration)||duration>10||duration<=0)){setError("Choose a playable video that lasts 10 seconds or less.");return;}setBusy(true);try{const r=await fetch("/api/account/profile-media",{method:"POST",headers:{"Content-Type":file.type},body:file});const d=await r.json();if(!r.ok)throw new Error(d.error);setNotice(d.message);setFile(null);await load();}catch(e){setError(e instanceof Error?e.message:"Upload failed.");}finally{setBusy(false);}}
 async function remove(){setBusy(true);setError("");try{const r=await fetch("/api/account/profile-media",{method:"DELETE"});const d=await r.json();if(!r.ok)throw new Error(d.error);setNotice(d.message);await load();}catch(e){setError(e instanceof Error?e.message:"Could not remove.");}finally{setBusy(false);}}
 return <section className="klin-guide-panel" id="profile-picture"><h2><ImagePlus size={18}/> Profile picture or moving avatar</h2><p>Upload an image or a short muted video. New uploads are private until approved by Klin Moderators. Explicit nudity is not allowed.</p>
 {media&&<p>Current submission: <strong>{media.status}</strong>{media.reason?" — "+media.reason:""}</p>}
 {media?.status==="approved"&&media.url&&(media.mime_type.startsWith("video/")?<video className="klin-profile-preview" src={media.url} muted loop playsInline controls/>:<img className="klin-profile-preview" src={media.url} alt="Approved profile picture"/>)}
 <label className="klin-guide-form">Choose a file (3 MB maximum; videos up to 10 seconds)<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={e=>{setDuration(null);setFile(e.target.files?.[0]??null);setError("");}}/></label>
 {preview&&(video?<video key={preview} className="klin-profile-preview" src={preview} muted playsInline controls onLoadedMetadata={e=>setDuration(e.currentTarget.duration)}/>:<img className="klin-profile-preview" src={preview} alt="Private local preview"/>)}
 {error&&<p role="alert" className="klin-guide-alert">{error}</p>}{notice&&<p role="status" className="klin-guide-success">{notice}</p>}
 <div className="klin-guide-actions"><button className="klin-guide-primary" disabled={!file||busy||(video&&(duration===null||duration>10))} onClick={()=>void upload()}>Submit for review</button><button className="klin-guide-secondary" disabled={busy} onClick={()=>void load()}>Refresh status</button>{media&&media.status!=="withdrawn"&&<button className="klin-guide-secondary" disabled={busy} onClick={()=>void remove()}>Remove profile media</button>}</div></section>
}
