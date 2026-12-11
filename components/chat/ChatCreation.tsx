"use client";
import VideoCheckout from "@/components/billing/VideoCheckout";
import {companionSoundError,companionSoundReady,companionSoundEnabled,setCompanionSound,unlockCompanionSound,playKlinSound} from "@/lib/klin-companion-audio";
import HousePromoVideo from "@/components/ads/HousePromoVideo";
import {companionDogMotion,companionRobotMotion,hasLeash} from "@/lib/klin-companion-motion";
import CompanionMesh from "@/components/companion/CompanionMesh";
import {HumanAvatar,type Appearance} from "@/components/companion/HumanAvatar";
import KlinGem from "@/components/ui/KlinGem";

import {useEffect,useRef,useState} from "react";
import {creationLabel,type CreationRequest} from "@/lib/klin-creation-intent";
type Job={id:string;state:string;cost:number;url?:string|null};
type MediaStatus={videoPurchasedOnly?:boolean;purchasedGems?:number;jobs:Job[];shared:boolean;imageShared?:boolean;videoShared?:boolean;videoSeconds?:number;imageCost:number;videoCost:number;imageLimit?:number;videoLimit?:number;sharedImageLimit?:number;sharedVideoLimit?:number};


type PaintPoint={x:number;y:number};
type PaintStroke={points:PaintPoint[];width:number};
type PaintStep={from:PaintPoint;to:PaintPoint;width:number;length:number;paint:boolean};
/* Extract continuous, high-contrast contours from a downsample of the actual image.
   The full-resolution original is never changed. */
function imageContours(src:HTMLImageElement,w:number,h:number):PaintStroke[]{
 const sw=96,sh=Math.max(32,Math.round(96*h/w)),sample=document.createElement("canvas");
 sample.width=sw;sample.height=sh;
 const g=sample.getContext("2d",{willReadFrequently:true});if(!g)throw Error("No canvas context");
 g.drawImage(src,0,0,sw,sh);
 const rgba=g.getImageData(0,0,sw,sh).data,lum=new Float32Array(sw*sh),mag=new Float32Array(sw*sh);
 for(let i=0;i<lum.length;i++)lum[i]=.2126*rgba[i*4]+.7152*rgba[i*4+1]+.0722*rgba[i*4+2];
 let sum=0;
 for(let y=1;y<sh-1;y++)for(let x=1;x<sw-1;x++){
  const i=y*sw+x;
  const dx=lum[i-sw+1]+2*lum[i+1]+lum[i+sw+1]-lum[i-sw-1]-2*lum[i-1]-lum[i+sw-1];
  const dy=lum[i+sw-1]+2*lum[i+sw]+lum[i+sw+1]-lum[i-sw-1]-2*lum[i-sw]-lum[i-sw+1];
  mag[i]=Math.hypot(dx,dy);sum+=mag[i];
 }
 const threshold=Math.max(55,sum/(sw*sh)*1.65),used=new Uint8Array(sw*sh),paths:PaintStroke[]=[];
 const order=Array.from({length:mag.length},(_,i)=>i).filter(i=>mag[i]>=threshold).sort((a,b)=>mag[b]-mag[a]);
 for(const seed of order){
  if(used[seed])continue;
  const line=[seed];used[seed]=1;
  for(let direction=0;direction<2;direction++){
   if(direction)line.reverse();
   for(let n=0;n<100;n++){
    const i=line[line.length-1],x=i%sw,y=Math.floor(i/sw);
    let next=-1,best=threshold-1;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
     if(!dx&&!dy)continue;
     const nx=x+dx,ny=y+dy;if(nx<1||ny<1||nx>=sw-1||ny>=sh-1)continue;
     const j=ny*sw+nx;if(!used[j]&&mag[j]>best){best=mag[j];next=j}
    }
    if(next<0)break;used[next]=1;line.push(next);
   }
  }
  if(line.length>=4)paths.push({points:line.map(i=>({x:(i%sw+.5)*w/sw,y:(Math.floor(i/sw)+.5)*h/sh})),width:Math.max(3,w/sw*1.3)});
  if(paths.length>=52)break;
 }
 return paths.sort((a,b)=>b.points.length-a.points.length).slice(0,32);
}
function paintingSteps(paths:PaintStroke[],initial:PaintPoint):PaintStep[]{
 let last=initial;const out:PaintStep[]=[];
 const add=(p:PaintPoint,width:number,paint:boolean)=>{const length=Math.hypot(p.x-last.x,p.y-last.y);if(length>.01)out.push({from:last,to:p,width,length,paint});last=p};
 for(const stroke of paths){if(!stroke.points.length)continue;add(stroke.points[0],stroke.width,false);for(const p of stroke.points.slice(1))add(p,stroke.width,true)}
 return out;
}
function paintSweep(w:number,h:number,initial:PaintPoint):PaintStep[]{
 const paths:PaintStroke[]=[];const cols=5,rows=5,tw=w/cols,th=h/rows;
 for(let r=0;r<rows;r++)for(let k=0;k<cols;k++){
  const col=r%2?cols-1-k:k,left=col*tw,right=(col+1)*tw,top=r*th,passes=5,dy=th/passes;
  for(let j=0;j<passes;j++){const y=top+(j+.5)*dy;paths.push({width:dy*1.18,points:j%2?[{x:right,y},{x:left,y}]:[{x:left,y},{x:right,y}]})}
 }
 return paintingSteps(paths,initial);
}
// Pauses are part of the performance, not time spent waiting on the provider.
function artistProgress(f:number,pauses:number){
 const blocks=Math.max(1,pauses),v=Math.max(0,Math.min(1,f))*blocks,n=Math.floor(v);
 if(f>=1)return 1;
 return (n+Math.min(1,(v-n)/.8))/blocks;
}
// Rigid hardware is attached to a nested shoulder/elbow/wrist and hip/knee/ankle rig.
function RobotSolid({w,h,d,face="metal",children}:{w:number;h:number;d:number;face?:string;children?:React.ReactNode}){
 const faces=[
  {width:w,height:h,left:0,top:0,transform:"translateZ("+d/2+"px)"},
  {width:w,height:h,left:0,top:0,transform:"rotateY(180deg) translateZ("+d/2+"px)"},
  {width:d,height:h,left:(w-d)/2,top:0,transform:"rotateY(90deg) translateZ("+w/2+"px)"},
  {width:d,height:h,left:(w-d)/2,top:0,transform:"rotateY(-90deg) translateZ("+w/2+"px)"},
  {width:w,height:d,left:0,top:(h-d)/2,transform:"rotateX(90deg) translateZ("+h/2+"px)"},
  {width:w,height:d,left:0,top:(h-d)/2,transform:"rotateX(-90deg) translateZ("+h/2+"px)"}
 ];
 return <div style={{position:"relative",width:w,height:h,transformStyle:"preserve-3d"}}>{faces.map((style,i)=><div key={i} style={{...style,position:"absolute",border:"1px solid #acc9e0aa",borderRadius:Math.min(w,h,20)*.48,backfaceVisibility:"hidden",background:i===0&&face==="visor"?"linear-gradient(145deg,#28475e 0%,#102942 35%,#0b1e32 72%,#345773 100%)":i===0?"linear-gradient(145deg,#e1edf6 0%,#b7d0e4 25%,#89aac7 52%,#557ca5 80%,#a0bcd4 100%)":i===4?"linear-gradient(145deg,#ceddeb,#9abbd6 45%,#557ca5)":"linear-gradient(145deg,#9abbd6,#557ca5 50%,#385575)",boxShadow:"inset 1px 1px 4px #ecfaff66,inset -2px -2px 5px #28445a33",display:"grid",placeItems:"center"}}>{i===0?children:i===1&&face==="visor"?<span style={{width:22,height:12,background:"repeating-linear-gradient(0deg,#142f4a 0 2px,#7197b8 2px 4px)"}}/>:null}</div>)}</div>;
}
function RobotShell({children}:{children:React.ReactNode}){
 return <div className="klin-robot-shell">
  {[45,90,135].map(angle=><span className="klin-shell-cross" key={angle} style={{transform:`rotateY(${angle}deg) scaleX(.75)`}}/>)}
  {Array.from({length:9},(_,i)=>{
   const depth=(i-4)/4,radius=1-.28*depth*depth;
   return <span className="klin-shell-slice" key={i}
     style={{transform:`translateZ(${depth*19}px) scale(${radius})`,filter:`brightness(${.64+i*.045})`}}/>;
  })}
  <div className="klin-shell-face">{children}</div>
 </div>;
}

