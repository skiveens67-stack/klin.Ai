"use client";
import {useEffect,useRef,useState} from "react";
import {creationLabel,type CreationRequest} from "@/lib/klin-creation-intent";
type Job={id:string;state:string;cost:number;url?:string|null};
type MediaStatus={jobs:Job[];shared:boolean;imageCost:number;videoCost:number;imageLimit?:number;videoLimit?:number;sharedImageLimit?:number;sharedVideoLimit?:number};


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
/* Articulated CSS 3D robot. Every body part has six faces; the shoulder,
   elbow, hip and knee are independent pivots in the same 3D scene. */
// A small software-rendered 3D character. All shells are curved meshes with
// real front/side/back surfaces, articulated joints and directional lighting.
type RobotVec=[number,number,number];
type RobotFace={p:RobotVec[];z:number;color:string};
const robotMesh:RobotVec[][]=(()=>{
 const faces:RobotVec[][]=[],rings=8,segments=14;
 const at=(r:number,s:number):RobotVec=>{const a=Math.PI*r/rings,b=2*Math.PI*s/segments;return [Math.sin(a)*Math.cos(b),-Math.cos(a),Math.sin(a)*Math.sin(b)]};
 for(let r=0;r<rings;r++)for(let s=0;s<segments;s++)faces.push([at(r,s),at(r,s+1),at(r+1,s+1),at(r+1,s)]);
 return faces;
})();
const rv=(x:number,y:number,z:number):RobotVec=>[x,y,z];
const plus=(a:RobotVec,b:RobotVec):RobotVec=>rv(a[0]+b[0],a[1]+b[1],a[2]+b[2]);
const mix=(a:RobotVec,b:RobotVec,t:number):RobotVec=>rv(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t);
function renderArtist(g:CanvasRenderingContext2D,yaw:number,t:number,mode:string,moving=0){
 const w=208,h=250;g.clearRect(0,0,w,h);
 const walk=mode==="walk",paint=mode==="paint",step=t*2*Math.PI/1.25,gait=walk?1:paint?Math.min(1,Math.max(0,moving)):0,pace=Math.sin(step)*gait,bob=-Math.abs(Math.sin(step))*3*gait+Math.sin(t*2)*.7;
 const cy=Math.cos(yaw),sy=Math.sin(yaw),turn=(p:RobotVec):RobotVec=>rv(p[0]*cy+p[2]*sy,p[1]+bob,p[2]*cy-p[0]*sy);
 const faces:RobotFace[]=[];let brushTip:RobotVec|null=null;
 function shell(center:RobotVec,size:RobotVec,base:RobotVec,rotation=0,glow=false){
  const co=Math.cos(rotation),si=Math.sin(rotation);
  for(const quad of robotMesh){
   const p=quad.map(v=>{const x=v[0]*size[0],y=v[1]*size[1],z=v[2]*size[2];return turn(plus(center,rv(x,y*co-z*si,y*si+z*co)))});
   const n=quad.reduce((a,v)=>plus(a,v),rv(0,0,0));
   const normal=turn(rv(n[0]/size[0],(n[1]/size[1])*co-(n[2]/size[2])*si,(n[1]/size[1])*si+(n[2]/size[2])*co));normal[1]-=bob;
   const l=Math.hypot(...normal)||1; if(normal[2]/l<-.06)continue;
   const diffuse=Math.max(0,(-normal[0]*.38-normal[1]*.48+normal[2]*.78)/l);
   const brightness=glow?1.1:.48+.53*diffuse,shine=glow?12:Math.pow(diffuse,8)*47;
   const color="rgb("+base.map(v=>Math.min(255,Math.round(v*brightness+shine))).join(",")+")";
   faces.push({p,z:p.reduce((a,v)=>a+v[2],0)/p.length,color});
  }
 }
 const pearl=rv(220,232,239),blue=rv(43,111,169),dark=rv(31,49,67),teal=rv(58,223,220),gold=rv(222,176,102),visor=rv(12,28,46);
 function link(a:RobotVec,b:RobotVec,r:number,color:RobotVec){const c=mix(a,b,.5),dy=b[1]-a[1],dz=b[2]-a[2];shell(c,rv(r,Math.hypot(dy,dz)/2+r*.4,r),color,Math.atan2(dz,dy))}
 // Sculpted torso, floating collar, neck, helmet and a dark curved faceplate.
 shell(rv(0,-27,0),rv(20,29,13),blue);
 shell(rv(0,-30,7),rv(17,23,9),pearl);
 shell(rv(0,-35,15),rv(7,8,3),dark);
 shell(rv(0,-35,18),rv(4,5,1.6),teal,0,true);
 shell(rv(0,-54,0),rv(9,7,8),dark);
 shell(rv(0,-70,0),rv(25,21,19),pearl);
 shell(rv(0,-70,12),rv(22,16,11),visor);
 const blink=(t%4.8)>4.55? .18:1;
 for(const side of [-1,1]){
  shell(rv(side*8,-71,22),rv(3.2,5.5*blink,1.4),teal,0,true);
  shell(rv(side*24,-70,0),rv(3.7,8,8),blue);
  shell(rv(side*26,-70,0),rv(1.4,4,4),gold);
 }
 shell(rv(0,-62,22),rv(5,1.1,.7),teal,0,true);
 shell(rv(0,2,0),rv(16,10,11),dark);
 shell(rv(0,2,5),rv(14,8,8),pearl);
 // Arms counter-swing relative to legs; the painting arm extends toward the canvas.
 for(const side of [-1,1]){
  const q=side*pace,shoulder=rv(side*23,-43,0);
  const right=side===-1;
  const elbow=rv(side*25,-23,paint&&right?17:walk?-q*10:mode==="think"&&right?11:2);
  const hand=rv(side*25,paint&&right?-24+Math.sin(t*4)*4:mode==="think"&&right?-47:-7,paint&&right?33:walk?-q*16:mode==="think"&&right?22:4);
  shell(shoulder,rv(8,9,8),blue);link(shoulder,elbow,6.5,pearl);shell(elbow,rv(5,5,5),dark);link(elbow,hand,5.8,blue);shell(hand,rv(5.8,6.5,5),pearl);
  if(right&&paint){const tip=plus(hand,rv(0,-7,14));brushTip=turn(tip);link(hand,tip,1.8,gold);shell(tip,rv(2,2.5,2),teal)}
  const hip=rv(side*10,7,0),knee=rv(side*11,27,q*12),ankle=rv(side*11,47-Math.max(0,-q)*7,q*16);
  link(hip,knee,7.8,blue);shell(knee,rv(6,6,6),dark);link(knee,ankle,6.6,pearl);shell(plus(ankle,rv(0,4,5)),rv(8.7,5.5,11),blue);
 }
 // Soft floor shadow, then visible mesh facets from far to near.
 g.save();g.translate(w/2,h*.54);
 g.fillStyle="rgba(22,44,65,.13)";g.beginPath();g.ellipse(0,70,32,6,0,0,Math.PI*2);g.fill();
 g.scale(1.37,1.37);
 faces.sort((a,b)=>a.z-b.z);
 for(const face of faces){g.fillStyle=face.color;g.strokeStyle=face.color;g.lineWidth=.65;g.beginPath();face.p.forEach((p,i)=>{const x=p[0]*(1+p[2]*.0019),y=p[1]*(1+p[2]*.0019);if(i)g.lineTo(x,y);else g.moveTo(x,y)});g.closePath();g.fill();g.stroke()}
 g.restore();
 const tip=brushTip as RobotVec|null;
 return tip?{x:w/2+tip[0]*(1+tip[2]*.0019)*1.37,y:h*.54+tip[1]*(1+tip[2]*.0019)*1.37}:null;
}
function ArtistRobot({paused=false,walking=false}:{paused?:boolean;walking?:boolean}){
 const scene=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),pause=useRef(paused);
 useEffect(()=>{pause.current=paused},[paused]);
 useEffect(()=>{
  const el=scene.current,g=canvas.current?.getContext("2d");if(!el||!g)return;
  let raf=0,last=0,painted=0,time=0,alive=true;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tick=(now:number)=>{
   if(!alive)return;
   if(last&&!pause.current&&!reduced)time+=Math.min(100,now-last)/1000;last=now;
   if(now-painted>=40){painted=now;renderArtist(g,Number(el.dataset.yaw||0),time,reduced?"think":el.dataset.mode||"think")}
   if(!reduced)raf=requestAnimationFrame(tick);
  };
  raf=requestAnimationFrame(tick);return()=>{alive=false;cancelAnimationFrame(raf)};
 },[]);
 return <div ref={scene} className="klin-robot-scene" data-mode={walking?"walk":"think"} data-yaw="0" style={{width:108,height:146,position:"relative"}}><canvas ref={canvas} width={208} height={250} aria-hidden="true" style={{display:"block",width:"100%",height:"100%"}}/></div>;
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
   scene.dataset.mode="walk";scene.dataset.yaw=String(yaw);
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);return()=>{alive=false;cancelAnimationFrame(frame)};
 },[]);
 return <div ref={ref} style={{position:"absolute",left:"50%",bottom:"12%",width:108,transform:"translateX(-50%)"}}><ArtistRobot paused={paused} walking/></div>
}
function KliniePaintAnimation({image,alt,reveal,onLoad,onComplete,paused=false}:{image?:string;alt?:string;reveal?:boolean;onLoad?:()=>void;onComplete?:()=>void;paused?:boolean}){
 const canvasRef=useRef<HTMLCanvasElement>(null),imgRef=useRef<HTMLImageElement>(null),notify=useRef(onLoad);
 const [done,setDone]=useState(false),[failed,setFailed]=useState(false),[phase,setPhase]=useState("Preparing canvas…");const skipped=useRef(false);const pauseRef=useRef(paused),completeRef=useRef(onComplete);
 useEffect(()=>{pauseRef.current=paused;completeRef.current=onComplete},[paused,onComplete]);
 useEffect(()=>{if(done)completeRef.current?.()},[done]);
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
  const robotCanvas=document.createElement("canvas");robotCanvas.width=208;robotCanvas.height=250;const robotG=robotCanvas.getContext("2d");
  if(!mg||!rg||!sg||!robotG){finish();return}
  const begin=performance.now();let lastFrame=0,elapsedActive=0,duration=45,lastPhase="",steps:PaintStep[]=[],sweep:PaintStep[]=[],lastEdge=0,lastSweep=0,edgeIndex=0,sweepIndex=0,edgeUsed=0,sweepUsed=0;
  let point:PaintPoint={x:aw*.65,y:ah*.35},previousPoint={...point},lastRobotTime=-1,tip:{x:number;y:number}|null=null,contact=false,moveAmount=0;
  const total=(arr:PaintStep[])=>arr.reduce((n,p)=>n+p.length,0);
  const advance=(arr:PaintStep[],target:number,phase:"edge"|"fill")=>{
   let index=phase==="edge"?edgeIndex:sweepIndex,used=phase==="edge"?edgeUsed:sweepUsed;
   if(!mg)return;
   while(index<arr.length&&used<target){
    const q=arr[index],end=phase==="edge"?lastEdge:lastSweep;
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
    const fitted=new Image();fitted.onload=()=>{if(!alive)return;try{const contours=imageContours(fitted,aw,ah);steps=paintingSteps(contours,point);sweep=paintSweep(aw,ah,steps.length?steps[steps.length-1].to:point);duration=Math.round(Math.min(140,Math.max(58,50+contours.reduce((n,s)=>n+s.points.length,0)*.10+Math.random()*20)));source=fitted;window.clearTimeout(timeout);lastFrame=0}catch{finish()}};fitted.onerror=()=>finish();fitted.src=fit.toDataURL("image/png");
   }catch{finish()}};
   img.onerror=()=>{if(alive)finish()};img.src=image;
  }
  const tick=(now:number)=>{
   if(!alive||skipped.current)return;
   try{
   const frameDelta=lastFrame?Math.max(0,now-lastFrame):0;lastFrame=now;
   if(pauseRef.current){raf=requestAnimationFrame(tick);return;}
   if(source)elapsedActive+=frameDelta/1000;
   const t=(now-begin)/1000;g.clearRect(0,0,w,h);
   const bg=g.createRadialGradient(w*.5,h*.35,20,w*.5,h*.5,w*.8);bg.addColorStop(0,"#1b3a60");bg.addColorStop(1,"#07152c");g.fillStyle=bg;g.fillRect(0,0,w,h);
   g.strokeStyle="#5b83b655";g.lineWidth=1;g.strokeRect(pad,pad,aw,ah);
   let yaw=Math.PI,brush=false,walking=false,rx=point.x+pad,ry=point.y+pad;contact=false;
   if(source&&mg&&rg){
    const elapsed=elapsedActive,progress=Math.min(1,elapsed/duration);
    if(progress>=1){finish();return;}
    let label="Thinking about your image…";
    const edge=Math.max(0,Math.min(1,(progress-.09)/.33));
    const color=Math.max(0,Math.min(1,(progress-.47)/.46));
    if(progress>=.09&&edgeUsed<total(steps))advance(steps,total(steps)*artistProgress(edge,4),"edge");
    if(progress>=.47&&sweepUsed<total(sweep))advance(sweep,total(sweep)*artistProgress(color,5),"fill");
    if(progress>=.93){mg.fillStyle="#fff";mg.fillRect(0,0,aw,ah)}
    // Pencil contours appear on paper before actual image colors are painted over them.
    g.fillStyle="#eef2f5";g.fillRect(pad,pad,aw,ah);g.drawImage(sketch,pad,pad);
    rg.clearRect(0,0,aw,ah);rg.globalCompositeOperation="source-over";rg.drawImage(source,0,0,aw,ah);rg.globalCompositeOperation="destination-in";rg.drawImage(mask,0,0);rg.globalCompositeOperation="source-over";g.drawImage(rendered,pad,pad);
    rx=point.x+pad;ry=point.y+pad;
    if(progress<.045){const fly=Math.min(1,progress/.045),a=fly*Math.PI/2;rx=-55+(rx+55)*Math.sin(a);ry+=35*Math.cos(a);yaw=Math.PI/2+a;walking=true;label="Approaching canvas…";}
    else if(progress<.09){yaw=Math.PI-.35*Math.sin(t*1.8);ry-=4+Math.sin(t*2)*3;}
    else if(progress<.42){brush=contact&&(edge*4)%1<.8;walking=!brush&&Math.hypot(point.x-previousPoint.x,point.y-previousPoint.y)>.1;label=brush?"Sketching outlines…":walking?"Moving to the next outline…":"Inspecting the sketch…";}
    else if(progress<.47){yaw=Math.PI-.65;rx-=20;ry-=8;label="Choosing colors…";}
    else if(progress<.93){brush=contact&&(color*5)%1<.8;walking=!brush&&Math.hypot(point.x-previousPoint.x,point.y-previousPoint.y)>.1;label=brush?(progress>.81?"Adding color and details…":"Coloring inside the image…"):walking?"Moving to the next section…":"Checking the colors…";}
    else {const exit=Math.max(0,Math.min(1,(progress-.93)/.07));yaw=Math.PI-Math.PI/2*exit;rx=point.x+pad+(w+50-point.x-pad)*exit*exit;ry=point.y+pad-24*Math.sin(Math.PI*exit);walking=true;brush=false;label="Finishing touches…";}
    if(label!==lastPhase){lastPhase=label;setPhase(label);}

   }else{
    // Do not draw imaginary outlines before the actual image arrives.
    const entrance=Math.min(1,t/.9);rx=-45+(w*.67+45)*(1-Math.pow(1-entrance,3));ry=h*.44+Math.sin(t*2.5)*6;
    yaw=Math.PI*Math.min(1,Math.max(0,(t-.85)/.85));brush=t>1.65;
    g.fillStyle="#bcd9fa";g.font="500 15px system-ui";g.textAlign="center";g.fillText("Generating animation…",w/2,h-40);
   }
   if(source){
    const dx=point.x-previousPoint.x,dy=point.y-previousPoint.y,speed=Math.hypot(dx,dy)/Math.max(.016,frameDelta/1000);previousPoint={...point};
    moveAmount=moveAmount*.85+Math.min(1,speed/85)*.15;
    if(walking&&Math.abs(dx)>1&&elapsedActive/duration>.09&&elapsedActive/duration<.93)yaw=dx>0?Math.PI/2:Math.PI*1.5;
    if(brush)yaw=Math.PI-.48;
    const mode=brush?"paint":walking?"walk":"think",scale=.57;
    // Reproject the actual brush tip to the stroke cursor. No separate drifting DOM layer.
    if(now-lastRobotTime>40||lastRobotTime<0){tip=renderArtist(robotG,yaw,elapsedActive,mode,moveAmount);lastRobotTime=now;}
    const anchor=brush&&tip?tip:{x:104,y:135};g.drawImage(robotCanvas,rx-anchor.x*scale,ry-anchor.y*scale,208*scale,250*scale);
   }
   raf=requestAnimationFrame(tick);
   }catch{finish()}
  };
  watchdog=window.setTimeout(finish,185000);
  raf=requestAnimationFrame(tick);
  return()=>{alive=false;cancelAnimationFrame(raf);window.clearTimeout(timeout);window.clearTimeout(watchdog)};
 },[image,reveal]);
 return <div style={{position:"relative",overflow:"hidden",borderRadius:19,background:"#0b1c38"}}>
  {!done&&<><canvas ref={canvasRef} aria-label="Klinie painting animation" style={{display:"block",width:"100%",height:"auto",aspectRatio:"1"}}/><div role="status" aria-live="polite" style={{padding:"10px 12px",minHeight:40,color:"#e2edff",fontSize:13}}>{paused?"Animation paused":phase}</div></>}
  {image&&done&&!failed&&<img ref={imgRef} src={image} alt={alt||"Generated image"} referrerPolicy="no-referrer" onLoad={()=>notify.current?.()} onError={()=>setFailed(true)} style={{display:"block",width:"100%",height:"auto"}}/>}
  {image&&failed&&<p role="status" style={{padding:12}}>Image preview unavailable. Use the original download link below.</p>}
  {image&&!done&&<button type="button" onClick={()=>{skipped.current=true;setDone(true)}} style={{position:"absolute",bottom:7,right:9,padding:"6px 10px",borderRadius:12,background:"#102c50",color:"#e7f3ff",border:"1px solid #42628a",fontSize:11}}>Skip animation</button>}
 </div>;
}


