"use client";
import {useEffect,useState} from "react";
import {buildLocalHtml,type LocalBuildKind,type LocalBuildColor} from "@/lib/klin-face-build";
import type {FaceCommand} from "@/lib/klin-face-call";
export default function FaceBuildStudio({kind,command}:{kind:LocalBuildKind;command:{name:FaceCommand;id:number}|null}){
 const [title,setTitle]=useState("My "+kind),[description,setDescription]=useState("Made with Klin"),[color,setColor]=useState<LocalBuildColor>("blue"),[stage,setStage]=useState(0);
 useEffect(()=>{if(stage>=3)return;const timer=window.setTimeout(()=>setStage(s=>s+1),850);return()=>window.clearTimeout(timer)},[stage]);
 useEffect(()=>{if(command&&["blue","green","purple"].includes(command.name))setColor(command.name as LocalBuildColor)},[command]);
 const html=buildLocalHtml(kind,title,description,color,stage);
 function save(){const url=URL.createObjectURL(new Blob([html],{type:"text/html"}));const a=document.createElement("a");a.href=url;a.download="klin-"+kind+".html";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <div className="klin-face-build"><p role="status">{["Preparing page","Added the title","Added the content","Local template ready"][stage]} · {stage}/3</p><iframe title="Live project preview" sandbox="allow-scripts" srcDoc={html}/><label>Name <input maxLength={80} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>Text <input maxLength={300} value={description} onChange={e=>setDescription(e.target.value)}/></label><label>Color <select value={color} onChange={e=>setColor(e.target.value as LocalBuildColor)}><option value="blue">Blue</option><option value="green">Green</option><option value="purple">Purple</option></select></label><button disabled={stage<3} onClick={save}>Save working HTML</button><small>Local starter template, not a full autonomous build. You can keep talking with the camera off.</small></div>
}
