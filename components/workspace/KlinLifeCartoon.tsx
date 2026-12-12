"use client";
import {useId} from "react";
import type {Episode} from "@/lib/klin-life";

const colors:Record<string,string>={Klin:"#64c5f4",Lily:"#bd92e5",Max:"#f2a650",Ivy:"#7ed5a9",Nora:"#eb8db7",Dad:"#7599cb",Mom:"#d7a0c9",Rex:"#e7bc6b",Dog:"#c78a53"};

function Scenery({location}:{location:string}){
 const indoor=["Apartment","Family home","Cafe","College","Museum","Theater"].includes(location);
 return indoor?<g>
 <rect width="720" height="405" fill={location==="Theater"?"#ead0ee":"#f8e7c7"}/>
 <path d="M0 292H720V405H0Z" fill="#bd9b86"/>
 <path d="M0 292H720M0 333H720M0 370H720M180 292L118 405M540 292L602 405" stroke="#96776a" strokeWidth="3"/>
 {location==="Theater"?<g><path d="M0 0H720V70Q360 115 0 70Z" fill="#ae4b79"/><path d="M0 0H85L65 292H0M720 0H635L655 292H720" fill="#a13d6e"/><ellipse cx="360" cy="298" rx="205" ry="46" fill="#e5c7af"/></g>:<g><rect x="52" y="44" width="182" height="144" rx="12" fill="#fff9ee" stroke="#715f70" strokeWidth="5"/><rect x="65" y="57" width="156" height="118" rx="5" fill="#a4dff7"/><path d="M143 57V175M65 116H221" stroke="#fff9ee" strokeWidth="8"/><circle cx="94" cy="83" r="16" fill="#ffe086"/><path d="M65 164L117 108L161 161L202 128L221 160V175H65Z" fill="#84c59e"/></g>}
 {location==="Cafe"?<g><rect x="450" y="128" width="245" height="120" rx="12" fill="#e1b17e" stroke="#765c69" strokeWidth="4"/><rect x="431" y="120" width="279" height="22" rx="9" fill="#8d635e"/>{[480,540,600].map(x=><g key={x}><rect x={x} y="91" width="27" height="26" rx="6" fill="#fff5dc"/><path d={"M"+(x+27)+" 96q15 0 0 14"} stroke="#fff5dc" fill="none" strokeWidth="5"/></g>)}</g>:location==="College"||location==="Museum"?<g><rect x="440" y="50" width="224" height="146" rx="8" fill={location==="College"?"#54897f":"#e1ca98"} stroke="#6e6171" strokeWidth="6"/><path d="M463 85H630M463 108H582M463 139H611" stroke="#fff4da" strokeWidth="7" strokeLinecap="round"/><rect x="478" y="203" width="165" height="16" rx="7" fill="#8b7369"/></g>:location!=="Theater"?<g><rect x="469" y="185" width="200" height="90" rx="24" fill="#96b8d9" stroke="#6b7598" strokeWidth="4"/><rect x="453" y="218" width="232" height="64" rx="18" fill="#acc9e3" stroke="#6b7598" strokeWidth="4"/><rect x="483" y="197" width="67" height="40" rx="10" fill="#f4bc7f"/><rect x="574" y="197" width="67" height="40" rx="10" fill="#dcb2da"/></g>:null}
 </g>:<g>
 <rect width="720" height="405" fill="#bce8f6"/><circle cx="600" cy="73" r="43" fill="#ffdf79"/>
 <g fill="#fff9ee"><ellipse cx="120" cy="75" rx="56" ry="20"/><ellipse cx="145" cy="63" rx="35" ry="25"/><ellipse cx="380" cy="107" rx="65" ry="23"/><ellipse cx="348" cy="94" rx="30" ry="25"/></g>
 {location==="Park"?<g><path d="M0 244Q160 130 335 239T720 201V405H0Z" fill="#9acb8e"/><path d="M280 250Q420 245 530 405H125Z" fill="#e2cf9c"/>{[72,640].map(x=><g key={x}><rect x={x-8} y="165" width="18" height="102" rx="6" fill="#a47c61"/><circle cx={x} cy="138" r="60" fill="#72b78c" stroke="#528d76" strokeWidth="4"/><circle cx={x-27} cy="156" r="37" fill="#8acb98"/></g>)}</g>:<g>{[24,116,216,454,568,652].map((x,i)=><g key={x}><rect x={x} y={142-i%3*28} width={75} height={146+i%3*28} rx="6" fill={["#dfac93","#9bbacf","#e8c08f"][i%3]} stroke="#8a8ca0" strokeWidth="3"/>{[0,1,2].map(j=><rect key={j} x={x+17} y={164-i%3*28+j*35} width="38" height="22" rx="3" fill="#f6efd3"/>)}</g>)}<rect y="286" width="720" height="119" fill="#9ba9ae"/><path d="M0 332H720" stroke="#f8e7b8" strokeWidth="5" strokeDasharray="35 24"/></g>}
 </g>;
}
function Character({name,x,speaking,step,playing}:{name:string;x:number;speaking:boolean;step:number;playing:boolean}){
 const color=colors[name]??"#a6c8e7",pose=speaking&&playing?-5:0;
 return <g transform={"translate("+x+" "+(260+pose)+")"} style={{transition:"transform 280ms ease-out"}}>
 <ellipse cx="0" cy="98" rx="64" ry="13" fill="#445467" opacity=".22"/>
 {name==="Dog"?<g stroke="#59414c" strokeWidth="5" strokeLinejoin="round">
 <path d="M-45 56Q-75 42-71 10" fill="none" stroke={color} strokeWidth="17" strokeLinecap="round"/>
 <ellipse cy="54" rx="49" ry="32" fill={color}/><rect x="-33" y="69" width="19" height="24" rx="8" fill={color}/><rect x="17" y="69" width="19" height="24" rx="8" fill={color}/>
 <ellipse cx="9" cy="-1" rx="43" ry="39" fill="#e7ba85"/><ellipse cx="-27" cy="1" rx="14" ry="30" fill="#9c6447"/><ellipse cx="45" cy="1" rx="14" ry="30" fill="#9c6447"/><ellipse cx="16" cy="15" rx="22" ry="14" fill="#fff0cf"/><circle cx="-4" cy="-8" r="5" fill="#33313d" stroke="none"/><circle cx="24" cy="-8" r="5" fill="#33313d" stroke="none"/><ellipse cx="13" cy="9" rx="8" ry="5" fill="#33313d" stroke="none"/><path d="M8 20q9 8 18 0" fill="none" strokeWidth="3"/><path d="M-24 36Q8 45 41 34" stroke="#6d84ca" strokeWidth="9" fill="none"/><circle cx="10" cy="43" r="7" fill="#f9d264" strokeWidth="2"/>
 </g>:<g stroke="#48506b" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
 <rect x="-43" y="12" width="86" height="70" rx="27" fill={color}/><rect x="-34" y="72" width="24" height="25" rx="10" fill={color}/><rect x="10" y="72" width="24" height="25" rx="10" fill={color}/>
 <path d={speaking?"M-40 26Q-77 22-73 -8":"M-40 26Q-65 43-58 58"} fill="none" stroke={color} strokeWidth="18"/><path d={speaking?"M40 27Q72 13 73 -9":"M40 27Q64 43 58 58"} fill="none" stroke={color} strokeWidth="18"/>
 <circle cx="-21" cy="-65" r="7" fill="#ffdb76"/><path d="M-21 -58V-41M21 -58V-41" strokeWidth="4"/><circle cx="21" cy="-65" r="7" fill="#ffdb76"/>
 <rect x="-58" y="-47" width="116" height="82" rx="34" fill={color}/><rect x="-47" y="-36" width="94" height="58" rx="23" fill="#fff8e7" strokeWidth="3"/>
 <ellipse cx="-19" cy="-12" rx="6" ry={playing&&step%5===4?2:9} fill="#34374b" stroke="none"/><ellipse cx="19" cy="-12" rx="6" ry={playing&&step%5===4?2:9} fill="#34374b" stroke="none"/>
 <ellipse cx="-32" cy="3" rx="8" ry="4" fill="#efa9a2" stroke="none"/><ellipse cx="32" cy="3" rx="8" ry="4" fill="#efa9a2" stroke="none"/>
 {speaking?<ellipse cy="7" rx="8" ry="6" fill="#584d63" stroke="none"/>:<path d="M-9 5Q0 14 9 5" fill="none" strokeWidth="3"/>}
 <rect x="-15" y="42" width="30" height="20" rx="7" fill="#fff6df" strokeWidth="2"/><path d="M-5 48L4 54L-5 59Z" fill={color} stroke="none"/>
 </g>}
 </g>;
}

