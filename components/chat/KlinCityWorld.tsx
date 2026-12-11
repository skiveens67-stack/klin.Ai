"use client";
import {useEffect,useRef} from "react";
import {cityLot,CITY_LOTS,LOT_WIDTH,cityDaylight} from "@/lib/klin-city";
type V=[number,number,number];type Face={p:V[];c:string};
export default function KlinCityWorld({position,door,pan,zoom,hour=12}:{position:number;door:number;pan:number;zoom:number;hour?:number}){
 const ref=useRef<HTMLCanvasElement>(null),state=useRef({position,door,pan,zoom,hour});state.current={position,door,pan,zoom,hour};
 useEffect(()=>{
 const canvas=ref.current,g=canvas?.getContext("2d");if(!canvas||!g)return;let frame=0,last=0,dirty=true;
 const resize=()=>{const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);canvas.width=Math.max(1,Math.round(r.width*d));canvas.height=Math.max(1,Math.round(r.height*d));dirty=true};
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 const render=(now:number)=>{frame=requestAnimationFrame(render);if(document.hidden||!dirty&&now-last<66)return;last=now;dirty=false;
 const {position,door,pan,zoom,hour}=state.current,w=canvas.width,h=canvas.height,faces:Face[]=[];
 const day=cityDaylight(hour),night=day==="night",twilight=day==="sunrise"||day==="sunset"||day==="evening";const light=night?.46:twilight?.77:1;
 const angle=pan*.005,cs=Math.cos(angle),sn=Math.sin(angle),scale=Math.min(w/15,h/8)*zoom;
 const view=([x,y,z]:V):V=>[(x-position)*cs-(z-2)*sn,y,(z-2)*cs+(x-position)*sn+14];
 const proj=(v:V):[number,number]=>{const [x,y,z]=view(v),f=scale*14/Math.max(4,z);return [w*.49+x*f,h*.50+(3.35-y)*f]};
 const poly=(p:V[],c:string)=>faces.push({p,c});
 const paint=(p:Face)=>{g.beginPath();p.p.forEach((v,i)=>{const [x,y]=proj(v);i?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();g.fillStyle=light<1&&/^#[0-9a-f]{6}$/i.test(p.c)?shade(p.c,light):p.c;g.fill()};
 const shade=(c:string,k:number)=>{const n=parseInt(c.slice(1),16);return "#"+[n>>16,(n>>8)&255,n&255].map(v=>Math.min(255,Math.round(v*k)).toString(16).padStart(2,"0")).join("")};
 const cube=(x:number,y:number,z:number,a:number,b:number,d:number,c:string)=>{
 const p:V[]=[[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z],[x,y,z+d],[x+a,y,z+d],[x+a,y+b,z+d],[x,y+b,z+d]];
 for(const [ids,f] of [[[0,3,2,1],1],[[4,5,6,7],.83],[[0,4,7,3],.77],[[1,2,6,5],.89],[[3,7,6,2],1.12]] as [number[],number][])poly(ids.map(i=>p[i]),shade(c,f));};
 const ground=(x:number,z:number,a:number,d:number,c:string)=>paint({p:[[x,0,z],[x+a,0,z],[x+a,0,z+d],[x,0,z+d]],c});
 const shadow=(x:number,z:number,a:number,b:number)=>{const [px,py]=proj([x,.01,z]);g.save();g.translate(px,py);g.scale(a*scale,b*scale);const grad=g.createRadialGradient(0,0,0,0,0,1);grad.addColorStop(0,"#182a3655");grad.addColorStop(1,"#182a3600");g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore()};
 const sky=g.createLinearGradient(0,0,0,h*.78);sky.addColorStop(0,night?"#08152c":twilight?"#717eae":"#8eb8d5");sky.addColorStop(.65,night?"#223751":twilight?"#e7aa83":"#e5e6d9");sky.addColorStop(1,night?"#243d46":twilight?"#b0a99d":"#a8bda0");g.fillStyle=sky;g.fillRect(0,0,w,h);if(night){g.fillStyle="#dce6ef";for(let i=0;i<36;i++){g.globalAlpha=.4+(i%5)*.1;g.fillRect((i*127.37)%w,(i*43.71)%(h*.4),1.7,1.7)}g.globalAlpha=1;g.beginPath();g.arc(w*.22,h*.12,Math.max(5,h*.026),0,Math.PI*2);g.fill()}else{g.fillStyle=twilight?"#ffd5a0":"#fff3c9";g.beginPath();g.arc(w*.17,twilight?h*.29:h*.1,h*.028,0,Math.PI*2);g.fill()}
 ground(position-40,-5,80,22,"#8ca184");ground(position-40,-4,80,4,"#4d5962");ground(position-40,0,80,2.5,"#c6c3b8");ground(position-40,-.10,80,.12,"#e2ded0");ground(position-40,2.40,80,.10,"#8f9489");
 for(let x=Math.floor((position-35)/4)*4;x<position+35;x+=4){ground(x,-2.2,1.8,.08,"#e4d9ad");ground(x,0, .025,2.5,"#999d97")}
 const tree=(x:number,z:number)=>{cube(x,.01,z,.27,2,.27,"#82654d");for(let j=0;j<3;j++)cube(x-.6+j*.35,1.4+j*.26,z-.55,.9,1.2,.9,["#5e865b","#739b68","#85aa72"][j]);shadow(x,z,1,.23)};
 const from=Math.max(0,Math.floor((position-35)/LOT_WIDTH)),to=Math.min(CITY_LOTS-1,Math.ceil((position+35)/LOT_WIDTH));
 for(let i=from;i<=to;i++){const l=cityLot(i),x=l.x;
 if(i===0){ground(-7,1,13,7,"#b5a18c");for(let j=-7;j<6;j+=.52){ground(j,1,.022,7,"#8e7e6d");for(let k=0;k<4;k++)ground(j,1+((k*1.85+(Math.round(j*2)%2)*.6+7)%7),.52,.018,"#9c8974")};cube(-7,0,7.8,13,5.6,.26,"#d9d0c2");cube(-7,0,2,.28,5.6,6,"#d4c8b9");cube(-7,0,7.42,13,.17,.11,"#a99a88");cube(-7,5.32,7.42,13,.15,.11,"#eee5d6");
 cube(-5.8,.2,5.2,3,.55,1.6,"#6f8794");cube(-5.8,.75,6.4,3,1.1,.38,"#6f8794");cube(-5.8,.55,5.2,.35,.7,1.6,"#8b9eaa");cube(-3.1,.55,5.2,.35,.7,1.6,"#8b9eaa");cube(-2.2,.12,4.8,1.5,.12,.8,"#88705a");cube(-2.1,.24,4.9,1.3,.6,.6,"#bca58a");cube(-6.5,0,2.8,1.4,1.1,1.3,"#a7b5b7");
 cube(5.8,0,1.2,.25,3.4,.25,"#706354");cube(5.8,0,3.4,.25,3.4,.25,"#706354");cube(5.8,3.15,1.2,.25,.25,2.45,"#706354");
 // Door swings around the hinge, and the route crosses its opening rather than replacing the scene.
 const a=door*Math.PI*.48,dx=-Math.sin(a)*2.05,dz=Math.cos(a)*2.05;
 poly([[6,.04,3.4],[6+dx,.04,3.4-dz],[6+dx,3.1,3.4-dz],[6,3.1,3.4]],"#ad8b67");cube(-5.02,2.08,7.52,3.24,1.74,.15,"#7f7164");cube(-4.9,2.2,7.32,3,1.5,.14,night?"#283b62":"#8cb9d1");cube(-3.45,2.2,7.16,.09,1.5,.1,"#ece4d5");cube(-4.9,2.88,7.16,3,.08,.1,"#ece4d5");cube(-5.15,2.02,7.10,3.48,.12,.40,"#d6c5ae");shadow(-4.2,5.8,2,.4);continue;}
 if(l.kind==="park"||l.kind==="garden"||l.kind==="plaza"){ground(x-7,2.5,14,10,"#8fae77");ground(x-5,3.7,10,1.1,"#d3c3a3");for(let j=0;j<5;j++)tree(x-6+j*2.8,7+(j%2)*2);cube(x-1.8,.35,5.5,3.2,.18,.65,"#92775d");cube(x-1.8,.54,6,3.2,.75,.14,"#92775d");continue;}
 const bw=l.kind==="college"?14:l.width,bh=l.kind==="neighbor"?3.4:l.kind==="college"?5.8:l.height,z=4;
 cube(x-bw/2,0,z,bw,bh,l.depth,l.color);cube(x-bw/2-.15,bh,z-.12,bw+.3,.25,l.depth+.24,"#65737b");cube(x-bw/2-.06,.04,z-.06,bw+.12,.18,.12,"#78828a");for(let row=1;row<Math.min(4,Math.floor(bh/1.5));row++)cube(x-bw/2-.04,row*1.5,z-.07,bw+.08,.075,.13,"#a1a09b");
 for(let row=0;row<Math.min(4,Math.floor(bh/1.5));row++)for(let j=0;j<Math.floor(bw/1.7);j++){cube(x-bw/2+.59+j*1.7,.84+row*1.5,z-.055,1.17,.87,.08,"#5d6970");cube(x-bw/2+.65+j*1.7,.9+row*1.5,z-.145,1.05,.75,.07,night&&(row+j+i)%3!==0?"#ffe4a3":"#7098ad");cube(x-bw/2+1.14+j*1.7,.9+row*1.5,z-.23,.06,.75,.07,"#d9e0dd");cube(x-bw/2+.61+j*1.7,.8+row*1.5,z-.26,1.13,.09,.20,"#d0c9ba")}
 cube(x-.65,0,z-.1,1.3,2.2,.12,"#6e777a");if(l.kind==="college"){cube(x-3,2.4,z-.2,6,.65,.12,"#355b84");for(let j=-2;j<=2;j++)cube(x+j*1.2-.1,0,z-.6,.2,2.4,.22,"#e0d9cd")}tree(x+bw*.5+1.5,5.5);shadow(x,4,bw*.6,.5);
 }
 faces.sort((a,b)=>b.p.reduce((n,p)=>n+view(p)[2],0)/b.p.length-a.p.reduce((n,p)=>n+view(p)[2],0)/a.p.length);for(const f of faces)paint(f);
 if(night){g.fillStyle="#081b4230";g.fillRect(0,0,w,h)}const glow=g.createRadialGradient(w*.15,h*.15,0,w*.15,h*.15,w*.75);glow.addColorStop(0,night?"#91b6fa14":twilight?"#ffbc7540":"#fff4c828");glow.addColorStop(1,"#fff4c800");g.fillStyle=glow;g.fillRect(0,0,w,h);
 };frame=requestAnimationFrame(render);return()=>{cancelAnimationFrame(frame);observer.disconnect()};
 },[]);
 return <canvas ref={ref} aria-hidden="true" style={{position:"absolute",inset:0,width:"100%",height:"100%",display:"block",pointerEvents:"none"}}/>;
}
