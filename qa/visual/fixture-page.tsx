"use client";
import {useEffect,useState} from "react";
import KlinAnimationGallery from "@/components/testing/KlinAnimationGallery";
import KlinFaceStage from "@/components/chat/KlinFaceStage";
import {CompanionDock} from "@/components/chat/ChatCreation";
import {drawLocalQaFrame} from "@/components/companion/CompanionMesh";

function LocalVisualFixture(){
 const [world,setWorld]=useState(false);
 const [second,setSecond]=useState(false);
 const accountId=second?"22222222-2222-4222-8222-222222222222":"11111111-1111-4111-8111-111111111111";
 useEffect(()=>{Object.assign(window,{drawLocalQaFrame});},[]);
 return <main style={{maxWidth:620,margin:"0 auto",padding:12}}>
  <button type="button" onClick={()=>setWorld(!world)}>{world?"Show animation gallery":"Show Face Call stage"}</button>
  {world?<><button type="button" onClick={()=>setSecond(!second)}>{second?"Switch to account A":"Switch to account B"}</button><KlinFaceStage key={accountId} accountId={accountId} phase="listening" command={null} onShare={async()=>{throw Error("Local visual fixture does not send camera images");}}/></>:<><div className="klin-companion-header"><div className="klin-companion-label">Klinie &amp; companion</div><div className="klin-companion-dock-fit"><CompanionDock/></div></div><KlinAnimationGallery/></>}
 </main>;
}

export default function FixtureRoute(){
 return process.env.NODE_ENV==="development"?<LocalVisualFixture/>:null;
}
