"use client";
import HousePromoVideo from "@/components/ads/HousePromoVideo";
import {useEffect,useState} from "react";
import Link from "next/link";
import KlinGem from "@/components/ui/KlinGem";
type Sponsor={id:string;headline:string;message:string;destination:string;company_name?:string};
const house:Record<string,{headline:string;message:string;href:string}>={
 "/social":{headline:"Grow your audience with Klin",message:"Promote your next project in Klin Ads Studio.",href:"/ads"},
 "/shop":{headline:"Get your creation noticed",message:"Create a campaign for your app, website or game.",href:"/ads"},
 "/business":{headline:"Advertise your business",message:"Build a campaign and preview your company banner.",href:"/ads"},
 "/work":{headline:"Bring your project to life",message:"Explore creative tools and promote your work.",href:"/ads"},
 "/marketplace":{headline:"Showcase your product",message:"Create a promotional campaign in Ads Studio.",href:"/ads"}
};
export default function SectionAdBanner({pathname}:{pathname:string}){
 const feature=house[pathname], [sponsor,setSponsor]=useState<Sponsor|null>(null),[dismissed,setDismissed]=useState(false),[watch,setWatch]=useState(false);
 useEffect(()=>{let alive=true;setSponsor(null);setDismissed(false);setWatch(false);if(!house[pathname])return;try{if(sessionStorage.getItem("klin-banner-dismissed") === "1"||sessionStorage.getItem("klin-banner-dismissed:"+pathname)==="1"){setDismissed(true);return}}catch{}
 void fetch("/api/promotions",{cache:"no-store",credentials:"same-origin"}).then(async r=>{if(!r.ok)return;const d=await r.json();const s=d.sponsor;if(!alive||!s||typeof s.headline!=="string"||typeof s.message!=="string"||typeof s.destination!=="string")return;try{const u=new URL(s.destination);if(u.protocol==="https:"&&!u.username&&!u.password)setSponsor(s)}catch{}}).catch(()=>{});
 return()=>{alive=false};
 },[pathname]);
 if(!feature||dismissed||!sponsor)return null;
 function dismiss(){setDismissed(true);try{sessionStorage.setItem("klin-banner-dismissed","1");sessionStorage.setItem("klin-banner-dismissed:"+pathname,"1")}catch{}}
 return <div><aside aria-label={sponsor?"Sponsored advertisement":"Klin feature promotion"} style={{display:"flex",alignItems:"center",gap:10,padding:"9px 12px",margin:"6px 10px",borderRadius:12,border:"1px solid #50759c",background:"linear-gradient(110deg,#122b47,#21496c)",color:"#ebf6ff",flexShrink:0}}>
 <KlinGem size={28}/><div style={{flex:1,minWidth:0,fontSize:12}}><small style={{display:"block",color:"#a9d4ec",fontSize:10}}>{sponsor?"Sponsored · "+(sponsor.company_name||sponsor.headline):"Klin feature · House promotion"}</small><strong style={{display:"block",overflowWrap:"anywhere"}}>{sponsor?.headline||feature.headline}</strong><span style={{display:"block",color:"#c4d8ec",overflowWrap:"anywhere"}}>{sponsor?.message||feature.message}</span></div>
 {sponsor?<a href={sponsor.destination} target="_blank" rel="noopener noreferrer sponsored" style={{fontSize:12,color:"#e2f5ff",whiteSpace:"nowrap"}}>Visit</a>:<Link href={feature.href} style={{fontSize:12,color:"#e2f5ff",whiteSpace:"nowrap"}}>Create ad</Link>}
 {!sponsor&&<button type="button" onClick={()=>setWatch(v=>!v)} aria-expanded={watch} style={{fontSize:11,whiteSpace:"nowrap"}}>{watch?"Hide video":"12s video"}</button>}
 <button type="button" aria-label="Dismiss advertisement" onClick={dismiss} style={{background:"transparent",color:"#dcecff",border:0,fontSize:20,padding:5,cursor:"pointer"}}>×</button></aside>{watch&&!sponsor&&<div style={{margin:"0 10px 8px"}}><HousePromoVideo id={pathname==="/social"?"klin-social":pathname==="/shop"||pathname==="/marketplace"?"klin-shop":pathname==="/business"?"klin-ads":"klin-work"}/></div>}</div>
}
