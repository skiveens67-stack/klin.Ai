"use client";
import {useState} from "react";
import Link from "next/link";
import KlinFeatureIcon from "@/components/home/KlinFeatureIcon";
import {Search,ArrowRight,ChevronDown} from "lucide-react";
import {toolGroups as groups} from "@/lib/klin-tool-directory";
const quickPaths=["/builder","/creative-studio","/projects","/games","/family","/rewards"];
export default function CleanWork(){
 const [query,setQuery]=useState("");const search=query.trim().toLowerCase();
 const quick=quickPaths.map(href=>groups.flatMap(g=>g.items).find(i=>i.href===href)!);
 const visible=groups.map(g=>({...g,items:g.items.filter(i=>!search||(i.name+" "+i.desc+" "+g.name).toLowerCase().includes(search))})).filter(g=>g.items.length);
 function tool({name,href,icon:Icon,desc}:typeof quick[number]){return <Link className="klin-simple-tool" href={href} key={href}><KlinFeatureIcon href={href} fallback={Icon}/><span><strong>{name}</strong><small>{desc}</small></span><ArrowRight size={18} aria-hidden="true"/></Link>}
 return <main className="klin-clean-work klin-simple-work"><div className="klin-clean-work-heading"><h1>What do you want to do?</h1><p>Make something, play, or explore Klin.</p></div><label className="klin-clean-search"><Search size={20} aria-hidden="true"/><input aria-label="Find a tool" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find something…"/></label>
 {!search&&<section className="klin-simple-main" aria-label="Popular tools"><h2>Start here</h2><div className="klin-simple-grid">{quick.map(tool)}</div></section>}
 <section className="klin-simple-more" aria-label={search?"Search results":"More tools"}><h2>{search?"Search results":"More things to do"}</h2>{!visible.length&&<p>No matches. Try a different word.</p>}{visible.map(g=>search?<section key={g.name}><h3>{g.name}</h3><div className="klin-simple-grid">{g.items.map(tool)}</div></section>:<details key={g.name}><summary>{g.name}<ChevronDown size={20} aria-hidden="true"/></summary><div className="klin-simple-grid">{g.items.map(tool)}</div></details>)}</section>
 <p className="klin-simple-help">Need help finding something? <Link href="/support">Get help</Link>.</p></main>
}
