"use client";
import {useEffect,useState} from "react";
export default function AccountAvatar({fallback="K"}:{fallback?:string}){
 const [media,setMedia]=useState<{url:string;mime_type:string}|null>(null);
 useEffect(()=>{let active=true;fetch("/api/account/profile-media",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(active&&d?.media?.status==="approved"&&d.media.url)setMedia(d.media)}).catch(()=>{});return()=>{active=false}},[]);
 const [reduce,setReduce]=useState(true);
 useEffect(()=>{const q=window.matchMedia("(prefers-reduced-motion: reduce)");const change=()=>setReduce(q.matches);change();q.addEventListener("change",change);return()=>q.removeEventListener("change",change)},[]);
 if(!media)return <span>{fallback.slice(0,1).toUpperCase()}</span>;
 return media.mime_type.startsWith("video/")?<video className="klin-avatar-media" src={media.url} autoPlay={!reduce} loop={!reduce} muted playsInline preload="metadata" aria-label="Moving profile picture" onError={()=>setMedia(null)}/>:<img className="klin-avatar-media" src={media.url} alt="Profile picture" onError={()=>setMedia(null)}/>;
}
