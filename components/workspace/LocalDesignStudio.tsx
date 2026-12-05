"use client";
import {useEffect,useRef,useState} from "react";
const themes={midnight:["#10152d","#4357ad","#b7e5ff"],sunset:["#351437","#ab4d58","#ffe2a3"],forest:["#102d2d","#24675a","#cbf3cd"]} as const;
type Theme=keyof typeof themes;
export default function LocalDesignStudio(){
 const [title,setTitle]=useState("Your next idea"),[subtitle,setSubtitle]=useState("Made with Klin"),[theme,setTheme]=useState<Theme>("midnight");
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const ctx=canvas.current?.getContext("2d");if(!ctx)return;
  const [a,b,c]=themes[theme],g=ctx.createLinearGradient(0,0,1024,1024);g.addColorStop(0,a);g.addColorStop(1,b);ctx.fillStyle=g;ctx.fillRect(0,0,1024,1024);
  ctx.save();ctx.globalAlpha=.15;ctx.fillStyle=c;for(let i=0;i<6;i++){ctx.beginPath();ctx.arc(800+i*35,145+i*26,235-i*21,0,Math.PI*2);ctx.fill();}ctx.restore();
  ctx.fillStyle=c;ctx.fillRect(82,720,110,8);ctx.textBaseline="top";ctx.font="bold 72px system-ui,sans-serif";ctx.fillText(title||"Your design",82,540,860);ctx.font="32px system-ui,sans-serif";ctx.fillText(subtitle,82,645,860);
 },[title,subtitle,theme]);
 function save(){const a=document.createElement("a");a.download="klin-design.png";a.href=canvas.current?.toDataURL("image/png")??"";if(a.href)a.click();}
 return <section className="module-card"><h2>Klin Design Engine</h2><p>Make a graphic locally without an image provider or Gems. This is a template-based renderer, not a photorealistic AI model.</p><label>Title <input value={title} maxLength={60} onChange={e=>setTitle(e.target.value)}/></label><label>Subtitle <input value={subtitle} maxLength={90} onChange={e=>setSubtitle(e.target.value)}/></label><label>Theme <select value={theme} onChange={e=>setTheme(e.target.value as Theme)}>{Object.keys(themes).map(t=><option key={t} value={t}>{t}</option>)}</select></label><canvas ref={canvas} width={1024} height={1024} aria-label="Local design preview" style={{width:"100%",maxWidth:480,height:"auto",borderRadius:12,display:"block"}}/><button type="button" onClick={save}>Download PNG</button></section>;
}