function RobotBearing({size,x,y}:{size:number;x:number;y:number}){
 return <span className="klin-robot-bearing" style={{left:x-size/2,top:y-size/2,width:size,height:size}} aria-hidden="true">
  <i/><i/><i/>
 </span>;
}
const ROBOT_CSS=`
.klin-robot-shell{position:absolute;inset:0}
.klin-shell-slice,.klin-shell-cross,.klin-shell-face{position:absolute;inset:0;border-radius:43% 43% 36% 36%/35% 35% 46% 46%}
.klin-shell-slice,.klin-shell-cross{background:linear-gradient(142deg,#d7edfc,#9fbdd9 48%,#35587f);box-shadow:inset 0 -5px 7px #25476566}
.klin-shell-face{display:grid;place-items:center;transform:translateZ(20px) scale(.74);background:linear-gradient(140deg,#e1edf6,#a6c4de 55%,#6289ac);border:1px solid #c4e4f7}
.klin-robot-bearing{position:absolute;pointer-events:none}
.klin-robot-bearing i{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 36% 28%,#c9ebff,#577b9c 47%,#223b55 86%)}
.klin-robot-bearing i:nth-child(2){transform:rotateY(60deg)}
.klin-robot-bearing i:nth-child(3){transform:rotateY(120deg)}
.klin-robot-scene :is(.klin-robot-arm-left,.klin-robot-arm-right,.klin-robot-elbow,.klin-robot-wrist,.klin-robot-leg,.klin-robot-knee,.klin-robot-foot){transition:transform .22s ease-out}
.klin-mouth-shape{transform-origin:19px 23px;transform:scaleY(calc(1 + var(--klin-mouth-open,0) * 3));transition:transform .07s linear}
.klin-robot-scene[data-mode="run"] :is(.klin-robot-body,.klin-robot-arm-right,.klin-robot-arm-left,.klin-robot-elbow,.klin-robot-leg,.klin-robot-knee,.klin-robot-foot){animation-duration:.63s!important}
.klin-robot-scene[data-mode="run"] :is(.klin-robot-arm-left,.klin-robot-arm-left .klin-robot-elbow,.klin-robot-leg:last-child,.klin-robot-leg:last-child .klin-robot-knee,.klin-robot-leg:last-child .klin-robot-foot){animation-delay:-.315s!important}
@keyframes klinScratch{0%,100%{transform:rotateZ(50deg) rotateX(22deg)}50%{transform:rotateZ(58deg) rotateX(32deg)}}
@keyframes klinChargeCore{0%,100%{filter:brightness(.73)}50%{filter:brightness(1.6)}}
@keyframes klinCellSwap{0%,100%{transform:translateZ(20px) scale(.74)}40%,60%{transform:translateZ(31px) translateY(7px) rotateX(24deg) scale(.74)}}
.klin-robot-scene:is([data-mode="charge"],[data-mode="battery"]) :is(.klin-robot-body,.klin-robot-leg,.klin-robot-knee,.klin-robot-foot,.klin-robot-arm-left,.klin-robot-arm-right,.klin-robot-elbow){animation:none!important}
.klin-robot-scene[data-mode="charge"] .klin-robot-core{animation:klinChargeCore 1.2s ease-in-out infinite}
.klin-robot-scene[data-mode="battery"] .klin-shell-face{animation:klinCellSwap 2.1s ease-in-out 1}
.klin-robot-scene[data-mode="battery"] .klin-robot-arm-right{transform:rotateX(36deg) rotateZ(-23deg)}
.klin-robot-scene[data-mode="battery"] .klin-robot-arm-right .klin-robot-elbow{transform:rotateX(59deg)}
.klin-robot-scene[data-mode="scratch"] .klin-robot-arm-right{animation:klinScratch .48s ease-in-out infinite!important}
.klin-robot-scene[data-mode="scratch"] .klin-robot-arm-right .klin-robot-elbow{animation:none!important;transform:rotateX(62deg)}
.klin-robot-scene[data-mode="scratch"] :is(.klin-robot-body,.klin-robot-leg,.klin-robot-knee,.klin-robot-foot,.klin-robot-arm-left,.klin-robot-arm-left .klin-robot-elbow){animation:none!important}
@media(max-width:550px),(update:slow){.klin-shell-slice:nth-child(2n),.klin-robot-bearing i:last-child{display:none}.klin-shell-slice{box-shadow:none}}
@keyframes klinStumble{0%,100%{transform:rotateZ(0)}25%{transform:rotateZ(20deg) translateY(8px)}60%{transform:rotateZ(-9deg) translateY(3px)}}
.klin-robot-scene[data-mode="trip"] .klin-robot-body{animation:klinStumble 1.2s ease-in-out 1!important}
.klin-robot-scene[data-mode="trip"] .klin-robot-arm-left{animation:none!important;transform:rotateZ(-75deg)}
.klin-robot-scene[data-mode="trip"] .klin-robot-arm-right{animation:none!important;transform:rotateZ(75deg)}
@keyframes klinCompanionSpin{from{transform:rotateY(0)}to{transform:rotateY(360deg)}}
.klin-robot-scene[data-mode="spin"] .klin-robot-body{animation:klinCompanionSpin 1.5s ease-in-out 2!important}
.klin-robot-scene[data-mode="sit"] .klin-robot-body{animation:none!important;transform:translateY(11px)}
.klin-robot-scene[data-mode="sit"] .klin-robot-leg{animation:none!important;transform:rotateX(-72deg)}
.klin-robot-scene[data-mode="sit"] .klin-robot-knee{animation:none!important;transform:rotateX(72deg)}
.klin-robot-scene[data-mode="carry"] :is(.klin-robot-arm-left,.klin-robot-arm-right){animation:none!important;transform:rotateX(58deg)!important}
.klin-robot-scene[data-mode="carry"] .klin-robot-elbow{animation:none!important;transform:rotateX(22deg)!important}
.klin-robot-scene[data-mode="carry"] .klin-robot-brush{visibility:hidden}
@keyframes klinPromoEnter{from{transform:translateY(10px);opacity:.6}to{transform:translateY(0);opacity:1}}
@media(prefers-reduced-motion:reduce){.klin-promo-motion{animation:none!important}}
.klin-robot-upper{transform-origin:54px 83px;transform-style:preserve-3d}
.klin-robot-scene .klin-robot-torso{animation:none!important;transform:none!important}
.klin-robot-scene[data-mode="walk"] .klin-robot-upper{animation:klinRobotTorso .95s ease-in-out infinite}
.klin-robot-scene[data-mode="walk"] .klin-robot-lower{animation:klinRobotHip .95s ease-in-out infinite}
.klin-robot-scene[data-mode="banner"] .klin-robot-body,.klin-robot-scene[data-mode="bannerdown"] .klin-robot-body{animation:none!important}
.klin-robot-scene:is([data-mode="banner"],[data-mode="bannerdown"]) :is(.klin-robot-arm-right,.klin-robot-arm-left,.klin-robot-elbow,.klin-robot-wrist,.klin-robot-leg,.klin-robot-knee,.klin-robot-foot){animation:none!important;transition:transform .9s ease-in-out}
.klin-robot-scene[data-mode="banner"] :is(.klin-robot-arm-right,.klin-robot-arm-left){transform:rotateX(58deg)!important}
.klin-robot-scene[data-mode="banner"] .klin-robot-elbow{transform:rotateX(14deg)!important}
.klin-robot-scene[data-mode="bannerdown"] :is(.klin-robot-arm-right,.klin-robot-arm-left){transform:rotateX(12deg)!important}
.klin-robot-scene[data-mode="bannerdown"] .klin-robot-elbow{transform:rotateX(8deg)!important}
.klin-robot-scene[data-mode="bannerdown"] .klin-robot-knee{transform:rotateX(-25deg)}
.klin-robot-scene[data-mode="bannerdown"] .klin-finger{transform:rotateX(0deg);transition:transform .5s}
@keyframes klinClothRipple{0%,100%{transform:skewY(-2deg)}50%{transform:skewY(3deg)}}
@media(prefers-reduced-motion:reduce){.klin-robot-upper,.klin-robot-lower,.klin-cloth-ripple{animation:none!important}}
@keyframes klinFlip{0%,100%{transform:translateY(0) rotateX(0)}25%{transform:translateY(-20px) rotateX(75deg)}75%{transform:translateY(-20px) rotateX(285deg)}99%{transform:translateY(0) rotateX(360deg)}}
@keyframes klinDance{0%,100%{transform:rotateZ(-12deg)}50%{transform:translateY(-12px) rotateZ(12deg)}}
@keyframes klinDogLeg{0%,100%{transform:rotateX(-20deg)}50%{transform:rotateX(25deg)}}
@keyframes klinDogEar{0%,100%{transform:rotateZ(-8deg)}50%{transform:rotateZ(9deg)}}
@keyframes klinTransformScan{0%{top:0}100%{top:100%}}
@keyframes klinRobotUnreveal{from{clip-path:inset(0)}to{clip-path:inset(100% 0 0 0)}}
@keyframes klinHumanReveal{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0)}}
@keyframes klinOilBottle{0%,100%{transform:rotate(-35deg);opacity:1}75%{transform:rotate(-55deg);opacity:1}90%{transform:translateY(-10px);opacity:0}}
@keyframes klinOilStream{0%{height:0;opacity:0}18%,75%{height:24px;opacity:1}100%{height:0;opacity:0}}
.klin-robot-scene[data-mode="flip"] .klin-robot-body{animation:klinFlip 1.8s ease-in-out 1!important}
.klin-robot-scene[data-mode="dance"] .klin-robot-body{animation:klinDance .7s ease-in-out infinite!important}
.klin-robot-scene[data-mode="glide"] .klin-robot-body{animation:klinRobotInspect 2.5s ease-in-out infinite!important}
.klin-robot-scene[data-mode="glide"] :is(.klin-robot-leg,.klin-robot-knee,.klin-robot-foot){animation:none!important}
.klin-robot-scene[data-mode="dance"] .klin-robot-arm-right{animation:klinCompanionWave .7s ease-in-out infinite!important}
.klin-robot-scene[data-mode="walkdog"] .klin-robot-brush{display:none}
@media(prefers-reduced-motion:reduce){.klin-dog3d *,.klin-transform-layer,.klin-oil-bottle,.klin-oil-stream{animation:none!important}}
@keyframes klinFingerGrip{0%,100%{transform:rotateX(12deg)}50%{transform:rotateX(35deg)}}
@keyframes klinDogHover{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes klinDogTail{0%,100%{transform:rotate(-18deg)}50%{transform:rotate(18deg)}}
@keyframes klinBannerWind{0%,100%{transform:skewY(-3deg) rotateY(-9deg)}50%{transform:skewY(3deg) rotateY(9deg)}}
@keyframes klinBannerDrop{0%{transform:translateY(0)}100%{transform:translateY(24px) rotate(5deg);opacity:0}}
.klin-robot-scene[data-mode="paint"] .klin-finger{transform:rotateX(45deg)}
.klin-robot-scene:is([data-mode="wave"],[data-mode="joy"]) .klin-finger{animation:klinFingerGrip .8s ease-in-out infinite}
.klin-robot-scene[data-mode="banner"] .klin-robot-arm-right{animation:none!important;transform:rotateX(65deg) rotateZ(-14deg)}
.klin-robot-scene[data-mode="banner"] :is(.klin-robot-leg,.klin-robot-knee,.klin-robot-foot,.klin-robot-arm-left,.klin-robot-elbow){animation:none!important}
.klin-robot-scene[data-mode="banner"] .klin-finger{transform:rotateX(45deg)}
.klin-robot-scene[data-mode="point"] .klin-robot-arm-right{animation:none!important;transform:rotateZ(88deg)}
.klin-robot-scene[data-mode="point"] :is(.klin-robot-leg,.klin-robot-knee,.klin-robot-foot,.klin-robot-arm-left,.klin-robot-elbow){animation:none!important}
@media(prefers-reduced-motion:reduce){.klin-dog,.klin-dog-tail,.klin-banner{animation:none!important}}
@keyframes klinClimbArm{0%,100%{transform:rotateX(105deg) rotateZ(12deg)}50%{transform:rotateX(52deg) rotateZ(8deg)}}
@keyframes klinClimbLeg{0%,100%{transform:rotateX(15deg)}50%{transform:rotateX(48deg)}}
@keyframes klinClimbKnee{0%,100%{transform:rotateX(-12deg)}50%{transform:rotateX(-66deg)}}
.klin-robot-scene[data-mode="climb"] .klin-robot-arm-right,.klin-robot-scene[data-mode="climb"] .klin-robot-arm-left{animation:klinClimbArm .92s ease-in-out infinite!important}
.klin-robot-scene[data-mode="climb"] .klin-robot-arm-left{animation-delay:-.46s!important}
.klin-robot-scene[data-mode="climb"] .klin-robot-leg{animation:klinClimbLeg .92s ease-in-out infinite!important}
.klin-robot-scene[data-mode="climb"] .klin-robot-knee{animation:klinClimbKnee .92s ease-in-out infinite!important}
.klin-robot-scene[data-mode="climb"] .klin-robot-leg:last-child,.klin-robot-scene[data-mode="climb"] .klin-robot-leg:last-child .klin-robot-knee{animation-delay:-.46s!important}
.klin-robot-scene[data-mode="climb"] .klin-robot-brush,.klin-robot-scene[data-mode="ladder"] .klin-robot-brush{visibility:hidden}
.klin-robot-scene[data-mode="ladder"] .klin-robot-arm-right{animation:klinClimbArm 1.5s ease-in-out infinite!important}
.klin-robot-scene[data-mode="ladder"] :is(.klin-robot-leg,.klin-robot-knee,.klin-robot-foot,.klin-robot-arm-left){animation:none!important;transform:none}
.klin-robot-scene[data-mode="climb"] .klin-robot-body{animation:klinRobotInspect 1.5s ease-in-out infinite!important}
@keyframes klinAntennaFlex{0%,100%{transform:rotateZ(-16deg) rotateX(-9deg)}50%{transform:rotateZ(16deg) rotateX(9deg)}}
.klin-expression{display:none}
.klin-expression-neutral{display:block}
.klin-face-eyes{transform-origin:19px 11px;animation:klinRobotBlink 4.8s infinite}
.klin-robot-scene:is([data-mode="joy"],[data-mode="wave"],[data-mode="think"],[data-mode="sad"],[data-mode="surprise"],[data-mode="tired"],[data-mode="paint"],[data-mode="proud"]) .klin-expression-neutral,.klin-robot-scene[data-expression] .klin-expression-neutral{display:none}
.klin-robot-scene:is([data-mode="joy"],[data-mode="wave"]) .klin-expression-happy,.klin-robot-scene[data-mode="think"] .klin-expression-think,.klin-robot-scene[data-mode="sad"] .klin-expression-sad,.klin-robot-scene[data-mode="surprise"] .klin-expression-surprise,.klin-robot-scene[data-mode="tired"] .klin-expression-tired,.klin-robot-scene[data-mode="paint"] .klin-expression-focus,.klin-robot-scene[data-mode="proud"] .klin-expression-proud{display:block}
.klin-robot-scene[data-expression] .klin-expression{display:none}
.klin-robot-scene[data-expression="happy"] .klin-expression-happy,.klin-robot-scene[data-expression="focus"] .klin-expression-focus,.klin-robot-scene[data-expression="think"] .klin-expression-think,.klin-robot-scene[data-expression="proud"] .klin-expression-proud{display:block}
.klin-robot-scene:is([data-mode="joy"],[data-mode="surprise"]) .klin-antenna-stem{animation-duration:.55s!important}
.klin-robot-scene:is([data-mode="joy"],[data-mode="proud"]) .klin-antenna-orb{filter:brightness(1.35)}
.klin-robot-scene:is([data-mode="sad"],[data-mode="tired"]) .klin-antenna-stem{animation:none!important;transform:rotateX(48deg)}
.klin-robot-scene:is([data-mode="sad"],[data-mode="tired"]) .klin-antenna-orb{filter:brightness(.55)}
.klin-robot-scene[data-mode="think"] .klin-antenna-stem{animation-duration:4s!important}
@keyframes klinSadSway{0%,100%{transform:rotateZ(-5deg) translateY(3px)}50%{transform:rotateZ(5deg) translateY(5px)}}
@keyframes klinSurprise{0%,100%{transform:translateY(0)}35%{transform:translateY(-10px) rotateZ(-4deg)}}
@keyframes klinOilDrop{0%{transform:translateY(-14px);opacity:0}20%{opacity:1}85%{opacity:1}100%{transform:translateY(43px);opacity:0}}
@keyframes klinOilFill{from{height:4%}to{height:100%}}
.klin-robot-scene[data-mode="sad"] .klin-robot-body,.klin-robot-scene[data-mode="tired"] .klin-robot-body{animation:klinSadSway 3s ease-in-out infinite!important}
.klin-robot-scene[data-mode="sad"] .klin-robot-eye,.klin-robot-scene[data-mode="tired"] .klin-robot-eye{height:5px!important;background:#86b4e2!important}
.klin-robot-scene[data-mode="tired"] .klin-robot-core{background:#936b39!important;box-shadow:0 0 4px #ffb65c!important}
.klin-robot-scene[data-mode="surprise"] .klin-robot-body{animation:klinSurprise .8s ease-in-out 2!important}
.klin-robot-scene[data-mode="surprise"] .klin-robot-eye{height:15px!important;width:10px!important}
.klin-robot-scene[data-mode="joy"] .klin-robot-eye,.klin-robot-scene[data-mode="wave"] .klin-robot-eye{height:7px!important;border-radius:8px 8px 2px 2px!important}
.klin-robot-scene[data-mode="sad"] :is(.klin-robot-arm-left,.klin-robot-arm-right,.klin-robot-elbow,.klin-robot-leg,.klin-robot-knee,.klin-robot-foot,.klin-robot-torso),.klin-robot-scene[data-mode="tired"] :is(.klin-robot-arm-left,.klin-robot-arm-right,.klin-robot-elbow,.klin-robot-leg,.klin-robot-knee,.klin-robot-foot,.klin-robot-torso),.klin-robot-scene[data-mode="surprise"] :is(.klin-robot-arm-left,.klin-robot-arm-right,.klin-robot-elbow,.klin-robot-leg,.klin-robot-knee,.klin-robot-foot){animation:none!important;transform:none}
@media(prefers-reduced-motion:reduce){.klin-oil-drop,.klin-oil-fill{animation:none!important}}
@keyframes klinAntennaSway{0%,100%{transform:rotateZ(-7deg)}50%{transform:rotateZ(7deg)}}
@keyframes klinAntennaGlow{0%,100%{opacity:.85}50%{opacity:1;box-shadow:0 0 12px #75eeff}}
@keyframes klinCompanionWave{0%,100%{transform:rotateZ(112deg) rotateX(8deg)}50%{transform:rotateZ(142deg) rotateX(8deg)}}
@keyframes klinCompanionJoy{0%,100%{transform:translateY(0) rotateZ(0deg)}20%{transform:translateY(3px) scaleY(.95)}45%{transform:translateY(-27px) rotateZ(-5deg)}72%{transform:translateY(-17px) rotateZ(4deg)}}
.klin-robot-scene[data-companion="true"] .klin-robot-brush{display:none!important}
.klin-robot-scene[data-mode="idle"] .klin-robot-body,.klin-robot-scene[data-mode="idle"] .klin-robot-leg,.klin-robot-scene[data-mode="idle"] .klin-robot-knee,.klin-robot-scene[data-mode="idle"] .klin-robot-foot,.klin-robot-scene[data-mode="idle"] .klin-robot-arm-left,.klin-robot-scene[data-mode="idle"] .klin-robot-arm-right,.klin-robot-scene[data-mode="idle"] .klin-robot-elbow,.klin-robot-scene[data-mode="idle"] .klin-robot-torso{animation:none!important;transform:none}
.klin-robot-scene[data-mode="wave"] .klin-robot-body,.klin-robot-scene[data-mode="wave"] .klin-robot-leg,.klin-robot-scene[data-mode="wave"] .klin-robot-knee,.klin-robot-scene[data-mode="wave"] .klin-robot-foot,.klin-robot-scene[data-mode="wave"] .klin-robot-arm-left,.klin-robot-scene[data-mode="wave"] .klin-robot-torso{animation:none!important;transform:none}
.klin-robot-scene[data-mode="wave"] .klin-robot-arm-right{animation:klinCompanionWave .7s ease-in-out infinite!important}
.klin-robot-scene[data-mode="wave"] .klin-robot-elbow{animation:none!important;transform:rotateX(25deg)}
.klin-robot-scene[data-mode="joy"] .klin-robot-body{animation:klinCompanionJoy .8s ease-in-out infinite!important}
.klin-robot-scene[data-mode="joy"] .klin-robot-arm-right{animation:none!important;transform:rotateZ(130deg)}
.klin-robot-scene[data-mode="joy"] .klin-robot-arm-left{animation:none!important;transform:rotateZ(-130deg)}
.klin-robot-scene[data-mode="joy"] .klin-robot-elbow,.klin-robot-scene[data-mode="joy"] .klin-robot-leg,.klin-robot-scene[data-mode="joy"] .klin-robot-knee,.klin-robot-scene[data-mode="joy"] .klin-robot-foot{animation:none!important;transform:rotateX(12deg)}
@keyframes klinRobotWalk{0%{left:20%;transform:translateX(-50%) rotateY(90deg)}40%{left:80%;transform:translateX(-50%) rotateY(90deg)}50%{left:80%;transform:translateX(-50%) rotateY(270deg)}90%{left:20%;transform:translateX(-50%) rotateY(270deg)}100%{left:20%;transform:translateX(-50%) rotateY(450deg)}}
@keyframes klinRobotBob{0%,100%{transform:translate3d(-3px,0,0) rotateZ(-4deg) rotateY(-9deg)}50%{transform:translate3d(3px,-7px,2px) rotateZ(4deg) rotateY(9deg)}}
@keyframes klinRobotTorso{0%,100%{transform:rotateY(-14deg) rotateZ(-5deg)}50%{transform:rotateY(14deg) rotateZ(5deg)}}
@keyframes klinRobotHead{0%,100%{transform:rotateY(-15deg) rotateZ(-4deg)}50%{transform:rotateY(17deg) rotateZ(5deg)}}
@keyframes klinRobotHip{0%,100%{transform:rotateY(12deg) rotateZ(5deg)}50%{transform:rotateY(-12deg) rotateZ(-5deg)}}
@keyframes klinRobotInspect{0%,100%{transform:translateY(0) rotateZ(-5deg) rotateY(-8deg)}50%{transform:translateY(-5px) rotateZ(6deg) rotateY(12deg)}}
@keyframes klinRobotBrushWrist{0%,100%{transform:rotateZ(-18deg) rotateX(-15deg)}50%{transform:rotateZ(21deg) rotateX(20deg)}}
@keyframes klinRobotLeg{0%,100%{transform:rotateX(-24deg)}50%{transform:rotateX(32deg)}}
@keyframes klinRobotKnee{0%,100%{transform:rotateX(-38deg)}30%{transform:rotateX(-14deg)}50%{transform:rotateX(-4deg)}75%{transform:rotateX(-8deg)}}
@keyframes klinRobotArm{0%,100%{transform:rotateX(30deg)}50%{transform:rotateX(-25deg)}}
@keyframes klinRobotElbow{0%,100%{transform:rotateX(14deg)}50%{transform:rotateX(28deg)}}
@keyframes klinRobotBlink{0%,46%,50%,100%{transform:scaleY(1)}48%{transform:scaleY(.15)}}
@keyframes klinRobotPaint{0%,100%{transform:rotateZ(24deg) rotateX(48deg)}50%{transform:rotateZ(38deg) rotateX(65deg)}}
@keyframes klinRobotFoot{0%,100%{transform:rotateX(22deg)}25%{transform:rotateX(0deg)}50%{transform:rotateX(-14deg)}75%{transform:rotateX(5deg)}}
.klin-robot-scene *{transform-style:preserve-3d}
.klin-robot-scene[data-paused="true"] *{animation-play-state:paused!important}
.klin-robot-scene[data-mode="paint"] .klin-robot-arm-right{animation:klinRobotPaint 1.1s ease-in-out infinite!important}
.klin-robot-scene[data-mode="paint"] .klin-robot-arm-right .klin-robot-wrist{animation:klinRobotBrushWrist .8s ease-in-out infinite}
.klin-robot-scene[data-mode="think"] .klin-robot-body{animation:klinRobotInspect 2.3s ease-in-out infinite!important}
.klin-robot-scene[data-mode="think"] .klin-robot-arm-left{animation:none!important;transform:rotateX(10deg) rotateZ(8deg)}
@keyframes klinPaintStep{0%,100%{transform:rotateX(-9deg)}50%{transform:rotateX(12deg)}}
.klin-robot-scene[data-mode="paint"] .klin-robot-leg{animation:klinPaintStep 1.65s ease-in-out infinite!important}
.klin-robot-scene[data-mode="paint"] .klin-robot-knee,.klin-robot-scene[data-mode="paint"] .klin-robot-foot{animation:klinPaintStep 1.65s ease-in-out infinite!important}
.klin-robot-scene[data-paused="true"] *{animation-play-state:paused!important}
.klin-robot-scene[data-mode="think"] .klin-robot-arm-right{animation:none!important;transform:rotateZ(-12deg) rotateX(47deg)}
.klin-robot-scene[data-mode="think"] .klin-robot-arm-right .klin-robot-elbow{animation:none!important;transform:rotateX(72deg)}
.klin-robot-scene[data-mode="paint"] .klin-robot-arm-right .klin-robot-elbow{animation:none!important;transform:rotateX(24deg)}
.klin-robot-scene[data-mode="paint"] .klin-robot-arm-left{animation:none!important;transform:rotateX(8deg) rotateZ(-8deg)}
.klin-robot-scene[data-mode="paint"] .klin-robot-arm-left .klin-robot-elbow,.klin-robot-scene[data-mode="think"] .klin-robot-arm-left .klin-robot-elbow{animation:none!important;transform:rotateX(12deg)}
.klin-robot-scene[data-mode="walk"] .klin-robot-brush{transform:rotateX(-70deg) rotateZ(-12deg)!important}
.klin-robot-scene[data-mode="think"] .klin-robot-brush{transform:rotateX(-55deg) rotateZ(-12deg)!important}
.klin-robot-scene[data-mode="think"] .klin-robot-leg,.klin-robot-scene[data-mode="think"] .klin-robot-knee,.klin-robot-scene[data-mode="think"] .klin-robot-foot{animation:none!important}
@media(prefers-reduced-motion:reduce){.klin-robot-scene *,.klin-robot-walk-stage{animation:none!important}}
`;
// Independent antenna joints, with solid bases, segmented stems and a volumetric light.
function RobotAntenna({side}:{side:-1|1}){
 return <div className="klin-antenna" style={{position:"absolute",left:side===-1?5:33,top:-35,width:12,height:37,transformOrigin:"50% 100%",transform:"rotateZ("+side*15+"deg)",transformStyle:"preserve-3d"}}>
  <div style={{position:"absolute",left:0,top:32,transform:"translateZ(-1px)"}}><RobotSolid w={12} h={5} d={12}/></div>
  <div className="klin-antenna-stem" style={{position:"absolute",left:4,top:7,width:4,height:27,transformOrigin:"50% 100%",animation:"klinAntennaFlex 2.4s ease-in-out infinite",animationDelay:side===-1?"0s":"-.6s",transformStyle:"preserve-3d"}}>
   <RobotSolid w={4} h={26} d={4}/><div style={{position:"absolute",left:-1,top:18}}><RobotSolid w={6} h={3} d={6}/></div>
   <div style={{position:"absolute",left:-1,top:6}}><RobotSolid w={6} h={3} d={6}/></div>
   <div className="klin-antenna-orb" style={{position:"absolute",left:-3,top:-6,width:10,height:10,transformStyle:"preserve-3d"}}>
    {[0,60,120].map(angle=><span key={angle} style={{position:"absolute",inset:0,borderRadius:"50%",transform:"rotateY("+angle+"deg)",background:"radial-gradient(circle at 32% 25%,#ffffff,#a4f9ff 24%,#35c7f2 55%,#166296 90%)",boxShadow:"0 0 5px #4ceaff88"}}/>)}
    <span style={{position:"absolute",inset:0,borderRadius:"50%",transform:"rotateX(90deg)",background:"#63dafa"}}/>
   </div>
  </div>
 </div>
}
function RobotFace(){
 const shapes=[
  {m:"neutral",eyes:"M10 8v6 M28 8v6",mouth:"M15 23Q19 26 23 23"},
  {m:"happy",eyes:"M6 13Q10 6 14 13 M24 13Q28 6 32 13",mouth:"M13 21Q19 30 25 21Z"},
  {m:"think",eyes:"M7 12h6 M28 7v7",mouth:"M16 24h6"},
  {m:"sad",eyes:"M6 10l8 4 M24 14l8 -4",mouth:"M13 26Q19 19 25 26"},
  {m:"surprise",eyes:"M10 7v9 M28 7v9",mouth:"M19 20a3.5 4 0 1 0 0 8a3.5 4 0 1 0 0 -8"},
  {m:"tired",eyes:"M6 13h8 M24 13h8",mouth:"M16 24h6"},
  {m:"focus",eyes:"M6 9l8 3 M24 12l8 -3",mouth:"M15 24h8"},
  {m:"proud",eyes:"M6 13Q10 6 14 13 M24 13Q28 6 32 13",mouth:"M12 21Q19 29 26 21"}
 ];
 return <svg viewBox="0 0 38 32" aria-hidden="true" style={{width:38,height:32,overflow:"visible",filter:"drop-shadow(0 0 2px #52eaff)"}}>
 {shapes.map(s=><g key={s.m} className={"klin-expression klin-expression-"+s.m} stroke="#9df5ff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none"><path className="klin-face-eyes" d={s.eyes}/><path className="klin-mouth-shape" strokeWidth="1.7" d={s.mouth} fill={s.m==="happy"?"#57c8ec":"none"}/></g>)}
 </svg>
}

