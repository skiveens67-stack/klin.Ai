"use client";
import type {CSSProperties} from "react";
export type Appearance={skin:string;hair:string;outfit:string;style:"short"|"long"|"curly"};
export const DEFAULT_APPEARANCE:Appearance={skin:"#d9a078",hair:"#211b26",outfit:"#397cc6",style:"short"};
export function HumanAvatar({appearance=DEFAULT_APPEARANCE,action=false}:{appearance?:Appearance;action?:boolean}){
 const {skin,hair,outfit,style}=appearance;
 const shade=(color:string):CSSProperties=>({background:"linear-gradient(135deg,#ffffff36,transparent 35%,#00000045 90%),"+color,boxShadow:"inset -3px -2px 5px #0003,inset 2px 2px 4px #fff3",border:"1px solid #ffffff20",borderRadius:8});
 return <div aria-hidden="true" className="klin-human" style={{position:"relative",width:70,height:114,perspective:250,transformStyle:"preserve-3d"}}>
 <style>{`@keyframes klinHumanPour{0%,100%{transform:rotateZ(-15deg)}45%{transform:rotateZ(-66deg)}} @media(prefers-reduced-motion:reduce){.klin-human *{animation:none!important}}`}</style>
 <div style={{position:"absolute",left:20,top:0,width:30,height:32,...shade(skin),borderRadius:"42% 42% 45% 45%"}}><div style={{position:"absolute",left:-1,top:-3,width:32,height:style==="long"?24:style==="curly"?15:10,...shade(hair),borderRadius:style==="curly"?"48% 44% 55% 38%":"48% 48% 20% 20%"}}/>{[-1,1].map((s,i)=><span key={s} style={{position:"absolute",top:14,left:i?19:7,width:4,height:5,borderRadius:4,background:"#263042"}}/>)}<span style={{position:"absolute",left:11,top:23,width:8,height:4,borderBottom:"1.5px solid #653a35",borderRadius:"50%"}}/></div>
 <div style={{position:"absolute",left:23,top:31,width:24,height:7,...shade(skin)}}/><div style={{position:"absolute",left:17,top:37,width:36,height:37,...shade(outfit),borderRadius:"10px 10px 5px 5px"}}/>
 {[-1,1].map((s,i)=><div key={s} style={{position:"absolute",left:i?52:7,top:39,width:10,height:31,...shade(outfit),transformOrigin:"50% 0",animation:action&&i?"klinHumanPour 2s ease-in-out infinite":undefined}}><span style={{position:"absolute",top:22,left:0,width:10,height:12,...shade(skin)}}/></div>)}
 {[0,1].map(i=><div key={i} style={{position:"absolute",left:i?36:19,top:73,width:14,height:32,...shade("#24354d")}}><span style={{position:"absolute",left:-2,top:29,width:18,height:10,...shade("#132237")}}/></div>)}
 </div>
}
