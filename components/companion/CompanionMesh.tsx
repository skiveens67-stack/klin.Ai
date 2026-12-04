"use client";
import {useEffect,useRef} from "react";
import type {Appearance} from "./HumanAvatar";
import {DRAW_COLORS,type AvatarItem,type Wardrobe} from "@/lib/avatar-wardrobe";
type Vec=[number,number,number];
type RGB=[number,number,number];
type Face={pts:Vec[];color:RGB;depth:number};
const add=(a:Vec,b:Vec):Vec=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:Vec,n:number):Vec=>[a[0]*n,a[1]*n,a[2]*n];
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(a:Vec)=>mul(a,1/(Math.hypot(...a)||1));
const rgb=(s:string):RGB=>/^#[0-9a-f]{6}$/i.test(s)?[parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)]:[75,131,176];
const light=unit([-0.4,0.7,1]);
function tint(c:RGB,n:number):RGB{return c.map(v=>Math.round(Math.max(0,Math.min(255,v*n)))) as RGB}
function cloth(item:AvatarItem|undefined,fallback:string,u:number,v:number):RGB{
 if(!item)return rgb(fallback);
 if(item.pattern==="pixel"&&item.pixels&&/^[0-9a-f]{256}$/.test(item.pixels)){const x=Math.max(0,Math.min(15,Math.floor(u*16))),y=Math.max(0,Math.min(15,Math.floor(v*16)));return rgb(DRAW_COLORS[parseInt(item.pixels[y*16+x],16)])}
 const base=rgb(item.color);let accent=false;
 switch(item.pattern){case "stripe":accent=Math.floor(v*10)%2===0;break;case "check":accent=(Math.floor(u*8)+Math.floor(v*8))%2===0;break;case "dots":case "star":accent=Math.floor(u*10)%3===1&&Math.floor(v*10)%3===1;break;case "diagonal":case "wave":accent=Math.floor((u+v)*12)%3===0;break;case "grid":accent=Math.floor(u*14)%4===0||Math.floor(v*14)%4===0;break;}
 return accent?tint(base,1.35):base
}
class Mesh {
 faces:Face[]=[];
 constructor(private yaw:number,private pitch:number){}
 view(v:Vec):Vec {const c=Math.cos(this.yaw),s=Math.sin(this.yaw),x=v[0]*c-v[2]*s,z=v[0]*s+v[2]*c,p=Math.cos(this.pitch),q=Math.sin(this.pitch);return [x,v[1]*p-z*q,v[1]*q+z*p]}
 ellipsoid(center:Vec,r:Vec,color:string,axis?:Vec,material?:AvatarItem,detail=10){
  const Y=axis?unit(axis):[0,1,0] as Vec,X=unit(cross(Y,Math.abs(Y[2])>.95?[1,0,0]:[0,0,1])),Z=unit(cross(X,Y));
  const vert=(i:number,j:number):Vec=>{const a=Math.PI*i/6,b=2*Math.PI*j/detail;return this.view(add(center,add(add(mul(X,r[0]*Math.sin(a)*Math.cos(b)),mul(Y,r[1]*Math.cos(a))),mul(Z,r[2]*Math.sin(a)*Math.sin(b)))))};
  for(let i=0;i<6;i++)for(let j=0;j<detail;j++){
   const pts=[vert(i,j),vert(i+1,j),vert(i+1,j+1),vert(i,j+1)];
   let normal=unit(cross(sub(pts[1],pts[0]),sub(pts[3],pts[0])));const mid=mul(pts.reduce((s,p)=>add(s,p),[0,0,0] as Vec),.25);
   if(dot(normal,sub(mid,this.view(center)))<0)normal=mul(normal,-1);
   if(normal[2]<-.02)continue;
   const shade=.58+.51*Math.max(0,dot(normal,light))+.12*Math.pow(Math.max(0,normal[2]),7);
   const uv=(j+.5)/detail,v=(i+.5)/6;
   this.faces.push({pts,color:tint(cloth(material,color,uv,v),shade),depth:mid[2]});
  }
 }
 limb(a:Vec,b:Vec,radius:number,color:string,material?:AvatarItem){const diff=sub(b,a);this.ellipsoid(mul(add(a,b),.5),[radius,Math.hypot(...diff)*.56,radius],color,diff,material,8)}
 draw(g:CanvasRenderingContext2D,w:number,h:number,scale:number,cx:number,cy:number){
  this.faces.sort((a,b)=>a.depth-b.depth);g.clearRect(0,0,w,h);
  for(const face of this.faces){const c=face.color;g.fillStyle="rgb("+c.join(",")+")";g.strokeStyle=g.fillStyle;g.lineWidth=.55;g.beginPath();face.pts.forEach((p,i)=>{const x=cx+p[0]*scale,y=cy-p[1]*scale;i?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();g.fill();g.stroke()}
 }
}
function makeHuman(t:number,appearance:Appearance,wardrobe:Wardrobe,mode:string,action:boolean){
 const {hair,style}=appearance,skin=wardrobe.skin?.color||appearance.skin,shirt=wardrobe.shirt?.color||appearance.outfit,pants=wardrobe.pants?.color||"#293b53";
 const stride=mode==="walk"||mode==="run",speed=mode==="run"?13:7,swing=stride?Math.sin(t*speed):0,jump=mode==="jump"?Math.max(0,Math.sin(t*6))*13:0,base=jump+(mode==="sit"?-10:Math.sin(t*2)*.6),m=new Mesh(-.27+Math.sin(t*.7)*.11,.10);
 const P=(x:number,y:number,z=0):Vec=>[x,y+base,z];
 m.ellipsoid(P(0,0),[10,6,6],pants,undefined,wardrobe.pants);
 m.ellipsoid(P(0,15),[12,17,7],shirt,undefined,wardrobe.shirt,16);
 m.ellipsoid(P(0,30),[6,5,5],skin);
 m.ellipsoid(P(0,44),[12,13,10],skin,undefined,wardrobe.skin,16);
 m.ellipsoid(P(0,52,-1),[12.5,7,11],hair,undefined,undefined,14);
 if(style==="long"){m.ellipsoid(P(0,38,-7),[13,16,5],hair);for(const s of [-1,1])m.ellipsoid(P(s*10,40,-3),[4,12,5],hair)}
 else if(style==="curly")for(let i=0;i<8;i++){const a=i*Math.PI/4;m.ellipsoid(P(Math.cos(a)*8,52+Math.sin(a*2)*2,Math.sin(a)*7),[5,5,5],hair)}
 else m.ellipsoid(P(-4,54,5),[9,4,6],hair);
 for(const s of [-1,1]){
  m.ellipsoid(P(s*11,44,0),[2.5,3.7,2.4],skin);
  m.ellipsoid(P(s*4.8,45,9),[2.05,2.5,1.1],"#f5f8ff");m.ellipsoid(P(s*4.8,45,10),[1.25,1.7,.6],"#253a48");
  m.ellipsoid(P(s*4.8,45.6,10.6),[.45,.45,.25],"#ffffff");
  m.ellipsoid(P(s*4.8,49,8.6),[3,.7,.7],hair);
  const hip=P(s*5,-2,0),legSwing=s*swing*7,knee=P(s*5,-17,mode==="sit"?13:legSwing),ankle=P(s*5,-30,mode==="sit"?15:-legSwing*.7);
  m.limb(hip,knee,5.4,pants,wardrobe.pants);m.limb(knee,ankle,4.4,pants,wardrobe.pants);m.ellipsoid(add(ankle,[0,-2,2.4]),[5.4,3.5,8],"#18283d");
  const shoulder=P(s*11,25,0),wave=(mode==="wave"&&s===1),dance=mode==="dance",pour=action&&s===1;
  const elbow=P(s*(wave||dance||pour?18:14),wave?38:dance?24+Math.sin(t*7)*8:pour?28:13,s*swing*-5+(pour?8:0));
  const hand=P(s*(wave?18:dance?20:pour?23:14),wave?49+Math.sin(t*9)*3:dance?33+Math.sin(t*7)*8:pour?23:3,(wave?5:pour?10:0)-s*swing*7);
  m.ellipsoid(shoulder,[5,5,5],shirt,undefined,wardrobe.shirt);m.limb(shoulder,elbow,4.9,shirt,wardrobe.shirt);m.limb(elbow,hand,3.5,skin);m.ellipsoid(hand,[4,4.8,3],skin);
  for(let i=0;i<4;i++)m.ellipsoid(add(hand,[(i-1.5)*1.55,-3,1]),[.9,2.2,.95],skin,undefined,undefined,6);
 }
 m.ellipsoid(P(0,41.2,10.1),[2.1,2.8,2],skin);m.ellipsoid(P(0,36.7,9.2),[4.3,.75,.65],"#653a3a");return m;
}
function makeDog(t:number,walk:boolean){
 const bob=walk?Math.abs(Math.sin(t*8))*1.6:Math.sin(t*2.6)*2.2;
 // Front faces positive Z. Head rotates slightly independently of its body.
 const m=new Mesh(walk?-.9:-.16+Math.sin(t*.7)*.12,.08);
 const P=(x:number,y:number,z=0):Vec=>[x,y+bob,z];
 const H=(x:number,y:number,z=0):Vec=>{const yaw=walk?-.1:Math.sin(t*.9)*.12,tilt=Math.sin(t*.8)*.08;return P(x*Math.cos(yaw)+z*Math.sin(yaw),y+x*tilt,z*Math.cos(yaw)-x*Math.sin(yaw)+9)};
 const blue="#789dbb",silver="#c5e2ef",dark="#152c42",cyan="#a1f7ff";
 m.ellipsoid(P(0,3,-8),[13,12,23],blue,undefined,undefined,20);
 m.ellipsoid(P(0,10,-11),[11,5,19],silver,undefined,undefined,18);
 m.ellipsoid(P(0,13,8),[10,10,10],silver);
 m.ellipsoid(H(0,24,0),[17,15,13],silver,undefined,undefined,24);
 m.ellipsoid(H(0,25,9),[15,10,6],dark,undefined,undefined,24);
 m.ellipsoid(H(0,17,12),[10,6,7],blue,undefined,undefined,18);
 m.ellipsoid(H(0,20,18),[4,3,2.5],dark);
 m.ellipsoid(H(0,13.8,17),[4.5,.8,.8],dark);
 const blink=t%5.1>4.88?.18:1;
 for(const side of [-1,1]){
  const earAxis:Vec=[side*(.35+Math.sin(t*3)*.07),.93,-.06];
  m.ellipsoid(H(side*15,34,-2),[5.2,12,4.7],blue,earAxis,undefined,16);
  m.ellipsoid(H(side*15.8,35,1.2),[2.8,8.3,2.5],dark,earAxis);
  m.ellipsoid(H(side*7,25,14),[4.6,5.3*blink,2],cyan,undefined,undefined,16);
  m.ellipsoid(H(side*7,25,15.5),[2.5,3*blink,.8],"#3bb8de");
  if(blink>.5)m.ellipsoid(H(side*7-1,26.5,16),[1.15,1.2,.6],"#ffffff");
  for(const z of [-20,7]){
   const phase=Math.sin(t*9)*(z<0?-side:side),hip=P(side*9,-1,z),knee=P(side*10,-8,z+(walk?phase*3:0)),paw=P(side*10,-15,z+(walk?phase*6:0));
   m.ellipsoid(hip,[5,5,5],silver);m.limb(hip,knee,4.6,blue);m.limb(knee,paw,3.6,silver);m.ellipsoid(paw,[5.8,3.8,6.5],dark);
   if(!walk)m.ellipsoid(add(paw,[0,-3,0]),[3.1,1.5,3.7],cyan);
  }
 }
 const tailBase=P(0,9,-29),tailMid=P(Math.sin(t*6)*4,18,-34),tailEnd=P(Math.sin(t*6)*9,25,-35);
 m.limb(tailBase,tailMid,3,blue);m.limb(tailMid,tailEnd,2.8,silver);m.ellipsoid(tailEnd,[3.3,3.3,3.3],cyan);
 m.ellipsoid(P(0,15,-14),[8,2.8,7],dark);m.ellipsoid(P(0,17,-14),[5,1.5,4],cyan);return m;
}
export default function CompanionMesh({kind,appearance,wardrobe={},motion="idle",action=false}:{kind:"human"|"dog";appearance?:Appearance;wardrobe?:Wardrobe;motion?:string;action?:boolean}){
 const ref=useRef<HTMLCanvasElement>(null),dog=kind==="dog";
 useEffect(()=>{const canvas=ref.current,g=canvas?.getContext("2d");if(!canvas||!g)return;const reduce=window.matchMedia("(prefers-reduced-motion: reduce)");let active=true,visible=true,frame=0,last=0;const origin=performance.now();
 const draw=(time:number)=>{if(!active)return;const t=reduce.matches?0:(time-origin)/1000;if(visible&&!document.hidden&&(time-last>60||last===0)){last=time;const parent=canvas.closest<HTMLElement>("[data-action]");const mode=parent?.dataset.action||motion;const mesh=dog?makeDog(t,mode==="walkdog"||mode==="walk"):appearance?makeHuman(t,appearance,wardrobe,motion,action):null;mesh?.draw(g,canvas.width,canvas.height,dog?1.95:2.45,canvas.width/2,dog?canvas.height*.69:canvas.height*.69)}if(!reduce.matches)frame=requestAnimationFrame(draw)};
 const observer=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true});observer.observe(canvas);draw(performance.now());const change=()=>{cancelAnimationFrame(frame);last=0;draw(performance.now())};reduce.addEventListener("change",change);return()=>{active=false;cancelAnimationFrame(frame);observer.disconnect();reduce.removeEventListener("change",change)};
 },[kind,appearance,wardrobe,motion,action,dog]);
 return <canvas ref={ref} width={dog?180:180} height={dog?150:280} aria-hidden="true" style={{width:dog?72:74,height:dog?60:116,display:"block",maxWidth:"100%",pointerEvents:"none"}}/>
}