export function ArtistRobot({paused=false,walking=false,companion=false,mood}:{paused?:boolean;walking?:boolean;companion?:boolean;mood?:KlinieMood}){
 const joint=(left:number,top:number,w:number,h:number)=>({position:"absolute" as const,left,top,width:w,height:h,transformStyle:"preserve-3d" as const,transformOrigin:"50% 4px"});
 return <div className="klin-robot-scene" data-paused={paused} data-companion={companion} data-mode={mood||(walking?"walk":companion?"idle":"think")} style={{position:"relative",width:108,height:146,transformStyle:"preserve-3d"}}>
 <style>{ROBOT_CSS}</style>
 <div className="klin-robot-body" style={{position:"absolute",inset:0,transformOrigin:"50% 80%",animation:"klinRobotBob .95s ease-in-out infinite"}}><div className="klin-robot-upper" style={{position:"absolute",inset:0,transformStyle:"preserve-3d"}}>
 <div style={{...joint(29,0,50,36),animation:"klinRobotHead 2.6s ease-in-out infinite",transformOrigin:"50% 100%"}}><RobotAntenna side={-1}/><RobotAntenna side={1}/><RobotSolid w={50} h={36} d={35} face="visor"><RobotFace/></RobotSolid>{[-1,1].map(side=><div key={side} style={{position:"absolute",left:side===-1?-4:46,top:10,transform:"translateZ(1px)"}}><RobotSolid w={8} h={16} d={16}><span style={{width:3,height:8,borderRadius:2,background:"#8cefff"}}/></RobotSolid></div>)}<div style={{position:"absolute",left:4,top:1,width:42,height:3,borderRadius:3,background:"linear-gradient(90deg,#4779a8,#c5ebff,#4779a8)",transform:"translateZ(18px)"}}/></div>
 <div style={joint(47,36,14,8)}><RobotSolid w={14} h={8} d={15}/></div>
 <div className="klin-robot-torso" style={joint(27,39,54,49)}>
  <RobotShell><div style={{display:"grid",placeItems:"center",gap:2}}><img src="/klin-logo.svg" alt="Klin" style={{width:36,height:13,objectFit:"contain",filter:"drop-shadow(0 0 2px #63ddff)"}}/><span className="klin-robot-core" style={{width:13,height:13,borderRadius:"50%",border:"2px solid #b9dcf1",background:"radial-gradient(circle,#d4fcff,#42d9ff 45%,#2375b8)",boxShadow:"0 0 9px #4ceaff"}}/><span style={{width:23,height:3,borderRadius:2,background:"linear-gradient(90deg,#285c8d,#8df5ff,#285c8d)"}}/></div></RobotShell>
  <div style={{position:"absolute",left:13,top:11,transform:"translateZ(-21px)"}}><RobotSolid w={28} h={27} d={9}><div style={{display:"grid",gap:2}}>{[0,1,2].map(i=><span key={i} style={{width:18,height:3,borderRadius:2,background:"linear-gradient(90deg,#224464,#7ce5ff,#224464)"}}/>)}</div></RobotSolid></div>
 </div>
 
 {[-1,1].map((side,i)=><div key={side}
  className={side===-1?"klin-robot-arm-right":"klin-robot-arm-left"}
  style={{...joint(side===1?72:22,46,14,23),animation:"klinRobotArm .95s ease-in-out infinite",animationDelay:i?"-.475s":"0s"}}>
  <RobotSolid w={14} h={23} d={15}><span style={{width:3,height:11,borderRadius:3,background:"#7ee8ff",boxShadow:"0 0 3px #59c8ff"}}/></RobotSolid>
  <RobotBearing size={15} x={7} y={4}/>
  <div className="klin-robot-elbow" style={{...joint(1,19,12,24),animation:"klinRobotElbow .95s ease-in-out infinite",animationDelay:i?"-.475s":"0s"}}>
   <RobotSolid w={12} h={20} d={13}><span style={{width:7,height:3,borderRadius:2,background:"#203e61"}}/></RobotSolid>
   <RobotBearing size={11} x={6} y={4}/>
   <div className="klin-robot-wrist" style={joint(-1,17,14,10)}>
    <span className="klin-banner-grip" style={{position:"absolute",left:7,top:7,width:1,height:1,transform:"translateZ(9px)"}}/>
    <RobotSolid w={14} h={10} d={15}><span style={{width:10,height:5,borderRadius:2,background:"repeating-linear-gradient(90deg,#8eb7d9 0 2px,#243c59 2px 3px)"}}/></RobotSolid>
    <RobotBearing size={10} x={7} y={2}/>
    {[0,1,2,3].map(i=><div key={i} className="klin-finger" style={{position:"absolute",left:i*3.4,top:9,width:3,height:7,transformOrigin:"50% 0"}}>
     <RobotSolid w={3} h={4} d={4}/><div style={{position:"absolute",top:4,transform:"rotateX(18deg)",transformOrigin:"50% 0"}}><RobotSolid w={3} h={3} d={3}/></div>
    </div>)}
    <div style={{position:"absolute",left:side<0?-3:13,top:3,transform:"rotateZ("+(-side*28)+"deg)"}}><RobotSolid w={4} h={6} d={5}/></div>
    {side===-1&&<div className="klin-robot-brush" style={{position:"absolute",left:3,top:6,width:4,height:23,background:"linear-gradient(#d8b38b 0 65%,#bbc7d0 65% 80%,#71513c 80%)",transform:"translateZ(8px) rotateX(75deg)",transformOrigin:"50% 10%",borderRadius:2}}>
     <span className="klin-brush-tip" style={{position:"absolute",bottom:0,left:1,width:2,height:2}}/>
    </div>}
   </div>
  </div>
 </div>)}
 </div><div className="klin-robot-lower" style={{position:"absolute",inset:0,transformOrigin:"54px 87px",transformStyle:"preserve-3d"}}>
  <div style={joint(35,81,38,15)}><RobotSolid w={38} h={15} d={25}/></div>
  {[-1,1].map((side,i)=><div key={side} className="klin-robot-leg"
    style={{...joint(side===1?55:39,91,14,22),animation:"klinRobotLeg .95s ease-in-out infinite",animationDelay:i?"-.475s":"0s"}}>
   <RobotSolid w={14} h={22} d={16}><span style={{width:4,height:12,borderRadius:2,background:"linear-gradient(#a8e5ff,#497eb4)"}}/></RobotSolid>
   <RobotBearing size={13} x={7} y={4}/>
   <div className="klin-robot-knee" style={{...joint(1,18,12,22),animation:"klinRobotKnee .95s ease-in-out infinite",animationDelay:i?"-.475s":"0s"}}>
    <RobotSolid w={12} h={21} d={14}/>
    <RobotBearing size={11} x={6} y={4}/>
    <div className="klin-robot-foot" style={{...joint(-3,18,18,9),animation:"klinRobotFoot .95s ease-in-out infinite",animationDelay:i?"-.475s":"0s"}}>
     <RobotBearing size={10} x={9} y={3}/>
     <div style={{transform:"translateZ(6px)",transformStyle:"preserve-3d"}}><RobotSolid w={18} h={9} d={27}><span style={{width:12,height:2,borderRadius:1,background:"#81dfff"}}/></RobotSolid></div>
    </div>
   </div>
  </div>)}
 </div></div></div>;
}

