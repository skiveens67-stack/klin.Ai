"use client";
import {useEffect,useState} from "react";
import LocalDesignStudio from "./LocalDesignStudio";
import SimpleSection from "@/components/ui/SimpleSection";
type Job={id:string;kind:"image"|"video";state:string;cost:number;url?:string|null};
export default function MediaCreator(){
 const [jobs,setJobs]=useState<Job[]>([]),[notice,setNotice]=useState("");
 async function load(){try{const r=await fetch("/api/creative/generate",{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);setJobs(d.jobs??[]);setNotice("")}catch(e){setNotice(e instanceof Error?e.message:"Unable to load creations.")}}
 useEffect(()=>{void load()},[]);
 return <><section className="module-card"><h2>Make an AI picture or video</h2><p>Tell Klin what you want in chat. Your finished creations will appear here.</p><a className="klin-inside-primary" href="/chat">Create in chat</a><p>To change a picture, ask in its original chat, like “Turn it blue”.</p></section><SimpleSection title="Design a picture for free"><LocalDesignStudio/></SimpleSection><SimpleSection title="My AI creations"><section className="module-card"><button type="button" className="module-refresh" onClick={()=>void load()}>Refresh creations</button>{notice&&<p role="status">{notice}</p>}{jobs.map(j=><div key={j.id} className="module-record"><p>{j.kind} · {j.state} · {j.cost} Gems</p>{j.state==="ready"&&j.url&&(j.kind==="image"?<img src={j.url} alt="Generated image" loading="lazy" style={{maxWidth:"100%",borderRadius:12}}/>:<video src={j.url} controls playsInline preload="metadata" style={{maxWidth:"100%"}}/>)}{j.url&&<a href={j.url} target="_blank" rel="noopener noreferrer">Open or download</a>}</div>)}</section></SimpleSection></>
}
