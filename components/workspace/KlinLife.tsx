"use client";
import {useEffect,useState} from "react";
import {EPISODES,ALL_EPISODES,MONTHLY_SEASONS,canPlayPreview,previewScenes,type Mode} from "@/lib/klin-life";
import Link from "next/link";
export default function KlinLife(){
 const [mode,setMode]=useState<Mode>("regular"),[id,setId]=useState(1),[step,setStep]=useState(0),[playing,setPlaying]=useState(false);
 const [season,setSeason]=useState("pilot");
 const activeSeason=MONTHLY_SEASONS.find(s=>s.month===season);
 const visibleEpisodes=activeSeason?.episodes??EPISODES;
 const episode=ALL_EPISODES.find(e=>e.id===id)!;
 const scenes=previewScenes(episode,mode),allowed=canPlayPreview(episode,mode);
 useEffect(()=>{if(!playing||!allowed||step>=scenes.length-1)return;const timer=window.setTimeout(()=>setStep(s=>s+1),4000);return()=>window.clearTimeout(timer)},[playing,allowed,step,scenes.length]);
 function choose(next:number){setId(next);setStep(0);setPlaying(false)}
 function change(next:Mode){setMode(next);setStep(0);setPlaying(false)}
 const ended=step>=scenes.length-1;
 return <main className="klin-guide-page">
 <header className="klin-tv-hero"><div><small>KLIN ORIGINALS</small><h1>Klin Life</h1><p>Comedy, friendship and everyday adventures in Klin's city.</p><p>Eight episodes per monthly batch, with regular and educational editions. Private script preview; calendar dates are proposed, not public releases.</p><Link className="klin-guide-secondary" href="/tv">Back to Klin TV</Link></div></header>
 <nav className="klin-guide-tabs" aria-label="Episode mode"><button type="button" aria-pressed={mode==="regular"} className={mode==="regular"?"active":""} onClick={()=>change("regular")}>Regular episodes</button><button type="button" aria-pressed={mode==="educational"} className={mode==="educational"?"active":""} onClick={()=>change("educational")}>Educational episodes</button></nav>
 <label>Monthly season <select value={season} onChange={e=>{const next=e.target.value;setSeason(next);choose(MONTHLY_SEASONS.find(s=>s.month===next)?.episodes[0].id??1)}}><option value="pilot">Pilot · eight episodes</option>{MONTHLY_SEASONS.map(s=><option key={s.month} value={s.month}>{s.month} · {s.arc}</option>)}</select></label>
 <section className="klin-guide-panel"><h2>{mode==="educational"?episode.lesson:episode.title}</h2><p>{mode==="educational"?"All ages · clean educational edition":episode.rating==="18+"?"18+ · identity verification required":episode.rating==="13+"?"13+ suggested · mild language":"All ages"}</p>
 {!allowed?<div role="status"><h3>Adult episode locked</h3><p>This episode cannot play. A trusted age-verification service and reviewed media must be connected before adult playback. No identity document uploads are accepted in this preview.</p></div>:<>
 <div style={{background:"linear-gradient(145deg,#172d46,#304b57)",color:"#fff",borderRadius:20,padding:24,minHeight:250,display:"grid",placeItems:"center",textAlign:"center"}}>
 <small>{episode.location} · Scripted animated preview · Scene {step+1}/{scenes.length}</small>
 <div aria-hidden="true" style={{display:"flex",gap:30,alignItems:"center",fontSize:64}}>{episode.cast.map((name,i)=><div key={name} style={{transform:playing&&!ended&&((step+i)%2===0)?"translateY(-7px)":"none",transition:"transform 400ms"}}><span>{name==="Dog"?"🐶":"🤖"}</span><div style={{fontSize:16}}>{name}</div></div>)}</div>
 <p aria-live="polite" style={{fontSize:20,maxWidth:540}}>{scenes[step]}</p></div>
 <div className="klin-guide-actions"><button className="klin-guide-primary" onClick={()=>{if(ended){setStep(0);setPlaying(true)}else setPlaying(p=>!p)}}>{ended?"Replay":playing?"Pause":"Play"}</button><button className="klin-guide-secondary" disabled={step===0} onClick={()=>setStep(s=>s-1)}>Previous scene</button><button className="klin-guide-secondary" disabled={ended} onClick={()=>setStep(s=>s+1)}>Next scene</button></div>
 {mode==="educational"&&ended&&<p><strong>Takeaway:</strong> {episode.takeaway}</p>}</>}
 </section><h2>{activeSeason?.arc??"Pilot season"} · 8 episodes</h2><div className="klin-shop-grid">{visibleEpisodes.map(e=><article className="klin-guide-panel" key={e.id}><small>Episode {e.id} · {mode==="educational"?"All ages":e.rating}</small>{activeSeason&&<p><small>Planned date: {activeSeason.episodes.find(x=>x.id===e.id)?.plannedReleaseAt.slice(0,10)} · Not published</small></p>}<h3>{mode==="educational"?e.lesson:e.title}</h3><p>{mode==="educational"?e.takeaway:e.synopsis}</p><button className="klin-guide-secondary" aria-pressed={id===e.id} onClick={()=>choose(e.id)}>{mode==="regular"&&e.rating==="18+"?"View locked episode":"Open episode"}</button></article>)}</div>
 <p>Original pilot and monthly scripts with simple scene animation, not rendered television episodes. No mature media, identity documents, recurring publication or payment is enabled.</p></main>
}