// Decorative companion: no network, no Gem charges, no message or input interception.
export type KlinieMood="charge"|"battery"|"scratch"|"dogwalk"|"dogroll"|"dogstretch"|"dogfetch"|"dogpet"|"dogfeed"|"dogplay"|"run"|"sleep"|"laugh"|"cry"|"angry"|"safe"|"idle"|"walk"|"wave"|"joy"|"think"|"sad"|"surprise"|"tired"|"banner"|"bannerdown"|"point"|"proud"|"flip"|"dance"|"glide"|"walkdog"|"human"|"exit"|"sit"|"spin"|"dogsit"|"dogstand"|"dogpaw"|"dogwave"|"dogjump"|"dogspin"|"dogbow"|"dogsleep"|"dogbark"|"doglook"|"dogrun";
export function ChatCompanion({areaRef,mood="idle",reaction=0,command=false}:{areaRef:React.RefObject<HTMLDivElement|null>;mood?:KlinieMood;reaction?:number;command?:boolean}){
 const layer=useRef<HTMLDivElement>(null),robot=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=layer.current,actor=robot.current,area=areaRef.current,host=el?.parentElement;if(!el||!actor||!area||!host)return;
  const scene=actor.querySelector<HTMLElement>(".klin-robot-scene");if(!scene)return;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");let timer=0,raf=0,alive=true;
  const layout=()=>{const a=area.getBoundingClientRect(),h=host.getBoundingClientRect();el.style.left=(a.left-h.left)+"px";el.style.top=(a.top-h.top)+"px";el.style.width=a.width+"px";el.style.height=a.height+"px"};
  layout();const observer=new ResizeObserver(layout);observer.observe(area);observer.observe(host);
  const stop=()=>{cancelAnimationFrame(raf);window.clearTimeout(timer);el.style.visibility="hidden"};
  const schedule=(delay:number)=>{timer=window.setTimeout(play,delay)};
  const play=()=>{
   if(!alive||reduced.matches||document.hidden)return;
   if(!command&&document.activeElement?.tagName==="TEXTAREA"){schedule(30000);return}
   layout();const width=el.clientWidth,height=el.clientHeight;if(width<160||height<105){schedule(10000);return}
   const mode=command?mood:Math.random()<.6?"glide":"walkdog",side=1,from=-100,to=width+100;
   const travel=["glide","walk","walkdog","run","dogwalk","dogrun","dogfetch"].includes(mode),length=mode==="exit"?2600:travel?Math.max(4500,Math.min(8500,width*12+1800)):5300;
   const y=Math.max(100,height*.55),scale=width<480?.72:.82;const started=performance.now();let lastAudio=0;
   scene.dataset.mode=travel?(mode==="glide"?"glide":mode==="run"?"run":"walk"):companionRobotMotion(mode);el.style.visibility="visible";
   actor.dataset.action=mode;actor.dataset.dogMotion=companionDogMotion(mode);
   const tick=(now:number)=>{if(!alive)return;if(document.hidden||reduced.matches){stop();return}const f=Math.min(1,(now-started)/length);
    const exitStart=.76,exit=f>exitStart?(f-exitStart)/(1-exitStart):0;const eased=exit*exit*(3-2*exit);
    const entry=travel?Math.min(1,f/exitStart):Math.min(1,f/.12);
    const endX=travel?width*.79:width*.56;
    const baseX=mode==="exit"?width*.5:from+(endX-from)*entry;
    const x=baseX+(width+120-baseX)*eased;
    const baseY=y-(mode==="glide"?Math.sin(f*Math.PI)*22:0);
    const top=baseY+(-145-baseY)*eased;
    const performing=f>=.12&&f<=exitStart;
    scene.dataset.mode=exit>0?"glide":travel?(mode==="glide"?"glide":mode==="run"?"run":"walk"):performing?companionRobotMotion(mode):"walk";
    actor.dataset.action=performing?mode:"walk";actor.dataset.dogMotion=performing?companionDogMotion(mode):"dogwalk";
    if(companionSoundEnabled()&&now-lastAudio>500){lastAudio=now;if(exit>0)playKlinSound("glide");else if(travel||!performing)playKlinSound("step");else if(mode==="dogbark")playKlinSound("bark");else if(mode==="charge"||mode==="battery")playKlinSound("charge");else if(mode==="scratch")playKlinSound("mechanical");else if(mode==="flip")playKlinSound("flip");else if(mode!=="dogsleep"&&mode!=="sit")playKlinSound("beep");}
    actor.style.left=x+"px";actor.style.top=top+"px";actor.style.transform="translate(-50%,-82%) scale("+(scale*(1-eased*.22))+") rotateY("+((travel||!performing)?35:0)+"deg)";actor.style.opacity="1";
    if(f<1)raf=requestAnimationFrame(tick);else{el.style.visibility="hidden";scene.dataset.mode="idle";schedule(110000+Math.random()*100000)}
   };raf=requestAnimationFrame(tick)
  };
  if(!reduced.matches)schedule(command?20:120000+Math.random()*120000);
  return()=>{alive=false;stop();observer.disconnect()};
 },[areaRef,command,reaction,mood]);
 return <div ref={layer} aria-hidden="true" style={{position:"absolute",left:0,top:0,width:0,height:0,pointerEvents:"none",overflow:"hidden",visibility:"hidden",zIndex:9}}><div ref={robot} className="klin-roaming-actor" style={{position:"absolute",width:108,height:146,opacity:0,transformStyle:"preserve-3d",pointerEvents:"none"}}><style>{ROBOT_CSS}{".klin-transform-layer{display:none}.klin-roaming-actor[data-action=human] .klin-transform-layer{display:block;animation:klinHumanReveal 2.3s linear both}.klin-roaming-actor[data-action=human]>.klin-robot-scene{animation:klinRobotUnreveal 2.3s linear both}"}</style><ArtistRobot companion/><div className="klin-transform-layer" style={{position:"absolute",left:18,top:13}}><HumanAvatar/></div><div className="klin-roaming-dog" style={{position:"absolute",top:65,left:-86}}><FlyingRobotDog motion={companionDogMotion(mood)}/></div>{hasLeash(mood)&&<svg aria-hidden="true" className="klin-roaming-leash" viewBox="0 0 180 135" style={{position:"absolute",left:-86,top:20,width:180,height:135,pointerEvents:"none",overflow:"visible"}}><path d="M111 64 Q83 102 48 90" fill="none" stroke="#ffd386" strokeWidth="3.5" strokeLinecap="round"/></svg>}{["dogfetch","dogplay","dogfeed"].includes(mood)&&<div className={"klin-dog-prop "+(mood==="dogfeed"?"bowl":"ball")} aria-hidden="true"/>}</div></div>
}
export function FlyingRobotDog({motion="idle"}:{motion?:string}={}){return <div className="klin-dog3d" style={{width:96,height:80}}><CompanionMesh kind="dog" motion={motion}/></div>}
export function CompanionDock({mood="idle",reaction=0,guide}:{mood?:KlinieMood;reaction?:number;guide?:{label:string;phase:number}|null}){
 const [pose,setPose]=useState<KlinieMood>("idle");
 useEffect(()=>{if(guide){setPose(guide.phase===1?"walk":guide.phase===2?"point":"proud");return}if(mood!=="idle"){setPose(mood);return}setPose("idle");const timer=window.setInterval(()=>{setPose((["wave","joy","think","proud","surprise","idle"] as KlinieMood[])[Math.floor(Math.random()*6)])},6500);return()=>window.clearInterval(timer)},[mood,reaction,guide]);
 return <div className="klin-companion-dock" data-pose={pose} aria-hidden="true" style={{position:"relative",height:104,minWidth:184,flexShrink:0,pointerEvents:"none"}}><div className="klin-dock-robot" style={{position:"absolute",width:108,height:146,top:26,left:-8,transform:"scale(.53) rotateY("+(pose==="walk"||pose==="walkdog"?-30:0)+"deg)",transformOrigin:"50% 0"}}><ArtistRobot companion mood={companionRobotMotion(pose) as KlinieMood}/></div><div className="klin-dock-dog" style={{position:"absolute",left:90,top:24,transformOrigin:"0 0"}}><FlyingRobotDog motion={companionDogMotion(pose)}/></div>{hasLeash(pose)&&<svg className="klin-dock-leash" viewBox="0 0 184 104" style={{position:"absolute",inset:0,width:184,height:104,pointerEvents:"none"}}><path d="M76 64 Q105 92 140 69" fill="none" stroke="#ffd386" strokeWidth="2.5" strokeLinecap="round"/></svg>}{["dogfetch","dogplay","dogfeed"].includes(pose)&&<span className={"klin-dock-prop "+(pose==="dogfeed"?"bowl":"ball")}/>}</div>
}

