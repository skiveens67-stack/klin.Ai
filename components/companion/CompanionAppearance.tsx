"use client";

import {createContext, useContext, useEffect, useState, type ReactNode} from "react";

export const companionLooks = {
  classic: { name:"Classic steel", shell:"#9abbd6", trim:"#557ca5", edge:"#ceddeb", joint:"#385575" },
  graphite: { name:"Graphite metal", shell:"#8395a4", trim:"#465269", edge:"#afbdc9", joint:"#354052" },
  ivory: { name:"Ivory ceramic", shell:"#dfd9cf", trim:"#7c8b94", edge:"#f3eee4", joint:"#586773" },
  copper: { name:"Brushed copper", shell:"#d19876", trim:"#8b6255", edge:"#e4b39a", joint:"#514a50" },
} as const;
type Look = keyof typeof companionLooks;
type Looks = { robot:Look; dog:Look };
const defaults:Looks={robot:"classic",dog:"classic"};
const Appearance=createContext({looks:defaults,choose:(character:keyof Looks,look:Look)=>{void character;void look;}});
const validLook=(look:unknown):look is Look=>typeof look==="string"&&Object.hasOwn(companionLooks,look);

export function CompanionAppearance({accountId,children}:{accountId:string;children:ReactNode}) {
 const [looks,setLooks]=useState(defaults);
 const storageKey="klin-companion-looks-v1:"+accountId;
 useEffect(()=>{
  try{
   const saved=JSON.parse(localStorage.getItem(storageKey)??"null");
   if(saved&&validLook(saved.robot)&&validLook(saved.dog))setLooks({robot:saved.robot,dog:saved.dog});
  }catch{/* Device storage can be unavailable. */}
 },[storageKey]);
 function choose(character:keyof Looks,look:Look){
  const next={...looks,[character]:look};
  setLooks(next);
  try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{/* Device storage can be unavailable. */}
 }
 return <Appearance.Provider value={{looks,choose}}>{children}</Appearance.Provider>;
}

export function useCompanionAppearance(){return useContext(Appearance);}

export function CompanionAppearanceFields(){
 const {looks,choose}=useCompanionAppearance();
 const options=Object.entries(companionLooks).map(([id,{name}])=><option key={id} value={id}>{name}</option>);
 return <>
  <label>Klinie appearance<select value={looks.robot} onChange={e=>{if(validLook(e.target.value))choose("robot",e.target.value)}}>{options}</select></label>
  <label>Dog appearance<select value={looks.dog} onChange={e=>{if(validLook(e.target.value))choose("dog",e.target.value)}}>{options}</select></label>
 </>;
}
