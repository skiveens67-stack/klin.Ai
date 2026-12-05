"use client";
import {useEffect,useState} from "react";
import LocalDesignStudio from "./LocalDesignStudio";
type Job={id:string;kind:"image"|"video";state:string;cost:number;url?:string|null};
export default function MediaCreator(){
 const [jobs,setJobs]=useState<Job[]>([]),[notice,setNotice]=useState("");
 async function load(){try{const r=await fetch("/api/creative/generate",{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);setJobs(d.jobs??[]);setNotice("")}catch(e){setNotice(e instanceof Error?e.message:"Unable to load creations.")}}
 useEffect(()=>{void load()},[]);
 return <><LocalDesignStudio/><section className="module-card"><h2>AI creations library</h2><p>Describe the image or video you want directly in Klinie chat. No upload is required. Finished creations appear here and in the original conversation.</p><a href="/chat">Open chat</a> · <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT image tool</a> · <a href="https://www.canva.com/" target="_blank" rel="noopener noreferrer">Canva editor</a> · <a href="https://grok.com/" target="_blank" rel="noopener noreferrer">Grok video and coding tools</a><p>External tools open separately and use their own account limits. To edit a saved image in Klin, ask in its original chat (for example, “Turn it blue”).</p><button type="button" className="module-refresh" onClick={()=>void load()}>Refresh creations</button>{notice&&<p role="status">{notice}</p>}{jobs.map(j=><div key={j.id} className="module-record"><p>{j.kind} · {j.state} · {j.cost} Gems</p>{j.state==="ready"&&j.url&&(j.kind==="image"?<img src={j.url} alt="Generated image" loading="lazy" style={{maxWidth:"100%",borderRadius:12}}/>:<video src={j.url} controls playsInline preload="metadata" style={{maxWidth:"100%"}}/>)}{j.url&&<a href={j.url} target="_blank" rel="noopener noreferrer">Open or download</a>}</div>)}</section></>
}