export function CompanionFormViewer(){
 const [form,setForm]=useState<"robot"|"human"|"dog">("robot");const [pose,setPose]=useState("idle"),[poseRun,setPoseRun]=useState(0);
 return <section style={{padding:12,border:"1px solid #456a8e",borderRadius:12,background:"#102741"}}>
 <strong>Companion forms</strong><div style={{display:"flex",flexWrap:"wrap",gap:5,margin:"8px 0"}}>{([["robot","Klinie robot"],["human","Klinie human"],["dog","Robot dog"]] as const).map(([id,label])=><button key={id} type="button" aria-pressed={form===id} onClick={()=>{setForm(id);setPose("idle");setPoseRun(n=>n+1)}} style={{padding:"6px 8px",borderRadius:8,background:form===id?"#326790":"#173550",color:"#eefaff"}}>{label}</button>)}</div>
 <div style={{height:168,display:"grid",placeItems:"center",position:"relative",overflow:"hidden",background:"radial-gradient(ellipse at 50% 90%,#36678f55,transparent 70%)"}}>
 {form==="robot"?<div style={{width:108,height:146,transform:"scale(.86)"}}><ArtistRobot key={poseRun} companion mood={pose as KlinieMood}/></div>:form==="dog"?<div style={{transform:"scale(2)"}}><FlyingRobotDog key={poseRun} motion={pose}/></div>:<div key={form} style={{transform:"scale(1.25)"}}><HumanAvatar appearance={{skin:"#d9a078",hair:"#6aa9e8",outfit:"#397cc6",style:"short"}} motion="wave"/></div>}
 </div>{(form==="dog"||form==="robot")&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:8}}>{(form==="dog"?[["idle","Idle"],["dogsit","Sit"],["dogstand","Stand up"],["dogpaw","Give paw"],["dogwave","Wave paw"],["dogjump","Jump"],["dogbow","Bow"],["dogsleep","Rest"],["dogspin","Spin"],["dogbark","Bark motion"],["doglook","Look at me"],["dogrun","Run"],["walk","Walk"]]:[["idle","Idle"],["wave","Wave"],["joy","Jump"],["flip","Backflip"],["dance","Dance"],["spin","Spin"],["sit","Sit"],["point","Point"],["walk","Walk"],["think","Think"],["sad","Sad"],["surprise","Surprised"]]).map(([id,label])=><button type="button" key={id} aria-pressed={pose===id} onClick={()=>{setPose(id);setPoseRun(n=>n+1)}}>{label}</button>)}</div>}</section>
}
export function OilStatus({state,onRefresh,refreshing=false,source="creation",onDismiss}:{appearance?:Appearance;state:"gems"|"capacity"|"refilled";onRefresh?:()=>void;refreshing?:boolean;showRobot?:boolean;source?:"chat"|"creation";onDismiss?:()=>void}){
 if(state==="refilled")return null;
 const capacity=state==="capacity";
 return <section className="klin-service-notice" role="status" style={{display:"grid",gap:6,padding:"9px 11px",marginBottom:6,border:"1px solid #406183",borderRadius:12,background:"#112741",color:"#e5f0ff",fontSize:12}}>
 <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}><strong>{capacity?source==="creation"?"Creation temporarily unavailable":"Chat temporarily unavailable":"Not enough Gems"}</strong>{onDismiss&&capacity&&<button type="button" onClick={onDismiss} aria-label="Dismiss notification" style={{minWidth:28,minHeight:28}}>×</button>}</div>
 <p style={{margin:0,color:"#b8cce2"}}>{capacity?source==="creation"?"Try again later or choose a saved drawing. Chat remains available.":"Try sending your message again later.":"Add Gems to continue chatting."}</p>
 <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>{capacity&&source==="creation"&&<a href="/art-library" style={{color:"#bdeaff"}}>Use saved image</a>}{!capacity&&<a href="/rewards" style={{color:"#bdeaff"}}>Earn Gems</a>}{onRefresh&&<button type="button" disabled={refreshing} onClick={onRefresh} style={{padding:"5px 9px",fontSize:12}}>{refreshing?"Checking…":capacity?"Check availability":"Check Gems"}</button>}</div>
 </section>
}
function WalkingRobot({paused}:{paused:boolean}){
 const ref=useRef<HTMLDivElement>(null),pause=useRef(paused);
 useEffect(()=>{pause.current=paused},[paused]);
 useEffect(()=>{
  const el=ref.current,scene=el?.querySelector<HTMLElement>(".klin-robot-scene");if(!el||!scene)return;
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){el.style.left="50%";scene.dataset.mode="think";return}
  let frame=0,last=0,time=0,alive=true;
  // An oval route: heading is the tangent, not a spin in place.
  const tick=(now:number)=>{
   if(!alive)return;
   if(last&&!pause.current)time+=Math.min(100,now-last);last=now;
   const a=time/13000*2*Math.PI;
   const x=50+29*Math.sin(a),depth=14*Math.cos(a);
   const yaw=Math.atan2(29*Math.cos(a),-14*Math.sin(a));
   el.style.left=x+"%";el.style.bottom=(12+depth*.32)+"%";el.style.transform="translateX(-50%) scale("+(1+depth*.004)+")";
   scene.dataset.mode="walk";el.style.transform="translateX(-50%) scale("+(1+depth*.004)+") rotateY("+yaw+"rad)";
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);return()=>{alive=false;cancelAnimationFrame(frame)};
 },[]);
 return <div ref={ref} style={{position:"absolute",left:"50%",bottom:"12%",width:108,transformStyle:"preserve-3d",transform:"translateX(-50%)"}}><ArtistRobot paused={paused} walking/></div>
}
function drawArtistLadder(g:CanvasRenderingContext2D,x:number,top:number,height:number,open:number){
 const half=17*Math.max(.45,open),depth=22*open,bottom=top+height;
 type Pt=[number,number];const frontL:Pt=[x-half,top],frontR:Pt=[x+half,top+3],backL:Pt=[x-half+depth*.38,top+7],backR:Pt=[x+half+depth*.38,top+10],footL:Pt=[x-half-3,bottom],footR:Pt=[x+half+3,bottom+3],rearL:Pt=[x-half+depth,bottom-5],rearR:Pt=[x+half+depth+5,bottom-2];
 const mix=(a:Pt,b:Pt,t:number):Pt=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 function beam(a:Pt,b:Pt,width:number,shade=false){const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1,nx=-dy/d*width/2,ny=dx/d*width/2;const grad=g.createLinearGradient(a[0]-nx,a[1]-ny,a[0]+nx,a[1]+ny);grad.addColorStop(0,shade?"#294362":"#24496c");grad.addColorStop(.27,shade?"#6689a5":"#cce8f7");grad.addColorStop(.57,shade?"#466784":"#87b8d5");grad.addColorStop(1,"#24415e");g.fillStyle=grad;g.strokeStyle="#203a55";g.lineWidth=.7;g.beginPath();g.moveTo(a[0]+nx,a[1]+ny);g.lineTo(b[0]+nx,b[1]+ny);g.lineTo(b[0]-nx,b[1]-ny);g.lineTo(a[0]-nx,a[1]-ny);g.closePath();g.fill();g.stroke();}
 g.save();g.lineJoin="round";
 g.fillStyle="#17365222";g.beginPath();g.ellipse(x+depth*.45,bottom+5,half+depth*.7,7,0,0,Math.PI*2);g.fill();
 beam(backL,rearL,6,true);beam(backR,rearR,6,true);
 for(const t of [.35,.72])beam(mix(backL,rearL,t),mix(backR,rearR,t),4,true);
 beam(mix(frontL,footL,.55),mix(backL,rearL,.55),3,true);beam(mix(frontR,footR,.55),mix(backR,rearR,.55),3,true);
 for(let t=.12;t<.95;t+=.15){const l=mix(frontL,footL,t),r=mix(frontR,footR,t);beam([l[0]+1,l[1]+2],[r[0]+1,r[1]+2],7,true);beam(l,r,6);g.strokeStyle="#d8f0fc";g.lineWidth=.8;g.beginPath();g.moveTo(l[0],l[1]-1);g.lineTo(r[0],r[1]-1);g.stroke();}
 beam(frontL,footL,8);beam(frontR,footR,8);beam(frontL,backL,7);beam(frontR,backR,7);
 for(const pt of [rearL,rearR,footL,footR]){g.fillStyle="#1a3047";g.fillRect(pt[0]-5,pt[1]-3,10,6)}
 g.restore();
}

