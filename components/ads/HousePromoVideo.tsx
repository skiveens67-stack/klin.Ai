"use client";
import {useEffect,useRef,useState} from "react";
type Promo={title:string;lines:[string,string,string];accent:string;symbol:string};
const promos:Record<string,Promo>={
 "klin-images":{title:"Create images",lines:["Describe your idea","Watch it become artwork","Save your finished creation"],accent:"#7ed8ff",symbol:"art"},
 "klin-video":{title:"Create short videos",lines:["Write a scene","Check creation availability","Watch and download your clip"],accent:"#d8adff",symbol:"video"},
 "klin-rewards":{title:"Earn Gems",lines:["Complete daily quests","Claim eligible milestones","Use Gems for creations"],accent:"#7bd9ff",symbol:"gem"},
 "klin-avatar":{title:"Make it yours",lines:["Customize your avatar","Discover 240 starter styles","Draw your own shirt"],accent:"#bb9bff",symbol:"avatar"},
 "klin-games":{title:"Play with friends",lines:["Bring your own avatar","Explore the playground","Invite friends with a code"],accent:"#6be0bc",symbol:"game"},
 "klin-ads":{title:"Promote on Klin",lines:["Build a campaign draft","Add pictures, text and video","Choose your duration"],accent:"#ffbd81",symbol:"ads"},
 "klin-social":{title:"Klin Social",lines:["Discover creator projects","Share useful feedback","Improve your creations"],accent:"#85d7ff",symbol:"people"},
 "klin-work":{title:"Plan your next project",lines:["Explore project ideas","Prepare a work estimate","Build with a plan"],accent:"#e4b6ff",symbol:"work"},
 "klin-shop":{title:"Explore Klin Shop",lines:["Discover creator listings","Find apps, games and websites","Browse approved projects"],accent:"#ffdc90",symbol:"shop"}
};
function art(g:CanvasRenderingContext2D,s:string,x:number,y:number,a:string){
 g.save();g.translate(x,y);g.strokeStyle=a;g.fillStyle=a;g.lineWidth=6;g.lineCap="round";g.lineJoin="round";
 const rect=(x:number,y:number,w:number,h:number,r=10)=>{g.beginPath();g.roundRect(x,y,w,h,r);g.stroke()};
 const line=(x:number,y:number,X:number,Y:number)=>{g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()};
 const circle=(x:number,y:number,r:number)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke()};
 switch(s){
 case "gem":g.beginPath();g.moveTo(-48,-15);g.lineTo(-28,-42);g.lineTo(28,-42);g.lineTo(48,-15);g.lineTo(0,52);g.closePath();g.stroke();line(-48,-15,48,-15);line(-28,-42,0,52);line(28,-42,0,52);break;
 case "video":rect(-48,-36,96,72);g.beginPath();g.moveTo(-13,-20);g.lineTo(24,0);g.lineTo(-13,20);g.closePath();g.fill();break;
 case "art":rect(-49,-41,98,82);circle(21,-17,8);g.beginPath();g.moveTo(-42,28);g.lineTo(-18,-6);g.lineTo(3,18);g.lineTo(20,3);g.lineTo(43,28);g.stroke();break;
 case "avatar":circle(0,-29,19);rect(-23,-6,46,45,12);line(-23,5,-42,26);line(23,5,42,26);line(-12,39,-12,55);line(12,39,12,55);break;
 case "game":rect(-52,-27,104,58,22);line(-36,2,-14,2);line(-25,-9,-25,13);circle(19,-6,4);circle(34,8,4);break;
 case "ads":g.beginPath();g.moveTo(-48,-14);g.lineTo(35,-42);g.lineTo(35,34);g.lineTo(-48,9);g.closePath();g.stroke();line(-25,13,-13,45);line(47,-19,57,-29);line(47,13,58,23);break;
 case "people":circle(-23,-18,17);circle(25,-18,17);rect(-45,5,44,36);rect(3,5,44,36);break;
 case "shop":rect(-42,-14,84,56);line(-49,-14,-34,-40);line(-34,-40,34,-40);line(34,-40,49,-14);rect(-13,10,26,32,2);break;
 default:rect(-47,-37,94,74);line(-27,-12,27,-12);line(-27,5,15,5);line(-27,22,24,22);break;
 }g.restore()
}
export default function HousePromoVideo({id,paused=false}:{id:string;paused?:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null),video=useRef<HTMLVideoElement>(null);const pause=useRef(paused);const [playing,setPlaying]=useState(false);
 useEffect(()=>{pause.current=paused},[paused]);
 useEffect(()=>{const el=canvas.current,g=el?.getContext("2d");if(!el||!g)return;const p=promos[id]||promos["klin-work"];let active=true,frame=0,stream:MediaStream|null=null,last=0,time=0,drawn=-1;setPlaying(false);
 const reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 const tick=(now:number)=>{if(!active)return;const dt=last?Math.min(100,now-last):0;last=now;if(!pause.current&&!document.hidden)time=Math.min(12000,time+dt);
 const s=Math.min(2,Math.floor(time/4000)),local=(time-s*4000)/4000,slide=reduce?1:Math.min(1,local*4),shift=(1-slide)**2*28;
 if(now-drawn>40||drawn<0){drawn=now;
 const bg=g.createLinearGradient(0,0,640,360);bg.addColorStop(0,"#0b2039");bg.addColorStop(1,"#244d71");g.fillStyle=bg;g.fillRect(0,0,640,360);
 g.globalAlpha=.22;g.fillStyle=p.accent;for(let i=0;i<7;i++){g.beginPath();g.arc(480+i*18,72+i*32+(reduce?0:Math.sin(time/1800+i)*10),20+i*5,0,Math.PI*2);g.fill()}g.globalAlpha=1;
 g.fillStyle=p.accent;g.font="700 22px system-ui";g.fillText("KLIN",34,42);g.fillStyle="#b4cce4";g.font="13px system-ui";g.fillText("FEATURE SPOTLIGHT",105,42);
 g.fillStyle="#f5fbff";g.font="700 36px system-ui";g.fillText(p.title,34,114+shift);
 g.fillStyle=p.accent;g.font="600 24px system-ui";g.fillText(p.lines[s],34,162+shift);
 g.strokeStyle="#5c84a5";g.lineWidth=1;g.beginPath();g.roundRect(370,178,230,135,18);g.stroke();g.fillStyle="#132d49";g.fill();art(g,p.symbol,485,245,p.accent);
 g.fillStyle="#b8d3e9";g.font="18px system-ui";g.fillText("Discover more on Klin",34,275);
 for(let i=0;i<3;i++){g.fillStyle=i===s?p.accent:"#51718e";g.fillRect(34+i*54,313,44,4)}
 g.fillStyle="#466582";g.fillRect(34,341,572,3);g.fillStyle=p.accent;g.fillRect(34,341,572*time/12000,3);
 }
 if(time<12000)frame=requestAnimationFrame(tick);
 };tick(performance.now());
 // Canvas is the fallback on browsers without live video-stream support.
 try{if(!reduce&&typeof el.captureStream==="function"&&video.current){stream=el.captureStream(24);video.current.srcObject=stream;void video.current.play().catch(()=>{})}}catch{}
 return()=>{active=false;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());if(video.current)video.current.srcObject=null};
 },[id]);
 return <div style={{position:"relative",aspectRatio:"16/9",overflow:"hidden",borderRadius:12,background:"#132c48"}}><canvas ref={canvas} width={640} height={360} role="img" aria-label="Twelve-second animated Klin feature presentation" style={{display:"block",width:"100%",height:"100%"}}/><video ref={video} muted autoPlay playsInline onPlaying={()=>setPlaying(true)} onError={()=>setPlaying(false)} aria-label="Klin feature motion video" style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"contain",visibility:playing?"visible":"hidden"}}/></div>
}
