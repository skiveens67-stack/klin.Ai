"use client";
import {useEffect,useRef} from "react";
type V=[number,number,number];
type Poly={points:V[];color:string};
const themes=[
 ["#9eafbc","#536779","#b99171","#557b95"],["#b1cba8","#6a8b69","#a5a37a","#64875b"],["#5b6e90","#293951","#7387a2","#a6bde1"],["#a59781","#514b48","#a47b57","#775741"],["#b7d4df","#e2c095","#dac5a1","#70aeb7"],["#8ba68c","#395c50","#7f6a4b","#567a5a"],["#a4afbf","#6e7885","#8794a1","#738ca9"],["#c0d3df","#8b99a9","#a98c72","#9a664d"],["#ac947a","#675649","#a78c6e","#765546"],["#676e91","#3a3f65","#526582","#8065ad"],["#e2b3a3","#9b7383","#af8d83","#b47867"],["#5094a7","#285a71","#4d8196","#75b1bd"]
] as const;
export default function KlinRoom3D({room,pan,zoom}:{room:number;pan:number;zoom:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
 const c=ref.current;if(!c)return;const g=c.getContext("2d");if(!g)return;
 const render=()=>{
 const r=c.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));c.width=w;c.height=h;
 const [wall,floor,wood,seat]=themes[room%themes.length]||themes[0],polys:Poly[]=[];
 const face=(points:V[],color:string)=>polys.push({points,color});
 const cube=(x:number,y:number,z:number,a:number,b:number,d:number,color:string)=>{
 const p:V[]=[[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z],[x,y,z+d],[x+a,y,z+d],[x+a,y+b,z+d],[x,y+b,z+d]];
 const tint=(f:number)=>{const n=parseInt(color.slice(1),16);return "#"+[n>>16,(n>>8)&255,n&255].map(v=>Math.min(255,Math.round(v*f)).toString(16).padStart(2,"0")).join("")};
 for(const [ids,f] of [[[0,3,2,1],.88],[[4,5,6,7],1],[[0,4,7,3],.72],[[1,2,6,5],.83],[[3,7,6,2],1.13],[[0,1,5,4],.65]] as [number[],number][])face(ids.map(i=>p[i]),tint(f));
 };
 const angle=pan*.012,cs=Math.cos(angle),sn=Math.sin(angle);
 const view=([x,y,z]:V):V=>[x*cs-(z-3)*sn,y,(z-3)*cs+x*sn+11];
 const project=(p:V)=>{const [x,y,z]=view(p),s=Math.min(w/9,h/6)*zoom*11/Math.max(3,z);return [w*.5+x*s,h*.69-(y-.9)*s]};
 const paint=(p:Poly)=>{g.beginPath();p.points.forEach((v,i)=>{const [x,y]=project(v);i?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();g.fillStyle=p.color;g.fill();};
 const bg=g.createLinearGradient(0,0,w,h);bg.addColorStop(0,wall);bg.addColorStop(1,floor);g.fillStyle=bg;g.fillRect(0,0,w,h);
 // Perspective floor, two enclosing walls, actual depth-separated geometry.
 face([[-5,0,-1],[5,0,-1],[5,0,8],[-5,0,8]],floor);
 face([[-5,0,8],[5,0,8],[5,5,8],[-5,5,8]],wall);
 face([[-5,0,-1],[-5,0,8],[-5,5,8],[-5,5,-1]],wood);
 for(const p of polys)paint(p);polys.length=0;
 for(let x=-5;x<=5;x++){const a=project([x,0,-1]),b=project([x,0,8]);g.strokeStyle="#172c3e22";g.lineWidth=dpr;g.beginPath();g.moveTo(...a as [number,number]);g.lineTo(...b as [number,number]);g.stroke()}
 for(let z=0;z<=8;z++){const a=project([-5,0,z]),b=project([5,0,z]);g.beginPath();g.moveTo(...a as [number,number]);g.lineTo(...b as [number,number]);g.stroke()}
 // Window recess and frame, light from the left.
 cube(-3.5,2.1,7.7,3.2,2,.14,"#354d65");cube(-3.35,2.25,7.53,2.9,1.7,.09,room===2?"#182d52":"#b4deee");cube(-2,2.24,7.42,.09,1.72,.12,"#e0e6e8");cube(-3.35,3.05,7.42,2.9,.08,.12,"#e0e6e8");
 // Volumetric couch / bench, cushions, table, shelves and a planter.
 cube(-3.9,.18,5.6,2.9,.42,1.25,seat);cube(-3.9,.59,6.58,2.9,1.04,.29,seat);cube(-4,.45,5.6,.3,.55,1.25,seat);cube(-1.25,.45,5.6,.3,.55,1.25,seat);
 for(let i=0;i<2;i++)cube(-3.65+i*1.13,.57,5.7,1.1,.18,.78,"#c2c9cb");
 cube(2.4,.12,6.5,1.8,.12,.85,wood);for(const x of [2.5,3.95])for(const z of [6.55,7.18])cube(x,.23,z,.13,.9,.13,"#404b55");cube(2.35,1.12,6.43,1.9,.18,.99,wood);
 cube(3.25,.15,4.8,.75,.65,.75,"#a77c60");cube(3.52,.75,5.05,.19,.9,.19,"#62785c");
 for(let i=0;i<4;i++)cube(3.23+i*.16,1.28+(i%2)*.24,4.95+(i%2)*.2,.42,.42,.36,"#719b73");
 cube(.85,.05,7.75,1.4,2.6,.15,"#526171");cube(1.0,.16,7.57,1.1,2.38,.13,wood);cube(1.8,1.2,7.42,.12,.12,.13,"#d3bd83");
 // Cast shadows on floor under furniture and soft window illumination.
 const shadow=(p:V,rx:number,ry:number)=>{const [x,y]=project(p);g.save();g.translate(x,y);g.scale(rx,ry);const grad=g.createRadialGradient(0,0,0,0,0,1);grad.addColorStop(0,"#14253666");grad.addColorStop(1,"#14253600");g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore()};
 shadow([-2.5,.02,6],w*.18,h*.055);shadow([3.1,.02,6.7],w*.12,h*.045);
 polys.sort((a,b)=>b.points.reduce((n,p)=>n+view(p)[2],0)/b.points.length-a.points.reduce((n,p)=>n+view(p)[2],0)/a.points.length);for(const p of polys)paint(p);
 const light=g.createRadialGradient(w*.20,h*.22,0,w*.2,h*.22,w*.7);light.addColorStop(0,"#fff8d328");light.addColorStop(1,"#fff8d300");g.fillStyle=light;g.fillRect(0,0,w,h);
 };
 const observer=new ResizeObserver(render);observer.observe(c);render();return()=>observer.disconnect();
 },[room,pan,zoom]);
 return <canvas ref={ref} aria-hidden="true" style={{position:"absolute",inset:0,width:"100%",height:"100%",display:"block",pointerEvents:"none"}}/>;
}