function KliniePaintAnimation({image,alt,reveal,onLoad,onComplete,paused=false}:{image?:string;alt?:string;reveal?:boolean;onLoad?:()=>void;onComplete?:()=>void;paused?:boolean}){
 const robotRef=useRef<HTMLDivElement>(null);const [soundEnabled,setSoundEnabled]=useState(false),[soundError,setSoundError]=useState("");
 async function toggleSound(){setSoundError("");if(companionSoundReady()){setCompanionSound(false);return}setCompanionSound(true);try{await unlockCompanionSound();setSoundEnabled(true);playKlinSound("ladder")}catch(e){setCompanionSound(false);setSoundError(e instanceof Error?e.message:"Sound unavailable.")}}
 useEffect(()=>{const sync=()=>{setSoundEnabled(companionSoundReady());setSoundError(companionSoundError())};sync();window.addEventListener("klin:sound-change",sync);return()=>window.removeEventListener("klin:sound-change",sync)},[]);
 const canvasRef=useRef<HTMLCanvasElement>(null),imgRef=useRef<HTMLImageElement>(null),notify=useRef(onLoad);
 const [done,setDone]=useState(false),[failed,setFailed]=useState(false),[phase,setPhase]=useState("Preparing canvas…");const skipped=useRef(false);const pauseRef=useRef(paused),completeRef=useRef(onComplete);
 useEffect(()=>{pauseRef.current=paused;completeRef.current=onComplete},[paused,onComplete]);
 useEffect(()=>{if(done){completeRef.current?.()}},[done]);
 useEffect(()=>{notify.current=onLoad},[onLoad]);
 useEffect(()=>{
  skipped.current=false;setDone(false);setFailed(false);
  if(image&&(!reveal||window.matchMedia("(prefers-reduced-motion: reduce)").matches)){setDone(true);return}
  if(!image&&window.matchMedia("(prefers-reduced-motion: reduce)").matches){const cg=canvasRef.current?.getContext("2d");if(cg){cg.fillStyle="#10243e";cg.fillRect(0,0,300,150);cg.fillStyle="#eaf4ff";cg.font="12px system-ui";cg.textAlign="center";cg.fillText("Generating animation…",150,75)}return}
  const canvas=canvasRef.current,g=canvas?.getContext("2d");if(!canvas||!g){if(image)setDone(true);return}
  let alive=true,raf=0,timeout=0,watchdog=0,source:HTMLImageElement|null=null;
  const finish=()=>{if(!alive)return;skipped.current=true;cancelAnimationFrame(raf);window.clearTimeout(timeout);window.clearTimeout(watchdog);setDone(true)};
  const w=480,h=480,pad=18,aw=w-pad*2,ah=h-pad*2;
  canvas.width=w;canvas.height=h;
  const mask=document.createElement("canvas"),rendered=document.createElement("canvas"),sketch=document.createElement("canvas");mask.width=rendered.width=sketch.width=aw;mask.height=rendered.height=sketch.height=ah;
  const mg=mask.getContext("2d"),rg=rendered.getContext("2d"),sg=sketch.getContext("2d");
  if(!mg||!rg||!sg){finish();return}
  const begin=performance.now();let lastFrame=0,elapsedActive=0,duration=45,lastPhase="",steps:PaintStep[]=[],sweep:PaintStep[]=[],lastEdge=0,lastSweep=0,edgeIndex=0,sweepIndex=0,edgeUsed=0,sweepUsed=0;
  let point:PaintPoint={x:aw*.65,y:ah*.35},previousPoint={...point},contact=false;let anchorX=0,anchorY=0;
  let ladderOn=false,ladderCount=0,ladderEvent:{kind:"up"|"down";time:number;x:number;y:number}|null=null,lastSound=0,ladderAnchor:{x:number;y:number}|null=null;let smoothX=-60,smoothY=h*.5,smoothYaw=0;let edgeTotal=0,sweepTotal=0;const wantsTrip=Math.random()<.16,wantsMistake=Math.random()<.36,wantsTear=wantsMistake&&Math.random()<.28;let tripped=false,mistaken=false,artEvent:{kind:"trip"|"mistake"|"tear";time:number}|null=null;
  const beginLadder=(kind:"up"|"down",target=point)=>{if(kind==="up"){ladderAnchor={x:Math.max(43,Math.min(w-43,target.x+pad)),y:Math.max(95,Math.min(h-135,target.y+pad+55))};ladderCount++;}const a=ladderAnchor||{x:point.x+pad,y:point.y+pad};ladderEvent={kind,time:0,x:a.x,y:a.y};};
  const total=(arr:PaintStep[])=>arr.reduce((n,p)=>n+p.length,0);
  const advance=(arr:PaintStep[],target:number,phase:"edge"|"fill")=>{
   let index=phase==="edge"?edgeIndex:sweepIndex,used=phase==="edge"?edgeUsed:sweepUsed;
   if(!mg)return;
   while(index<arr.length&&used<target){
    const q=arr[index],end=phase==="edge"?lastEdge:lastSweep;
    if(!ladderEvent&&q.paint&&!ladderOn&&ladderCount<3&&q.from.y<ah*.30){beginLadder("up",q.from);break}
    if(!ladderEvent&&ladderOn&&(q.from.y>ah*.49||Math.abs(q.from.x+pad-(ladderAnchor?.x??point.x+pad))>95)){beginLadder("down");break}
    if(ladderEvent)break;
    const a=Math.max(0,(used-end)/q.length),b=Math.min(1,(target-end)/q.length);
    const at=(f:number)=>({x:q.from.x+(q.to.x-q.from.x)*f,y:q.from.y+(q.to.y-q.from.y)*f});
    const p0=at(a),p1=at(b);point=p1;
    contact=q.paint;
    if(q.paint){const pen=phase==="edge"?sg:mg;if(pen){pen.strokeStyle=phase==="edge"?"#394b61":"#fff";pen.lineCap="round";pen.lineJoin="round";pen.lineWidth=phase==="edge"?Math.max(1,q.width*.28):q.width;pen.beginPath();pen.moveTo(p0.x,p0.y);pen.lineTo(p1.x,p1.y);pen.stroke()}}
    used=end+b*q.length;
    if(b>=.999999){index++;if(phase==="edge")lastEdge=end+q.length;else lastSweep=end+q.length;used=end+q.length}else break;
   }
   if(phase==="edge"){edgeIndex=index;edgeUsed=used}else{sweepIndex=index;sweepUsed=used}
  };
  if(image){
   const img=new Image();img.crossOrigin="anonymous";img.referrerPolicy="no-referrer";
   timeout=window.setTimeout(()=>{if(alive&&!source)finish()},12000);
   img.onload=()=>{if(!alive)return;try{
    // The supplied image output is square; keep original proportions in the preview.
    if(!mg||!rg)throw Error("Canvas unavailable");
    const ratio=Math.min(aw/img.naturalWidth,ah/img.naturalHeight),iw=img.naturalWidth*ratio,ih=img.naturalHeight*ratio;
    // Analyze a fitted copy so stroke coordinates and displayed pixels align.
    const fit=document.createElement("canvas");fit.width=aw;fit.height=ah;const fg=fit.getContext("2d");if(!fg)throw Error("Canvas unavailable");fg.fillStyle="#0b1c38";fg.fillRect(0,0,aw,ah);fg.drawImage(img,(aw-iw)/2,(ah-ih)/2,iw,ih);
    const fitted=new Image();fitted.onload=()=>{if(!alive)return;try{const contours=imageContours(fitted,aw,ah);steps=paintingSteps(contours,point);sweep=paintSweep(aw,ah,steps.length?steps[steps.length-1].to:point);duration=Math.round(Math.min(85,Math.max(32,28+contours.reduce((n,s)=>n+s.points.length,0)*.05)));edgeTotal=total(steps);sweepTotal=total(sweep);source=fitted;window.clearTimeout(timeout);lastFrame=0}catch{finish()}};fitted.onerror=()=>finish();fitted.src=fit.toDataURL("image/png");
   }catch{finish()}};
   img.onerror=()=>{if(alive)finish()};img.src=image;
  }
  const tick=(now:number)=>{
   if(!alive||skipped.current)return;
   try{
   // Painting is a decorative reveal: cap expensive layout and compositing work at ~30 FPS.
   if(lastFrame&&now-lastFrame<32){raf=requestAnimationFrame(tick);return;}
   const frameDelta=lastFrame?Math.min(100,Math.max(0,now-lastFrame)):0;lastFrame=now;
   if(pauseRef.current||document.hidden){raf=requestAnimationFrame(tick);return;}
   if(source){if(artEvent){artEvent.time+=frameDelta/1000;const length=artEvent.kind==="tear"?4.2:artEvent.kind==="mistake"?2.3:1.25;if(artEvent.time>=length){if(artEvent.kind==="tear"){sg.clearRect(0,0,aw,ah);mg.clearRect(0,0,aw,ah);edgeIndex=sweepIndex=edgeUsed=sweepUsed=lastEdge=lastSweep=0;elapsedActive=duration*.075;}artEvent=null;}}else if(ladderEvent){ladderEvent.time+=frameDelta/1000;if(ladderEvent.time>=3.6){ladderOn=ladderEvent.kind==="up";if(!ladderOn)ladderAnchor=null;ladderEvent=null;}}else elapsedActive+=frameDelta/1000;}
   const t=(now-begin)/1000;g.clearRect(0,0,w,h);
   const bg=g.createRadialGradient(w*.5,h*.35,20,w*.5,h*.5,w*.8);bg.addColorStop(0,"#1b3a60");bg.addColorStop(1,"#07152c");g.fillStyle=bg;g.fillRect(0,0,w,h);
   g.strokeStyle="#5b83b655";g.lineWidth=1;g.strokeRect(pad,pad,aw,ah);
   let yaw=Math.PI,brush=false,walking=false,rx=point.x+pad,ry=point.y+pad;contact=false;
   if(source&&mg&&rg){
    const elapsed=elapsedActive,progress=Math.min(1,elapsed/duration);
    if(progress>=1){playKlinSound("done");finish();return;}
    let label="Thinking about your image…";
    const edge=Math.max(0,Math.min(1,(progress-.075)/.355));
    const color=Math.max(0,Math.min(1,(progress-.46)/.49));
    if(!artEvent&&progress>=.075&&edgeUsed<edgeTotal)advance(steps,edgeTotal*artistProgress(edge,4),"edge");
    if(!artEvent&&progress>=.46&&sweepUsed<sweepTotal)advance(sweep,sweepTotal*artistProgress(color,5),"fill");
    if(progress>=.95){if(ladderOn&&!ladderEvent)beginLadder("down");mg.fillStyle="#fff";mg.fillRect(0,0,aw,ah)}
    // Pencil contours appear on paper before actual image colors are painted over them.
    g.fillStyle="#eef2f5";g.fillRect(pad,pad,aw,ah);g.drawImage(sketch,pad,pad);
    rg.clearRect(0,0,aw,ah);rg.globalCompositeOperation="source-over";rg.drawImage(source,0,0,aw,ah);rg.globalCompositeOperation="destination-in";rg.drawImage(mask,0,0);rg.globalCompositeOperation="source-over";g.drawImage(rendered,pad,pad);
    rx=point.x+pad;ry=point.y+pad;
    if(progress<.045){const fly=Math.min(1,progress/.045),a=fly*Math.PI/2;rx=-55+(rx+55)*Math.sin(a);ry+=35*Math.cos(a);yaw=Math.PI/2+a;walking=true;label="Approaching canvas…";}
    else if(progress<.075){yaw=Math.PI-.35*Math.sin(t*1.8);ry-=4+Math.sin(t*2)*3;}
    else if(progress<.43){brush=contact&&(edge*4)%1<.8;walking=!brush&&Math.hypot(point.x-previousPoint.x,point.y-previousPoint.y)>.1;label=brush?"Sketching outlines…":walking?"Moving to the next outline…":"Inspecting the sketch…";}
    else if(progress<.46){yaw=Math.PI-.65;rx-=20;ry-=8;label="Choosing colors…";}
    else if(progress<.95){brush=contact&&(color*5)%1<.8;walking=!brush&&Math.hypot(point.x-previousPoint.x,point.y-previousPoint.y)>.1;label=brush?(progress>.81?"Adding color and details…":"Coloring inside the image…"):walking?"Moving to the next section…":"Checking the colors…";}
    else {const exit=Math.max(0,Math.min(1,(progress-.95)/.05));yaw=Math.PI-Math.PI/2*exit;rx=point.x+pad+(w+120-point.x-pad)*exit*exit;ry=point.y+pad+(-120-point.y-pad)*exit*exit;walking=true;brush=false;label="Finishing touches…";}
    if(ladderOn&&ladderAnchor&&!ladderEvent&&progress<.95){rx=ladderAnchor.x;ry=ladderAnchor.y-35;}
    if(ladderEvent){const event=ladderEvent;brush=false;walking=false;rx=event.x;const lift=event.kind==="up"?1-Math.max(0,Math.min(1,(event.time-1)/2.6)):Math.max(0,Math.min(1,event.time/2.6));ry=event.y-35+lift*108;const travel=event.kind==="up"?Math.max(0,1-event.time):Math.max(0,(event.time-2.6));rx+=travel*(event.kind==="up"?-46:65);yaw=Math.PI;label=event.kind==="up"?(event.time<1?"Unfolding ladder…":"Climbing ladder…"):(event.time<2.6?"Climbing down…":"Folding ladder…");}
    if(!ladderOn&&!ladderEvent&&!artEvent){if(wantsTrip&&!tripped&&progress>.023&&progress<.075){tripped=true;artEvent={kind:"trip",time:0}}else if(wantsMistake&&!mistaken&&progress>.19&&progress<.39){mistaken=true;artEvent={kind:wantsTear?"tear":"mistake",time:0}}}
    if(artEvent){const a=artEvent;brush=false;walking=false;yaw=Math.PI-.35;label=a.kind==="trip"?"Catching his balance…":a.kind==="tear"?a.time<1.3?"Oops, the paper tore…":a.time<2.8?"Replacing the paper…":"Trying again…":"Fixing a sketch mistake…";if(a.kind==="mistake"||a.kind==="tear"){g.save();if(a.time<1.1){g.strokeStyle="#a44855";g.lineWidth=4;g.beginPath();g.moveTo(rx-15,ry);g.lineTo(rx+10,ry-14);g.lineTo(rx-8,ry+16);g.stroke()}if(a.kind==="tear"&&a.time>=.8){const q=Math.min(1,(a.time-.8)/1.3);g.strokeStyle="#15283c";g.lineWidth=3;g.beginPath();g.moveTo(w*.45,pad);for(let j=1;j<=10;j++)g.lineTo(w*.45+(j%2?9:-9),pad+ah*j/10*q);g.stroke();if(a.time>1.8){g.fillStyle="#11243b";g.fillRect(pad,pad,aw,ah);g.fillStyle="#eef2f5";const rise=Math.min(1,(a.time-2.4)/1.2);if(rise>0)g.fillRect(pad,pad+ah*(1-rise),aw,ah*rise)}}g.restore()}}
    if(label!==lastPhase){lastPhase=label;setPhase(label);}

   }else{
    // Do not draw imaginary outlines before the actual image arrives.
    const entrance=Math.min(1,t/.9);rx=-45+(w*.67+45)*(1-Math.pow(1-entrance,3));ry=h*.44+Math.sin(t*2.5)*6;
    yaw=Math.PI*Math.min(1,Math.max(0,(t-.85)/.85));brush=t>1.65;
    g.fillStyle="#bcd9fa";g.font="500 15px system-ui";g.textAlign="center";g.fillText("Generating animation…",w/2,h-40);
   }
   if(robotRef.current){
    const el=robotRef.current,dx=point.x-previousPoint.x;previousPoint={...point};
    if(walking&&Math.abs(dx)>1&&elapsedActive/duration>.075&&elapsedActive/duration<.95)yaw=dx>0?Math.PI/2:Math.PI*1.5;
    if(brush)yaw=Math.PI-.48;
    const scene=el.querySelector<HTMLElement>(".klin-robot-scene"),mode=artEvent?(artEvent.kind==="trip"?"trip":"think"):ladderEvent?(ladderEvent.kind==="up"&&ladderEvent.time<1||ladderEvent.kind==="down"&&ladderEvent.time>2.6?"carry":"climb"):brush?"paint":walking?"walk":"think";
    if(scene){if(scene.dataset.mode!==mode)scene.dataset.mode=mode;const expression=artEvent?"think":elapsedActive/duration>=.95?"proud":brush?(elapsedActive/duration>.46?"happy":"focus"):"think";if(scene.dataset.expression!==expression)scene.dataset.expression=expression;}
    const blend=1-Math.exp(-frameDelta/90);smoothX+=(rx-smoothX)*blend;smoothY+=(ry-smoothY)*blend;const delta=Math.atan2(Math.sin(yaw-smoothYaw),Math.cos(yaw-smoothYaw));smoothYaw+=delta*blend;el.style.visibility="visible";el.style.left=(smoothX/w*100)+"%";el.style.top=(smoothY/h*100)+"%";
    if(!brush||ladderOn||ladderEvent){anchorX*=.7;anchorY*=.7;}
    const canvasWidth=canvas.getBoundingClientRect().width;const robotScale=Math.max(.35,canvasWidth/480*.72);const pose="translate(-50%, -50%) scale("+robotScale+") rotateY("+smoothYaw+"rad)";
    el.style.transform="translate("+anchorX+"px,"+anchorY+"px) "+pose;
    if(brush&&!ladderOn&&!ladderEvent){const tip=el.querySelector<HTMLElement>(".klin-brush-tip");if(tip){
     const bounds=canvas.getBoundingClientRect(),r=tip.getBoundingClientRect();
     const tx=bounds.left+rx/w*bounds.width,ty=bounds.top+ry/h*bounds.height;
     anchorX=Math.max(-150,Math.min(150,anchorX+Math.max(-8,Math.min(8,tx-(r.left+r.width/2)))));anchorY=Math.max(-150,Math.min(150,anchorY+Math.max(-8,Math.min(8,ty-(r.top+r.height/2)))));
     el.style.transform="translate("+anchorX+"px,"+anchorY+"px) "+pose;
    }}
    if((ladderOn||ladderEvent)&&ladderAnchor){const event=ladderEvent;let center=ladderAnchor.x,top=ladderAnchor.y,open=1,height=117;
     const carrying=event&&(event.kind==="up"?event.time<1:event.time>2.6);
     if(carrying&&event){const bounds=canvas.getBoundingClientRect(),grips=Array.from(el.querySelectorAll<HTMLElement>(".klin-banner-grip")).map(n=>n.getBoundingClientRect());if(grips.length===2){const gx=(grips[0].left+grips[1].left)/2,gy=(grips[0].top+grips[1].top)/2;const progress=event.kind==="up"?event.time:1-(event.time-2.6);const blend=Math.max(0,Math.min(1,progress));center=(gx-bounds.left)*w/Math.max(1,bounds.width)*(1-blend)+ladderAnchor.x*blend;top=(gy-bounds.top)*h/Math.max(1,bounds.height)*(1-blend)+ladderAnchor.y*blend;open=.13+.87*blend;height=65+52*blend;}}
     drawArtistLadder(g,center,top,height,open);}
    if(companionSoundEnabled()&&now-lastSound>(brush?220:450)&&(brush||walking||ladderEvent||artEvent)){lastSound=now;playKlinSound(artEvent?"trip":ladderEvent?"ladder":walking?"step":elapsedActive/duration<.43?"pencil":"brush");}
   }
   raf=requestAnimationFrame(tick);
   }catch{finish()}
  };
  watchdog=window.setTimeout(finish,310000);
  raf=requestAnimationFrame(tick);
  return()=>{alive=false;cancelAnimationFrame(raf);window.clearTimeout(timeout);window.clearTimeout(watchdog)};
 },[image,reveal]);
 return <div style={{position:"relative",overflow:"hidden",borderRadius:19,background:"#0b1c38"}}>
  {!done&&<><div style={{position:"relative",aspectRatio:"1",overflow:"hidden"}}><canvas ref={canvasRef} aria-label="Klinie painting animation" style={{display:"block",width:"100%",height:"auto",aspectRatio:"1"}}/><div ref={robotRef} aria-hidden="true" style={{position:"absolute",visibility:"hidden",left:"50%",top:"50%",width:108,pointerEvents:"none",transformStyle:"preserve-3d",perspective:500}}><ArtistRobot paused={paused}/></div></div><div role="status" aria-live="polite" style={{padding:"10px 12px",minHeight:40,color:"#e2edff",fontSize:13}}>{paused?"Animation paused":phase}</div></>}
  {image&&done&&!failed&&<img ref={imgRef} src={image} alt={alt||"Generated image"} referrerPolicy="no-referrer" onLoad={()=>notify.current?.()} onError={()=>setFailed(true)} style={{display:"block",width:"100%",height:"auto"}}/>}
  {image&&failed&&<p role="status" style={{padding:12}}>Image preview unavailable. Use the original download link below.</p>}
  {image&&!done&&<button type="button" aria-pressed={soundEnabled} onClick={toggleSound} style={{display:"block",margin:"0 10px 8px auto",padding:"7px 10px",borderRadius:10,background:"#102c50",color:"#e7f3ff",border:"1px solid #42628a",fontSize:11}}>{soundEnabled?"Mute drawing sounds":"Enable drawing sounds"}</button>}{soundError&&<p role="status" style={{fontSize:12,padding:8}}>{soundError}</p>}
  {image&&!done&&<div style={{display:"flex",justifyContent:"flex-end",padding:"0 10px 10px"}}><button type="button" onClick={()=>{skipped.current=true;setDone(true)}} style={{padding:"8px 12px",borderRadius:12,background:"#102c50",color:"#e7f3ff",border:"1px solid #42628a",fontSize:13}}>Skip animation</button></div>}
 </div>;
}