export default function KlinLifeCartoon({episode,dialogue,step,playing,sceneCount}:{episode:Episode;dialogue:string;step:number;playing:boolean;sceneCount:number}){
 const id=useId(),speaker=dialogue.split(":")[0],line=dialogue.includes(":")?dialogue.slice(dialogue.indexOf(":")+1).trim():dialogue;
 return <div style={{border:"3px solid #4e536e",borderRadius:22,overflow:"hidden",background:"#fff8e9",color:"#2f354c"}}>
 <svg viewBox="0 0 720 405" role="img" aria-labelledby={id} style={{display:"block",width:"100%",height:"auto"}}>
 <title id={id}>Cartoon scene in {episode.location}, featuring {episode.cast.join(" and ")}</title>
 <Scenery location={episode.location}/>
 {episode.cast.map((name,i)=><Character key={name} name={name} x={episode.cast.length===1?360:245+i*230} speaking={name===speaker} step={step} playing={playing}/>)}
 <rect x="16" y="16" width="188" height="32" rx="15" fill="#fff8e9" stroke="#4e536e" strokeWidth="2"/><text x="110" y="37" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#33394f">KLIN LIFE • {episode.location}</text>
 </svg>
 <div style={{padding:"14px 18px 18px",borderTop:"2px solid #4e536e",minHeight:104}}><small style={{fontWeight:700,color:"#58647c"}}>{speaker} · Scene {step+1}/{sceneCount}</small><p aria-live="polite" style={{margin:"6px 0 0",fontSize:"clamp(16px,3vw,21px)",fontWeight:600,lineHeight:1.4}}>{line}</p></div>
 </div>;
}
