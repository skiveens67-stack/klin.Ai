"use client";
import {useState} from "react";
import Link from "next/link";
type Panel={setting:string;direction:string;dialogue:string};
type Chapter={number:number;title:string;rating:"16+"|"18+";summary:string;panels:Panel[]};
function Cover(){return <svg viewBox="0 0 360 480" role="img" aria-label="Original Blue Demon concept cover: a dark silhouette with blue smoke horns" style={{display:"block",width:"100%",maxWidth:240,height:"auto",border:"1px solid #546578"}}>
 <rect width="360" height="480" fill="#10151d"/><circle cx="180" cy="240" r="134" fill="#173a58"/>
 <g stroke="#54baf4" strokeWidth="7" fill="none" strokeLinecap="round"><path d="M123 220Q75 165 115 119Q94 173 150 189"/><path d="M237 220Q285 165 245 119Q266 173 210 189"/><path d="M75 374Q24 323 74 264M288 374Q336 323 287 264" opacity=".6"/></g>
 <path d="M72 440Q80 330 140 318L145 287Q105 255 123 199L148 177L179 184L210 174L236 203Q255 255 215 287L220 318Q280 330 290 440Z" fill="#070a10" stroke="#303c50" strokeWidth="3"/>
 <path d="M135 232L168 242L144 248ZM225 232L192 242L216 248Z" fill="#8dd8ff"/>
 <text x="180" y="55" textAnchor="middle" fontSize="40" fontWeight="900" fill="#9fdfff" fontFamily="sans-serif">BLUE</text><text x="180" y="100" textAnchor="middle" fontSize="42" fontWeight="900" fill="#f3f4f8" fontFamily="sans-serif">DEMON</text>
 <text x="180" y="462" textAnchor="middle" fill="#b8c7d8" fontSize="12" letterSpacing="3">KLIN ORIGINAL MANGA</text>
 </svg>}
export default function BlueDemonReader({chapters}:{chapters:Chapter[]}){
 const [selected,setSelected]=useState(1),[panel,setPanel]=useState(0);
 const current=chapters.find(c=>c.number===selected)??chapters[0];
 const locked=!current.panels.length;
 function open(n:number){setSelected(n);setPanel(0)}
 return <main className="klin-guide-page">
 <header className="klin-guide-panel" style={{display:"flex",gap:24,flexWrap:"wrap",alignItems:"center"}}><Cover/><div style={{flex:"1 1 220px"}}><small>KLIN ORIGINALS · MANGA</small><h1>Blue Demon</h1><p>Kaito moves to Korea with his siblings after their father&apos;s death. A night of kindness and terror awakens a power sealed in his bloodline for ten thousand years.</p><p><strong>Mature supernatural action · 18+ series</strong></p><p>Five chapters per weekly batch, after release approval. Private manuscript preview only.</p><Link className="klin-guide-secondary" href="/tv">Back to Klin TV</Link></div></header>
 <h2>Opening arc · Chapters 1–5</h2><div className="klin-shop-grid">{chapters.map(c=><article className="klin-guide-panel" key={c.number}><small>Chapter {c.number} · {c.rating}</small><h3>{c.title}</h3><p>{c.summary}</p><button className="klin-guide-secondary" aria-pressed={selected===c.number} onClick={()=>open(c.number)}>{c.panels.length?"Read storyboard":"View locked chapter"}</button></article>)}</div>
 <section className="klin-guide-panel"><h2>Chapter {current.number}: {current.title}</h2>{locked?<div role="status"><p>Adult chapter locked. Secure age verification and reviewed manga artwork are required before publication. This preview cannot unlock adult content.</p></div>:<>
 <div style={{background:"#f8f7f3",color:"#111827",padding:16,border:"3px solid #111827",borderRadius:6,minHeight:225}}><small>Storyboard · Panel {panel+1} / {current.panels.length} · {current.panels[panel].setting}</small><div style={{margin:"12px 0",border:"1px dashed #6b7280",padding:16,minHeight:90}}><strong>Panel direction</strong><p>{current.panels[panel].direction}</p></div><div style={{background:"#fff",border:"2px solid #111827",borderRadius:20,padding:12}}><p aria-live="polite">{current.panels[panel].dialogue}</p></div></div>
 <div className="klin-guide-actions"><button className="klin-guide-secondary" disabled={panel===0} onClick={()=>setPanel(p=>p-1)}>Previous panel</button><button className="klin-guide-primary" disabled={panel>=current.panels.length-1} onClick={()=>setPanel(p=>p+1)}>Next panel</button><button className="klin-guide-secondary" disabled={selected===5} onClick={()=>open(selected+1)}>Next chapter</button></div>
 </>}</section><p>Original concept cover and scripted panel directions, not a finished illustrated manga. No public launch date or automatic publication is enabled.</p></main>;
}