type CreationPromotion={id:string;headline:string;message:string;destination:string;company_name?:string;duration_seconds?:number;image_urls?:string[];video_url?:string|null;house?:boolean};
const EXTERNAL_RECOMMENDATIONS:CreationPromotion[]=[
 {id:"klin-games",headline:"Play with your friends",company_name:"Klin",message:"Try the avatar playground and invite friends with a room code.",destination:"/games",house:true,duration_seconds:16},
 {id:"klin-avatar",headline:"Design your own avatar",company_name:"Klin",message:"Explore 240 styles and draw your own shirt.",destination:"/avatar-shop",house:true,duration_seconds:16},
 {id:"klin-ads",headline:"Make your own advertisement",company_name:"Klin",message:"Create a campaign draft with images, video and a company banner.",destination:"/ads",house:true,duration_seconds:16},
 {id:"klin-social",headline:"Share your creations",company_name:"Klin",message:"Discover creator projects and give feedback in Klin Social.",destination:"/social",house:true,duration_seconds:16},
 {id:"klin-work",headline:"Plan your next business",company_name:"Klin",message:"Explore the work tools and prepare project estimates.",destination:"/work",house:true,duration_seconds:16},
 {id:"klin-video",headline:"Create a short video",company_name:"Klin",message:"Describe your video and check generation availability.",destination:"/chat",house:true,duration_seconds:16},
 {id:"klin-images",headline:"Create images with Klin",company_name:"Klin",message:"Turn your ideas into artwork and watch Klinie paint.",destination:"/chat",house:true,duration_seconds:16},
 {id:"klin-rewards",headline:"Earn Gems",company_name:"Klin",message:"Complete daily quests and celebrate milestones.",destination:"/rewards",house:true,duration_seconds:16},
 {id:"klin-shop",headline:"Explore Klin Shop",company_name:"Klin",message:"Discover marketplace listings and projects.",destination:"/shop",house:true,duration_seconds:16},
 {id:"youtube",headline:"YouTube",message:"Discover videos and creators.",destination:"https://www.youtube.com/",duration_seconds:15},
 {id:"tiktok",headline:"TikTok",message:"Discover short videos and creators.",destination:"https://www.tiktok.com/",duration_seconds:15}
];
function useCreationPromotion(paused:boolean){
 const [sponsor,setSponsor]=useState<CreationPromotion|null>(null),[slot,setSlot]=useState(0),[elapsed,setElapsed]=useState(0);
 useEffect(()=>{let alive=true;void fetch("/api/promotions",{cache:"no-store"}).then(async r=>{if(!r.ok)return;const d=await r.json();if(alive&&d.sponsor&&typeof d.sponsor.headline==="string"&&typeof d.sponsor.message==="string"&&typeof d.sponsor.destination==="string"&&d.sponsor.destination.startsWith("https://")){setSponsor(d.sponsor);setElapsed(0)}}).catch(()=>{});return()=>{alive=false}},[]);
 useEffect(()=>{setSlot(Math.floor(Math.random()*EXTERNAL_RECOMMENDATIONS.length))},[]);
 const card=sponsor||EXTERNAL_RECOMMENDATIONS[slot],duration=Math.max(15,Math.min(180,card.duration_seconds||15));
 useEffect(()=>{if(paused)return;const timer=window.setInterval(()=>{if(!document.hidden)setElapsed(t=>t+1)},1000);return()=>window.clearInterval(timer)},[paused]);
 useEffect(()=>{if(elapsed>=duration){setSponsor(null);setSlot(i=>(i+1)%EXTERNAL_RECOMMENDATIONS.length);setElapsed(0)}},[elapsed,duration]);
 return {sponsor,card,elapsed,duration,paused};
}
function BannerPerformance({name,elapsed,paused}:{name:string;elapsed:number;paused:boolean}){
 const stage=useRef<HTMLDivElement>(null),flag=useRef<HTMLDivElement>(null),last=useRef({x:0,y:0,w:50});
 useEffect(()=>{let frame=0;const tick=()=>{const el=stage.current,b=flag.current;if(!el||!b)return;const box=el.getBoundingClientRect(),grips=Array.from(el.querySelectorAll<HTMLElement>(".klin-banner-grip"));if(grips.length===2&&elapsed<3){const a=grips[0].getBoundingClientRect(),z=grips[1].getBoundingClientRect();last.current={x:Math.min(a.left,z.left)-box.left,y:(a.top+z.top)/2-box.top,w:Math.max(34,Math.abs(a.left-z.left))}}const {x,y,w}=last.current;b.style.left=x+"px";b.style.top=(elapsed>=3?box.height-40:y)+"px";b.style.width=w+"px";frame=requestAnimationFrame(tick)};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[elapsed,paused]);
 return <div ref={stage} style={{height:132,position:"relative",overflow:"hidden",perspective:420}}><div style={{position:"absolute",left:elapsed===0?"24%":"50%",top:0,width:108,height:146,transition:paused?"none":"left .9s ease-in-out",transform:"translateX(-50%) scale(.66)",transformOrigin:"50% 20%"}}><ArtistRobot companion paused={paused} mood={elapsed>=2?"bannerdown":"banner"}/></div><div ref={flag} style={{position:"absolute",height:40,transition:"top .8s ease",zIndex:3,pointerEvents:"none"}}><div style={{height:4,borderRadius:2,background:"linear-gradient(#d6f6ff,#365b81)"}}/><div className="klin-cloth-ripple" style={{padding:"4px 2px",background:"linear-gradient(110deg,#124777,#54bad6,#164b88)",border:"1px solid #8fdef8",fontSize:10,textAlign:"center",overflowWrap:"anywhere",transformOrigin:"top",animation:paused?"none":"klinClothRipple 1.2s ease-in-out infinite"}}>{name}</div></div></div>
}

function PromotionCard({sponsor,card,elapsed=0,duration=15,paused=false}:{sponsor:CreationPromotion|null;card:CreationPromotion;elapsed?:number;duration?:number;paused?:boolean}){
 const video=useRef<HTMLVideoElement>(null),banner=elapsed<4,images=Array.isArray(card.image_urls)?card.image_urls.filter(x=>typeof x==="string"&&x.startsWith("https://")):[];
 useEffect(()=>{const v=video.current;if(!v)return;if(paused||document.hidden)v.pause();else void v.play().catch(()=>{})},[paused,card.id,elapsed]);
 return <aside className="klin-promo-motion" aria-label={sponsor?"Sponsored":card.house?"Klin feature":"External recommendation"} style={{animation:paused?"none":"klinPromoEnter .35s ease-out",display:"grid",gap:7,padding:"10px 12px",background:"#102542",border:"1px solid #385b80",borderRadius:12,overflow:"hidden"}}>
 <style>{ROBOT_CSS}</style><small style={{color:"#a8bbd2"}}>{sponsor?"Sponsored":card.house?"Klin feature · house promotion":"External recommendation · unpaid"} · {Math.max(0,duration-elapsed)}s</small>
 {banner?<BannerPerformance key={card.id} name={card.company_name||card.headline} elapsed={elapsed} paused={paused}/>:<>{images.length>0&&<img src={images[Math.floor(Math.max(0,elapsed-4)/5)%images.length]} referrerPolicy="no-referrer" alt={card.company_name||card.headline} style={{width:"100%",maxHeight:160,objectFit:"contain",borderRadius:9}}/>}{card.video_url?.startsWith("https://")&&<video ref={video} src={card.video_url} muted playsInline controls preload="metadata" style={{width:"100%",maxHeight:170,borderRadius:9}}/>}{card.house&&<HousePromoVideo key={card.id} id={card.id} paused={paused}/>}{card.house&&!images.length&&<div style={{display:"flex",alignItems:"center",gap:8,background:"#173b5b",padding:12,borderRadius:10}}><KlinGem size={38}/><img src="/klin-logo.svg" alt="Klin" style={{width:76,maxHeight:40}}/></div>}</>}
 <strong>{card.headline}</strong><span style={{fontSize:12}}>{card.message}</span><a href={card.destination} target={card.house?undefined:"_blank"} rel={sponsor?"noopener noreferrer sponsored":"noopener noreferrer"} style={{color:"#b7dcff",fontSize:13}}>Visit {card.company_name||card.headline}</a></aside>
}

function CreationLoading({kind,stage,paused=false}:{kind:"image"|"video";stage:"preparing"|"generating"|"finishing";paused?:boolean}){
 const image=kind==="image";
 const promotion=useCreationPromotion(paused);const {sponsor,card}=promotion;
 const title=paused?"Chat resumed · creation continues":stage==="preparing"?"Preparing creation…":stage==="finishing"?"Generating animation…":image?"Generating image & animation…":"Generating animation…";
 return <div role="status" aria-live="polite" style={{display:"grid",gap:9}} className={paused?"klin-creation-paused":undefined}>
  <div className="klin-creation-preview" aria-hidden="true" style={{position:"relative",overflow:"hidden",isolation:"isolate",aspectRatio:image?"1":"16/9",borderRadius:22,background:"#102440",border:"1px solid #345879"}}>
   <div className="klin-creation-aura" style={{position:"absolute",inset:"-35%",background:"conic-gradient(from 40deg,#0b1834,#365c9a,#75a6c8,#1a345f,#0b1834)",filter:"blur(52px)",opacity:.5,animation:"klinMediaOrbit 9s linear infinite"}}/>
   <div style={{position:"absolute",inset:14,border:"1px solid #b8d6ff30",borderRadius:15,overflow:"hidden",background:"linear-gradient(145deg,#08182c88,#41669333)"}}>
    <div className="klin-creation-shimmer" style={{position:"absolute",inset:0,background:"linear-gradient(110deg,transparent 25%,#b5dbff42 48%,transparent 70%)",animation:"klinCreationSweep 2.8s ease-in-out infinite"}}/>
    <div style={{position:"absolute",inset:0,perspective:620,overflow:"hidden"}}>
     <div style={{position:"absolute",left:0,right:0,bottom:0,height:"32%",background:"linear-gradient(180deg,#132b49,#071426)",borderTop:"1px solid #82b8e04d"}}/>
     <div style={{position:"absolute",top:"8%",left:"8%",right:"8%",padding:"7px 12px",textAlign:"center",borderRadius:10,background:"#0c1c35cc",border:"1px solid #9bc6e155",boxShadow:"0 4px 16px #040a1688",color:"#e4f0ff"}}><small style={{display:"block",fontSize:10,letterSpacing:1,color:"#aac4e0"}}>{sponsor?"SPONSORED":card.house?"KLIN FEATURE":"EXTERNAL RECOMMENDATION"}</small><strong style={{fontSize:13,display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{card.headline}</strong></div>
     <WalkingRobot paused={paused}/>
    </div>
   </div>
  </div>
  <div style={{display:"flex",alignItems:"center",gap:9,color:"#e5efff",fontSize:14}}><span className="klin-creation-spinner" aria-hidden="true" style={{width:12,height:12,border:"2px solid #345a83",borderTopColor:"#c7e6ff",borderRadius:"50%",animation:"klinMediaOrbit 1s linear infinite"}}/>{title}</div>
  <small style={{color:"#9cb6d2"}}>{stage==="preparing"?"Checking availability":stage==="finishing"?"Preparing the finished result":"Creating your media…"}</small>
  <PromotionCard {...promotion}/>
 </div>;
}


/* Private animation smoke test. This is explicitly a sample, not an AI-generated
   answer, and it never reserves Gems or calls a provider. */
export function PrivateCreationTest(){
 const [run,setRun]=useState(0);
 const sample="data:image/svg+xml;charset=utf-8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#142c53"/><stop offset=".65" stop-color="#d898a0"/><stop offset="1" stop-color="#f0bc90"/></linearGradient><linearGradient id="l" x2="0" y2="1"><stop stop-color="#537e93"/><stop offset="1" stop-color="#142c48"/></linearGradient></defs><rect width="720" height="720" fill="url(#s)"/><circle cx="518" cy="226" r="77" fill="#f5d5a2"/><path d="M0 424L156 190 290 375 392 258 602 453 720 348V720H0Z" fill="#375477"/><path d="M156 190L99 279 151 259 184 286 204 263Z M392 258L346 327 389 308 425 333 444 307Z" fill="#e2eaf1"/><path d="M0 440Q186 368 348 458T720 425V720H0Z" fill="#203c55"/><path d="M0 516Q210 465 361 522T720 483V720H0Z" fill="url(#l)"/><path d="M500 544Q590 525 659 545M457 582Q567 562 702 587M67 634Q180 607 300 630" fill="none" stroke="#c2c3b1" stroke-opacity=".65" stroke-width="5" stroke-linecap="round"/><g fill="#122b3d"><path d="M75 572L126 431 177 572H144V621H108V572Z"/><path d="M15 632L57 502 99 632H73V674H41V632Z"/><path d="M574 615L624 456 674 615H642V671H606V615Z"/></g></svg>');
 return <div style={{display:"grid",gap:8,maxWidth:360,width:"100%"}}><button type="button" onClick={()=>setRun(n=>n+1)} style={{border:"1px solid #42628a",borderRadius:10,padding:"8px 12px",background:"#17365a",color:"#e7f3ff"}}>{run?"Replay sample animation":"Test painting animation (free sample)"}</button>{run>0&&<><small>Sample artwork only — no AI request or Gem charge.</small><KliniePaintAnimation key={run} image={sample} alt="Sample mountain lake artwork" reveal/></>}</div>;
}

export default function ChatCreation({request,id,onBalance,autoCost,onAutoStart,onGrow,onActivity,onOil,paused=false,skipAnimation=false}:{request:CreationRequest;id:string;onBalance:()=>void;autoCost?:number;onAutoStart?:()=>void;onGrow?:()=>void;onActivity?:(id:string,active:boolean)=>void;onOil?:(reason:"gems"|"capacity"|"refilled")=>void;paused?:boolean;skipAnimation?:boolean}){
 const [savedFallback,setSavedFallback]=useState<string|null>(null);
 const localArt=request.libraryArtId||savedFallback;
 const media=!localArt&&!request.sharedArtId&&(request.kind==="image"||request.kind==="video");
 const [data,setData]=useState<MediaStatus|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[quote,setQuote]=useState<null|{project:{id:string;title:string};quote:{estimated_active_hours:number;estimated_total_low_usd:number;estimated_total_high_usd:number}}>(null);
 const [features,setFeatures]=useState(1),[integrations,setIntegrations]=useState(0),[assets,setAssets]=useState(0);
 const lock=useRef(false),autoAttempt=useRef(false),loadSequence=useRef(0);
 const [paintReveal,setPaintReveal]=useState(false),[paintingDone,setPaintingDone]=useState(false);
 async function load(){const seq=++loadSequence.current;try{const r=await fetch("/api/creative/generate?id="+encodeURIComponent(id),{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);if(seq===loadSequence.current)setData(d)}catch(e){if(seq===loadSequence.current&&!lock.current)setNotice("Unable to check creation status. Please try again.")}}
 useEffect(()=>{if(media&&request.prompt)void load()},[id,media,request.prompt]);
 const job=data?.jobs[0];const [paintingUrl,setPaintingUrl]=useState<string|null>(null);
 useEffect(()=>{if(job?.state==="ready"&&job.url)setPaintingUrl(current=>current||job.url||null)},[job?.state,job?.url]);
 const cost=request.kind==="image"?data?.imageCost:data?.videoCost;
 const requiresPurchase=request.kind==="video"&&data?.videoPurchasedOnly===true&&cost!==undefined&&(data.purchasedGems??0)<cost;
 const providerReady=request.kind==="image"?(data?.imageShared??data?.shared):(data?.videoShared??data?.shared);
 async function generate(){if(lock.current||!providerReady||cost===undefined||job||requiresPurchase)return;lock.current=true;setBusy(true);if(request.kind==="image"){setPaintReveal(true);setPaintingDone(false)}setNotice("");try{const r=await fetch("/api/creative/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,kind:request.kind,prompt:request.prompt,own:false,confirmed:true,expected_cost:cost,...(request.sourceImageId?{source_image_id:request.sourceImageId,allow_canva_source:true}:request.sharedSourceId?{shared_source_id:request.sharedSourceId,allow_canva_source:true}:{})})});const d=await r.json();if(r.ok&&typeof d.libraryArtId==="string"){setSavedFallback(d.libraryArtId);onOil?.("refilled");return;}if(!r.ok){if(r.status===402)onOil?.("gems");else if(r.status===429&&d.reason==="capacity")onOil?.("capacity");throw Error(d.error||"Image service temporarily unavailable.");}onOil?.("refilled");setNotice("Created · "+d.cost+" Gems used.");}catch(e){setNotice(e instanceof Error?e.message:"Generation unavailable. Check the status before retrying.")}finally{await load();onBalance();lock.current=false;setBusy(false)}}
 async function buildQuote(){if(lock.current||quote)return;lock.current=true;setBusy(true);setNotice("");try{const r=await fetch("/api/builder/quotes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:request.prompt.slice(0,120),description:request.prompt,project_type:request.kind,feature_count:features,integrations_count:integrations,asset_count:assets})});const d=await r.json();if(!r.ok)throw Error(d.error||"Unable to estimate project.");setQuote(d);setNotice("Quote saved. No payment collected and no build started.");}catch(e){setNotice("Sorry, I’m having trouble right now. Try again later.")}finally{lock.current=false;setBusy(false)}}
 useEffect(()=>{if(!media||!request.prompt||request.sourceImageId||request.sharedSourceId||autoCost===undefined||requiresPurchase||!providerReady||cost!==autoCost||job||autoAttempt.current)return;autoAttempt.current=true;onAutoStart?.();void generate()},[media,request.prompt,autoCost,data,cost,job]);
 useEffect(()=>{if(!media||job?.state==="ready"||(!busy&&job?.state!=="reserved"))return;const timer=setInterval(()=>void load(),3500);return()=>clearInterval(timer)},[media,job?.state,busy,id]);
 const active=Boolean(media&&request.prompt&&(busy||job?.state==="reserved"||(!request.sourceImageId&&!request.sharedSourceId&&!requiresPurchase&&autoCost!==undefined&&!notice&&!job&&(!data||(providerReady&&cost===autoCost)))||(job?.state==="ready"&&job.url&&paintReveal&&!paintingDone&&!skipAnimation)));
 useEffect(()=>{onActivity?.(id,active);return()=>onActivity?.(id,false)},[id,active,onActivity]);
 useEffect(()=>{if(media)onGrow?.()},[busy,job?.state,job?.url,media,onGrow]);
 if(!request.prompt)return null;
 if(localArt){const url="/api/art-library/"+encodeURIComponent(localArt);return <section className="klin-inline-media"><p>Saved Klin illustration · adjusted background and framing · no generation charge.</p><img src={url} alt="Matching saved Klin illustration" style={{maxWidth:"100%",borderRadius:12}}/><a href={url} download>Save artwork</a></section>;}
 if(request.sharedArtId){const url="/api/art-library/shared/"+encodeURIComponent(request.sharedArtId);return <section className="klin-inline-media"><p>Reused approved shared artwork · no generation charge.</p><img src={url} alt={request.prompt} style={{maxWidth:"100%",borderRadius:12}}/><a href={url} download>Save artwork</a><p>Ask for a change to edit this original, or ask for a new image.</p></section>;}
 if(media){
   const waiting=busy||job?.state==="reserved"||(!data&&!notice)||(!request.sourceImageId&&!request.sharedSourceId&&!requiresPurchase&&autoCost!==undefined&&!!providerReady&&cost===autoCost&&!job&&!autoAttempt.current);
   return <section className="klin-inline-media" aria-label={creationLabel(request.kind)+" generation"} style={{width:"min(100%,440px)",display:"grid",gap:8,marginTop:9,color:"#eaf4ff"}}>
     <style>{`@keyframes klinCubeSpin{from{transform:rotateX(-18deg) rotateY(0deg)}to{transform:rotateX(-18deg) rotateY(360deg)}} @keyframes klinMediaOrbit{to{transform:rotate(360deg)}} @keyframes klinCreationSweep{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}} @keyframes klinCreationFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}} .klin-creation-paused .klin-creation-cube,.klin-creation-paused .klin-creation-aura,.klin-creation-paused .klin-creation-shimmer,.klin-creation-paused .klin-creation-float,.klin-creation-paused .klin-creation-spinner{animation-play-state:paused!important} @media(prefers-reduced-motion:reduce){.klin-creation-cube,.klin-media-glow,.klin-creation-spinner,.klin-creation-aura,.klin-creation-shimmer,.klin-creation-float{animation:none!important}}`}</style>
     {request.kind==="image"&&(request.sourceImageId||request.sharedSourceId)&&<p style={{fontSize:12}}>Editing your saved original. Confirming permits processing of that image by the selected external service when needed.</p>}
     {job?.state==="ready"&&job.url?<><div style={{borderRadius:19,overflow:"hidden",background:"#102542"}}>{request.kind==="image"?<KliniePaintAnimation image={paintingUrl||job.url} alt={request.prompt} reveal={paintReveal&&!skipAnimation} paused={paused} onComplete={()=>setPaintingDone(true)} onLoad={()=>onGrow?.()}/>:<video src={job.url} controls playsInline onLoadedMetadata={()=>onGrow?.()} style={{display:"block",width:"100%",height:"auto"}}/>}</div><div style={{display:"flex",justifyContent:"space-between",fontSize:12,color:"#b1c7e2"}}><span><KlinGem size={15}/> {job.cost} Gems</span><a href={job.url} target="_blank" rel="noopener noreferrer">Open or download</a></div></>:waiting?<>{skipAnimation?<p role="status" style={{padding:12}}>Generating your {request.kind}. Animation skipped; generation continues.</p>:<CreationLoading paused={paused} kind={request.kind==="image"?"image":"video"} stage={job?.state==="ready"?"finishing":busy||job?.state==="reserved"?"generating":"preparing"}/>}<small>{cost!==undefined&&<KlinGem size={16}/>} {cost===undefined?"Checking availability":cost+" Gems"}{request.kind==="video"?" · "+(data?.videoSeconds??3)+"-second plan clip":""}</small></>:job?.state==="ready"?<><p>Creation saved.</p><button type="button" onClick={()=>void load()}>Load media</button></>:job?<p role="status">No finished result is available. Your previous artwork remains unchanged. Start a new request when capacity is available.</p>:<>{requiresPurchase?<VideoCheckout balance={data?.purchasedGems??0} required={cost??30}/>:data&&!providerReady?<p>Generation is unavailable right now.</p>:data&&cost!==undefined?<button type="button" onClick={()=>void generate()}>{(request.sourceImageId||request.sharedSourceId)?"Edit original":"Create "+request.kind} · {cost} Gems</button>:<button type="button" onClick={()=>void load()}>Check availability</button>}</>}
     {notice&&!waiting&&job?.state!=="ready"&&<p role="status">{notice}</p>}
   </section>;
 }
 return <section className="klin-message-draft" style={{maxWidth:"100%",minWidth:0}}><strong>Prepare {creationLabel(request.kind)}</strong><p>{request.prompt}</p>{<><p>Project estimate only. Automatic execution is not enabled.</p>{!quote?<><label>Features<input type="number" min={0} max={100} value={features} onChange={e=>setFeatures(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><label>Integrations<input type="number" min={0} max={100} value={integrations} onChange={e=>setIntegrations(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><label>Assets<input type="number" min={0} max={100} value={assets} onChange={e=>setAssets(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><button type="button" disabled={busy} onClick={()=>void buildQuote()}>{busy?"Estimating…":"Estimate and save project"}</button></>:<p>{quote.project.title}: {quote.quote.estimated_active_hours} active hours; estimated ${quote.quote.estimated_total_low_usd}–${quote.quote.estimated_total_high_usd}. No build started.</p>}</>}{notice&&<p role="status">{notice}</p>}</section>
}