const EXTERNAL_RECOMMENDATIONS=[
 {id:"youtube",headline:"YouTube",message:"Watch videos, discover creators and learn something new.",destination:"https://www.youtube.com/"},
 {id:"chatgpt",headline:"ChatGPT",message:"Explore ideas, ask questions and get creative help.",destination:"https://chatgpt.com/"},
 {id:"tiktok",headline:"TikTok",message:"Discover short videos and creators.",destination:"https://www.tiktok.com/"}
];
type CreationPromotion={id:string;headline:string;message:string;destination:string};
function useCreationPromotion(paused:boolean){
 const [sponsor,setSponsor]=useState<CreationPromotion|null>(null),[slot,setSlot]=useState(0);
 useEffect(()=>{let alive=true;void fetch("/api/promotions",{cache:"no-store"}).then(async r=>{if(!r.ok)return;const d=await r.json();if(alive&&d.sponsor&&typeof d.sponsor.headline==="string"&&typeof d.sponsor.message==="string"&&typeof d.sponsor.destination==="string"&&d.sponsor.destination.startsWith("https://"))setSponsor(d.sponsor)}).catch(()=>{});return()=>{alive=false}},[]);
 useEffect(()=>{if(paused)return;const timer=window.setInterval(()=>setSlot(i=>(i+1)%EXTERNAL_RECOMMENDATIONS.length),6500);return()=>window.clearInterval(timer)},[paused]);
 return {sponsor,card:sponsor||EXTERNAL_RECOMMENDATIONS[slot]};
}
function PromotionCard({sponsor,card}:{sponsor:CreationPromotion|null;card:CreationPromotion}){
 return <aside aria-label={sponsor?"Sponsored":"External recommendation"} style={{display:"grid",gap:5,padding:"10px 12px",background:"#102542",border:"1px solid #385b80",borderRadius:12}}><small style={{color:"#a8bbd2"}}>{sponsor?"Sponsored":"External recommendation · unpaid"}</small><strong>{card.headline}</strong><span style={{fontSize:12}}>{card.message}</span><a href={card.destination} target="_blank" rel={sponsor?"noopener noreferrer sponsored":"noopener noreferrer"} style={{color:"#b7dcff",fontSize:13}}>Visit {card.headline}</a></aside>
}
function DrawingPromotion({paused}:{paused:boolean}){const promotion=useCreationPromotion(paused);return <PromotionCard {...promotion}/>}
function CreationLoading({kind,stage,paused=false}:{kind:"image"|"video";stage:"preparing"|"generating"|"finishing";paused?:boolean}){
 const image=kind==="image";
 const {sponsor,card}=useCreationPromotion(paused);
 const title=paused?"Chat resumed · creation continues":stage==="preparing"?"Preparing creation…":stage==="finishing"?"Generating animation…":image?"Generating image & animation…":"Generating animation…";
 return <div role="status" aria-live="polite" style={{display:"grid",gap:9}} className={paused?"klin-creation-paused":undefined}>
  <div className="klin-creation-preview" aria-hidden="true" style={{position:"relative",overflow:"hidden",isolation:"isolate",aspectRatio:image?"1":"16/9",borderRadius:22,background:"#102440",border:"1px solid #345879"}}>
   <div className="klin-creation-aura" style={{position:"absolute",inset:"-35%",background:"conic-gradient(from 40deg,#0b1834,#365c9a,#75a6c8,#1a345f,#0b1834)",filter:"blur(52px)",opacity:.5,animation:"klinMediaOrbit 9s linear infinite"}}/>
   <div style={{position:"absolute",inset:14,border:"1px solid #b8d6ff30",borderRadius:15,overflow:"hidden",background:"linear-gradient(145deg,#08182c88,#41669333)"}}>
    <div className="klin-creation-shimmer" style={{position:"absolute",inset:0,background:"linear-gradient(110deg,transparent 25%,#b5dbff42 48%,transparent 70%)",animation:"klinCreationSweep 2.8s ease-in-out infinite"}}/>
    <div style={{position:"absolute",inset:0,perspective:620,overflow:"hidden"}}>
     <div style={{position:"absolute",left:0,right:0,bottom:0,height:"32%",background:"linear-gradient(180deg,#132b49,#071426)",borderTop:"1px solid #82b8e04d"}}/>
     <div style={{position:"absolute",top:"8%",left:"8%",right:"8%",padding:"7px 12px",textAlign:"center",borderRadius:10,background:"#0c1c35cc",border:"1px solid #9bc6e155",boxShadow:"0 4px 16px #040a1688",color:"#e4f0ff"}}><small style={{display:"block",fontSize:10,letterSpacing:1,color:"#aac4e0"}}>{sponsor?"SPONSORED":"EXTERNAL RECOMMENDATION"}</small><strong style={{fontSize:13,display:"block",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{card.headline}</strong></div>
     <WalkingRobot paused={paused}/>
    </div>
   </div>
  </div>
  <div style={{display:"flex",alignItems:"center",gap:9,color:"#e5efff",fontSize:14}}><span className="klin-creation-spinner" aria-hidden="true" style={{width:12,height:12,border:"2px solid #345a83",borderTopColor:"#c7e6ff",borderRadius:"50%",animation:"klinMediaOrbit 1s linear infinite"}}/>{title}</div>
  <small style={{color:"#9cb6d2"}}>{stage==="preparing"?"Checking availability":stage==="finishing"?"Preparing the finished result":"Creating your media…"}</small>
  <PromotionCard sponsor={sponsor} card={card}/>
 </div>;
}


/* Private animation smoke test. This is explicitly a sample, not an AI-generated
   answer, and it never reserves Gems or calls a provider. */
export function PrivateCreationTest(){
 const [run,setRun]=useState(0);
 const sample="data:image/svg+xml;charset=utf-8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#142c53"/><stop offset=".65" stop-color="#d898a0"/><stop offset="1" stop-color="#f0bc90"/></linearGradient><linearGradient id="l" x2="0" y2="1"><stop stop-color="#537e93"/><stop offset="1" stop-color="#142c48"/></linearGradient></defs><rect width="720" height="720" fill="url(#s)"/><circle cx="518" cy="226" r="77" fill="#f5d5a2"/><path d="M0 424L156 190 290 375 392 258 602 453 720 348V720H0Z" fill="#375477"/><path d="M156 190L99 279 151 259 184 286 204 263Z M392 258L346 327 389 308 425 333 444 307Z" fill="#e2eaf1"/><path d="M0 440Q186 368 348 458T720 425V720H0Z" fill="#203c55"/><path d="M0 516Q210 465 361 522T720 483V720H0Z" fill="url(#l)"/><path d="M500 544Q590 525 659 545M457 582Q567 562 702 587M67 634Q180 607 300 630" fill="none" stroke="#c2c3b1" stroke-opacity=".65" stroke-width="5" stroke-linecap="round"/><g fill="#122b3d"><path d="M75 572L126 431 177 572H144V621H108V572Z"/><path d="M15 632L57 502 99 632H73V674H41V632Z"/><path d="M574 615L624 456 674 615H642V671H606V615Z"/></g></svg>');
 return <div style={{display:"grid",gap:8,maxWidth:360,width:"100%"}}><button type="button" onClick={()=>setRun(n=>n+1)} style={{border:"1px solid #42628a",borderRadius:10,padding:"8px 12px",background:"#17365a",color:"#e7f3ff"}}>{run?"Replay sample animation":"Test painting animation (free sample)"}</button>{run>0&&<><small>Sample artwork only — no AI request or Gem charge.</small><KliniePaintAnimation key={run} image={sample} alt="Sample mountain lake artwork" reveal/></>}</div>;
}

export default function ChatCreation({request,id,onBalance,autoCost,onAutoStart,onGrow,onActivity,paused=false}:{request:CreationRequest;id:string;onBalance:()=>void;autoCost?:number;onAutoStart?:()=>void;onGrow?:()=>void;onActivity?:(id:string,active:boolean)=>void;paused?:boolean}){
 const media=request.kind==="image"||request.kind==="video";
 const [data,setData]=useState<MediaStatus|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[quote,setQuote]=useState<null|{project:{id:string;title:string};quote:{estimated_active_hours:number;estimated_total_low_usd:number;estimated_total_high_usd:number}}>(null);
 const [features,setFeatures]=useState(1),[integrations,setIntegrations]=useState(0),[assets,setAssets]=useState(0);
 const lock=useRef(false),autoAttempt=useRef(false),loadSequence=useRef(0);
 const [paintReveal,setPaintReveal]=useState(false),[paintingDone,setPaintingDone]=useState(false);
 async function load(){const seq=++loadSequence.current;try{const r=await fetch("/api/creative/generate?id="+encodeURIComponent(id),{cache:"no-store"});const d=await r.json();if(!r.ok)throw Error(d.error);if(seq===loadSequence.current)setData(d)}catch(e){if(seq===loadSequence.current&&!lock.current)setNotice("Unable to check creation status. Please try again.")}}
 useEffect(()=>{if(media&&request.prompt)void load()},[id,media,request.prompt]);
 const job=data?.jobs[0];const [paintingUrl,setPaintingUrl]=useState<string|null>(null);
 useEffect(()=>{if(job?.state==="ready"&&job.url)setPaintingUrl(current=>current||job.url||null)},[job?.state,job?.url]);
 const cost=request.kind==="image"?data?.imageCost:data?.videoCost;
 async function generate(){if(lock.current||!data?.shared||cost===undefined||job)return;lock.current=true;setBusy(true);if(request.kind==="image"){setPaintReveal(true);setPaintingDone(false)}setNotice("");try{const r=await fetch("/api/creative/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,kind:request.kind,prompt:request.prompt,own:false,confirmed:true,expected_cost:cost})});const d=await r.json();if(!r.ok)throw Error(d.error||"Generation failed.");setNotice("Created · "+d.cost+" Gems used.");}catch(e){setNotice(e instanceof Error?e.message:"Generation unavailable. Check the status before retrying.")}finally{await load();onBalance();lock.current=false;setBusy(false)}}
 async function buildQuote(){if(lock.current||quote)return;lock.current=true;setBusy(true);setNotice("");try{const r=await fetch("/api/builder/quotes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:request.prompt.slice(0,120),description:request.prompt,project_type:request.kind,feature_count:features,integrations_count:integrations,asset_count:assets})});const d=await r.json();if(!r.ok)throw Error(d.error||"Unable to estimate project.");setQuote(d);setNotice("Quote saved. No payment collected and no build started.");}catch(e){setNotice("Sorry, I’m having trouble right now. Try again later.")}finally{lock.current=false;setBusy(false)}}
 useEffect(()=>{if(!media||!request.prompt||autoCost===undefined||!data?.shared||cost!==autoCost||job||autoAttempt.current)return;autoAttempt.current=true;onAutoStart?.();void generate()},[media,request.prompt,autoCost,data,cost,job]);
 useEffect(()=>{if(!media||job?.state==="ready"||(!busy&&job?.state!=="reserved"))return;const timer=setInterval(()=>void load(),3500);return()=>clearInterval(timer)},[media,job?.state,busy,id]);
 const active=Boolean(media&&request.prompt&&(busy||job?.state==="reserved"||(autoCost!==undefined&&!notice&&!job&&(!data||(data.shared&&cost===autoCost)))||(job?.state==="ready"&&job.url&&paintReveal&&!paintingDone)));
 useEffect(()=>{onActivity?.(id,active);return()=>onActivity?.(id,false)},[id,active,onActivity]);
 useEffect(()=>{if(media)onGrow?.()},[busy,job?.state,job?.url,media,onGrow]);
 if(!request.prompt)return null;
 if(media){
   const waiting=busy||job?.state==="reserved"||(!data&&!notice)||(autoCost!==undefined&&!!data?.shared&&cost===autoCost&&!job&&!autoAttempt.current);
   return <section className="klin-inline-media" aria-label={creationLabel(request.kind)+" generation"} style={{width:"min(100%,440px)",display:"grid",gap:8,marginTop:9,color:"#eaf4ff"}}>
     <style>{`@keyframes klinCubeSpin{from{transform:rotateX(-18deg) rotateY(0deg)}to{transform:rotateX(-18deg) rotateY(360deg)}} @keyframes klinMediaOrbit{to{transform:rotate(360deg)}} @keyframes klinCreationSweep{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}} @keyframes klinCreationFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}} .klin-creation-paused .klin-creation-cube,.klin-creation-paused .klin-creation-aura,.klin-creation-paused .klin-creation-shimmer,.klin-creation-paused .klin-creation-float,.klin-creation-paused .klin-creation-spinner{animation-play-state:paused!important} @media(prefers-reduced-motion:reduce){.klin-creation-cube,.klin-media-glow,.klin-creation-spinner,.klin-creation-aura,.klin-creation-shimmer,.klin-creation-float{animation:none!important}}`}</style>
     {job?.state==="ready"&&job.url?<><div style={{borderRadius:19,overflow:"hidden",background:"#102542"}}>{request.kind==="image"?<KliniePaintAnimation image={paintingUrl||job.url} alt={request.prompt} reveal={paintReveal} paused={paused} onComplete={()=>setPaintingDone(true)} onLoad={()=>onGrow?.()}/>:<video src={job.url} controls playsInline onLoadedMetadata={()=>onGrow?.()} style={{display:"block",width:"100%",height:"auto"}}/>}</div><div style={{display:"flex",justifyContent:"space-between",fontSize:12,color:"#b1c7e2"}}><span>{job.cost} Gems</span><a href={job.url} target="_blank" rel="noopener noreferrer">Open or download</a></div>{request.kind==="image"&&paintReveal&&!paintingDone&&<DrawingPromotion paused={paused}/>}</>:waiting?<><CreationLoading paused={paused} kind={request.kind==="image"?"image":"video"} stage={job?.state==="ready"?"finishing":busy||job?.state==="reserved"?"generating":"preparing"}/><small>{cost===undefined?"Checking availability":cost+" Gems"}{request.kind==="video"?" · 3-second clip":""}</small></>:job?.state==="ready"?<><p>Creation saved.</p><button type="button" onClick={()=>void load()}>Load media</button></>:job?<p role="status">Generation did not complete. Start a new request to try again.</p>:<>{data&&!data.shared?<p>Generation is unavailable right now.</p>:data&&cost!==undefined?<button type="button" onClick={()=>void generate()}>Create {request.kind} · {cost} Gems</button>:<button type="button" onClick={()=>void load()}>Check availability</button>}</>}
     {notice&&!waiting&&job?.state!=="ready"&&<p role="status">{notice}</p>}
   </section>;
 }
 return <section className="klin-message-draft" style={{maxWidth:"100%",minWidth:0}}><strong>Prepare {creationLabel(request.kind)}</strong><p>{request.prompt}</p>{<><p>Project estimate only. Automatic execution is not enabled.</p>{!quote?<><label>Features<input type="number" min={0} max={100} value={features} onChange={e=>setFeatures(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><label>Integrations<input type="number" min={0} max={100} value={integrations} onChange={e=>setIntegrations(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><label>Assets<input type="number" min={0} max={100} value={assets} onChange={e=>setAssets(Math.max(0,Math.min(100,Number(e.target.value)||0)))}/></label><button type="button" disabled={busy} onClick={()=>void buildQuote()}>{busy?"Estimating…":"Estimate and save project"}</button></>:<p>{quote.project.title}: {quote.quote.estimated_active_hours} active hours; estimated ${quote.quote.estimated_total_low_usd}–${quote.quote.estimated_total_high_usd}. No build started.</p>}</>}{notice&&<p role="status">{notice}</p>}</section>
}
