"use client";
import { useEffect, useRef, useState } from "react";
import { advance, nextInterval, skip } from "../../experiments/klin-shorts-feed.mjs";

type FeedState={index:number;count:number;threshold:number;ad:boolean};
const cards=[
 {title:"Your local clip",description:"Choose a video from this device. It stays on this device."},
 {title:"Drama: The missing key",description:"A fictional scene. The door is locked and a note is on the floor."},
 {title:"Creator showcase",description:"A placeholder for reviewed community creations. No public videos are loaded."},
];
export default function ShortsPreview(){
 const [state,setState]=useState<FeedState>({index:0,count:0,threshold:12,ad:false});
 const [url,setUrl]=useState("");
 const [error,setError]=useState("");
 const [choice,setChoice]=useState("");
 const start=useRef<number|null>(null);
 const last=useRef(0);
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
 const move=()=>{const now=Date.now();if(now-last.current<500)return;last.current=now;setChoice("");setState(s=>advance(s,nextInterval()));};
 const card=cards[state.index%cards.length];
 return <main style={{maxWidth:480,margin:"auto",padding:16,minHeight:"100dvh",color:"#f1f5f9",background:"#111827"}}>
 <h1>Klin Shorts</h1><p>Local preview · No publication or advertising charges</p>
 <section aria-label="Shorts feed" onTouchStart={e=>{start.current=e.touches[0]?.clientY??null}} onTouchEnd={e=>{const y=e.changedTouches[0]?.clientY;if(start.current!==null&&y!==undefined&&start.current-y>65)move();start.current=null}} onWheel={e=>{if(e.deltaY>40)move()}} style={{minHeight:420,border:"1px solid #475569",borderRadius:16,padding:20,display:"flex",flexDirection:"column",justifyContent:"center",touchAction:"pan-x"}}>
 {state.ad?<><p>Demo advertisement</p><h2>Klin creator tools</h2><p>Example promotion. No sponsor or tracking.</p><button type="button" onClick={()=>setState(s=>skip(s))}>Skip ad</button></>:<>
 <h2>{card.title}</h2><p>{card.description}</p>
 {state.index%cards.length===0&&<><label>Choose a local video <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={e=>{const f=e.target.files?.[0];if(!f)return;if(!["video/mp4","video/webm","video/quicktime"].includes(f.type)||f.size>100*1024*1024){setError("Choose a supported video under 100 MB.");return;}setError("");setUrl(URL.createObjectURL(f));}}/></label>{error&&<p role="alert">{error}</p>}{url&&<video key={url} src={url} controls playsInline preload="metadata" style={{width:"100%",maxHeight:420}}/>}</>}
 {state.index%cards.length===1&&<><p>Choose your role in the story:</p><button type="button" onClick={()=>setChoice("You read the note. It says the key is in the garden.")}>Read the note</button><button type="button" onClick={()=>setChoice("You knock. Someone answers from the other side.")}>Knock on the door</button>{choice&&<p aria-live="polite">{choice}</p>}</>}
 <p>Swipe up or use Next.</p></>}
 </section>
 <button type="button" disabled={state.ad} onClick={move} style={{marginTop:12,width:"100%",padding:12}}>Next short</button>
 <p>Preview only. Community publishing, creator rights, reporting, moderation, real ads and integration with background creation jobs are not enabled.</p>
 </main>;
}
