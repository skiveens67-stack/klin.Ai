"use client";
import {useMemo,useState} from "react";
import Link from "next/link";
import {MANGA_ORIGINALS,ORIGINAL_GENRES,ORIGINAL_PAGES_PER_TITLE} from "@/lib/manga-originals";
export default function MangaOriginalCatalog(){
 const [q,setQ]=useState(""),[genre,setGenre]=useState("all");
 const filtered=useMemo(()=>MANGA_ORIGINALS.filter(s=>(genre==="all"||s.genre===genre)&&(s.title+" "+s.genre+" "+s.scenes[0]).toLowerCase().includes(q.trim().toLowerCase())),[q,genre]);
 return <section className="klin-guide-panel"><h2>100 original one-shots</h2><p>Complete short story drafts in ten genres. Each has fifteen planned illustrated pages. Artwork is not yet complete or published.</p><div className="klin-guide-toolbar"><input type="search" aria-label="Search manga titles" value={q} maxLength={120} onChange={e=>setQ(e.target.value)} placeholder="Search manga…"/><select aria-label="Manga genre" value={genre} onChange={e=>setGenre(e.target.value)}><option value="all">All genres</option>{ORIGINAL_GENRES.map(g=><option key={g}>{g}</option>)}</select></div><p role="status">{filtered.length} titles</p><div className="klin-shop-grid">{filtered.map(s=><article key={s.slug} className="klin-guide-panel"><small>{s.genre} · {s.age?s.age+"+ advisory":"All ages"}</small><h3>{s.title}</h3><p>{s.scenes[0]}</p><p>{ORIGINAL_PAGES_PER_TITLE} planned pages · Story draft complete</p><Link className="klin-guide-primary" href={"/manga/originals/"+s.slug}>Open story</Link></article>)}</div>{!filtered.length&&<p>No matching titles.</p>}</section>;
}
