"use client";
import {useEffect,useRef} from "react";
import {robotMotionClip,motionIndex} from "@/lib/klin-motion-library";
import {faceExpression} from "@/lib/klin-face-call";
import type {RobotDesign} from "@/lib/klin-city";
import {companionLooks,useCompanionAppearance} from "./CompanionAppearance";
import type {Appearance} from "./HumanAvatar";
import {DRAW_COLORS,type AvatarItem,type Wardrobe} from "@/lib/avatar-wardrobe";
type Vec=[number,number,number];
type RGB=[number,number,number];
type Face={pts:Vec[];color:RGB;depth:number};
type ToolAnchor="brush-tip"|"left-grip"|"right-grip";
const add=(a:Vec,b:Vec):Vec=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:Vec,n:number):Vec=>[a[0]*n,a[1]*n,a[2]*n];
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(a:Vec)=>mul(a,1/(Math.hypot(...a)||1));
const rgb=(s:string):RGB=>/^#[0-9a-f]{6}$/i.test(s)?[parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)]:[75,131,176];
const light=unit([-0.4,0.7,1]);
const reflection=unit([-.30,.37,1]);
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
 anchors:Partial<Record<ToolAnchor,Vec>>={};
 constructor(private yaw:number,private pitch:number,private smooth=false){}
 view(v:Vec):Vec {const c=Math.cos(this.yaw),s=Math.sin(this.yaw),x=v[0]*c-v[2]*s,z=v[0]*s+v[2]*c,p=Math.cos(this.pitch),q=Math.sin(this.pitch);return [x,v[1]*p-z*q,v[1]*q+z*p]}
 ellipsoid(center:Vec,r:Vec,color:string,axis?:Vec,material?:AvatarItem,detail=10,shape=1){
  const Y=axis?unit(axis):[0,1,0] as Vec,X=unit(cross(Y,Math.abs(Y[2])>.95?[1,0,0]:[0,0,1])),Z=unit(cross(X,Y));
  if(this.smooth)detail=Math.max(16,Math.round(detail*1.4));
  const lat=this.smooth?Math.max(10,Math.round(detail*.57)):detail>=16?10:6,power=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),shape);
  const vert=(i:number,j:number):Vec=>{const a=Math.PI*i/lat,b=2*Math.PI*j/detail;return this.view(add(center,add(add(mul(X,r[0]*power(Math.sin(a))*power(Math.cos(b))),mul(Y,r[1]*power(Math.cos(a)))),mul(Z,r[2]*power(Math.sin(a))*power(Math.sin(b))))))};
  const vertices=Array.from({length:lat+1},(_,i)=>Array.from({length:detail},(_,j)=>vert(i,j)));const centerView=this.view(center);
  for(let i=0;i<lat;i++)for(let j=0;j<detail;j++){
   const next=(j+1)%detail,pts=[vertices[i][j],vertices[i+1][j],vertices[i+1][next],vertices[i][next]];
   let normal=unit(cross(sub(pts[1],pts[0]),sub(pts[3],pts[0])));const mid=mul(pts.reduce((s,p)=>add(s,p),[0,0,0] as Vec),.25);
   if(dot(normal,sub(mid,centerView))<0)normal=mul(normal,-1);
   if(normal[2]<-.02)continue;
   const diffuse=Math.max(0,dot(normal,light));
   const shine=Math.pow(Math.max(0,dot(normal,reflection)),color==="#102942"?32:16);
   const shade=this.smooth?.57+.47*diffuse+.14*shine+.08*Math.max(0,normal[1]):.58+.51*diffuse+.12*Math.pow(Math.max(0,normal[2]),7);
   const uv=(j+.5)/detail,v=(i+.5)/lat;
   this.faces.push({pts,color:tint(cloth(material,color,uv,v),shade),depth:mid[2]});
  }
 }
 limb(a:Vec,b:Vec,radius:number,color:string,material?:AvatarItem){const diff=sub(b,a);this.ellipsoid(mul(add(a,b),.5),[radius,Math.hypot(...diff)*.56,radius],color,diff,material,8)}
 draw(g:CanvasRenderingContext2D,w:number,h:number,scale:number,cx:number,cy:number){
  this.faces.sort((a,b)=>a.depth-b.depth);g.clearRect(0,0,w,h);
  for(const face of this.faces){const c=face.color;g.fillStyle="rgb("+c.join(",")+")";g.strokeStyle=g.fillStyle;g.lineWidth=this.smooth?.9:.55;g.beginPath();face.pts.forEach((p,i)=>{const x=cx+p[0]*scale,y=cy-p[1]*scale;i?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();g.fill();g.stroke()}
 }
}
function makeHuman(t:number,appearance:Appearance,wardrobe:Wardrobe,mode:string,action:boolean,service?:number,call?:{index:number;speaking:boolean}){
 const {hair,style}=appearance,skin=wardrobe.skin?.color||appearance.skin,shirt=wardrobe.shirt?.color||appearance.outfit,pants=wardrobe.pants?.color||"#293b53";
 const stride=mode==="walk"||mode==="run",speed=mode==="run"?13:7,swing=stride?Math.sin(t*speed):0,jump=mode==="jump"?Math.max(0,Math.sin(t*6))*13:0,base=jump+(mode==="sit"?-10:Math.sin(t*2)*.6),m=new Mesh(service===undefined?(call?(mode==="charge"?Math.PI*Math.sin(Math.min(1,t/5)*Math.PI):-.12+Math.sin(t*.6)*.10):-.27+Math.sin(t*.7)*.11):- .12,.10,!!call);
 const face=faceExpression(call?.index??0),gaze=[0,-.8,.8,0,0,.6,-.6,.35][face.gaze],gazeY=[0,0,0,-.7,.7,-.45,.45,.65][face.gaze],eyeHeight=call?([2.5,1.2,3.1,1.8,2.8,.35][face.eyes]*(t%4.8>4.6?.14:1)):2.5;
 const P=(x:number,y:number,z=0):Vec=>[x+(service===undefined?0:30),y+base,z];
 const phase=service===undefined?0:(service/100*3)%1,tilt=service===undefined?0:Math.min(1,phase*6,(1-phase)*7),grip:Vec=[7-7*tilt,18+9*tilt,8];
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
  m.ellipsoid(P(s*4.8,45,9),[2.05,eyeHeight,1.1],"#f5f8ff");m.ellipsoid(P(s*4.8+gaze,45+gazeY,10),[1.25,Math.min(1.7,eyeHeight),.6],"#253a48");
  m.ellipsoid(P(s*4.8+gaze,45.6+gazeY,10.6),[.45,Math.min(.45,eyeHeight),.25],"#ffffff");
  m.ellipsoid(P(s*4.8,49+(call?[0,1.5,-1.1,.5,2,-.5][face.brows]:0),8.6),[3,.7,.7],hair,call?[1,([0,.2,-.25,.4,-.4,.1][face.brows])*s,0]:undefined);
  const hip=P(s*5,-2,0),legSwing=s*swing*7,knee=P(s*5,-17,mode==="sit"?13:legSwing),ankle=P(s*5,-30,mode==="sit"?15:-legSwing*.7);
  m.limb(hip,knee,5.4,pants,wardrobe.pants);m.limb(knee,ankle,4.4,pants,wardrobe.pants);m.ellipsoid(add(ankle,[0,-2,2.4]),[5.4,3.5,8],"#18283d");
  const shoulder=P(s*11,25,0),wave=(mode==="wave"&&s===1),dance=mode==="dance",pour=action&&s===1;
  let elbow:Vec=service!==undefined&&s===-1?[16,18+4*tilt,7]:P(s*(wave||dance||pour?18:14),wave?38:dance?24+Math.sin(t*7)*8:pour?28:13,s*swing*-5+(pour?8:0));
  let hand:Vec=service!==undefined&&s===-1?grip:P(s*(wave?18:dance?20:pour?23:14),wave?49+Math.sin(t*9)*3:dance?33+Math.sin(t*7)*8:pour?23:3,(wave?5:pour?10:0)-s*swing*7);
  if(call){if(mode==="scratch"&&s===1){elbow=P(18,31,3);hand=P(10,46+Math.sin(t*10)*2,2)}else if(mode==="pickup"||mode==="pet"){elbow=P(s*16,13,9);hand=P(s*7,mode==="pickup"?18:5+Math.sin(t*4),18)}else if(mode==="charge"&&s===1){elbow=P(17,14,-4);hand=P(8,18,-10)} }
  m.ellipsoid(shoulder,[5,5,5],shirt,undefined,wardrobe.shirt);m.limb(shoulder,elbow,4.9,shirt,wardrobe.shirt);m.limb(elbow,hand,3.5,skin);m.ellipsoid(hand,[4,4.8,3],skin);
  for(let i=0;i<4;i++)m.ellipsoid(add(hand,[(i-1.5)*1.55,-3,1]),[.9,2.2,.95],skin,undefined,undefined,6);
 }
 m.ellipsoid(P(0,41.2,10.1),[2.1,2.8,2],skin);m.ellipsoid(P(0,36.7,9.2),[call?[4.3,4.8,3.7,3.4,2.1,5,3.8,2.8,4.5,3.1][face.mouth]:4.3,call?(call.speaking?.65+Math.abs(Math.sin(t*10))*1.5:[.4,.8,.65,1.3,2,.9,1.1,.3,1.6,.55][face.mouth]):.75,.65],"#653a3a");
 if(call&&mode==="charge"){m.ellipsoid(P(8,18,-11),[4,7,3],"#63c8e6",undefined,undefined,16,.65);m.ellipsoid(P(8,25,-11),[2,1.5,2],"#e4edf8");m.ellipsoid(P(0,15,-8),[5,8,1.5],"#355069",undefined,undefined,16,.6)}
 if(service!==undefined)addServiceRobot(m,t,service,grip,tilt,phase);return m;
}
function addServiceRobot(m:Mesh,t:number,progress:number,grip:Vec,tilt:number,phase:number){
 const P=(x:number,y:number,z=0):Vec=>[x-31,y,z],silver="#b9d7eb",blue="#4779a5",dark="#18344f",cyan="#83edff";
 // The robot faces away, exposing the recessed service port. All parts share one world and depth sort.
 m.ellipsoid(P(0,43),[15,12,10],silver,undefined,undefined,24,.55);
 m.ellipsoid(P(0,43,9),[11,8,2],blue,undefined,undefined,16,.55);
 for(const side of [-1,1]){
 const a=P(side*9,53),b=P(side*13,65+Math.sin(t*2+side)*1.4);m.limb(a,b,1.7,silver);m.ellipsoid(b,[2.7,2.7,2.7],cyan);
 const shoulder=P(side*14,27),elbow=P(side*18,15,0),hand=P(side*17,6,1);m.ellipsoid(shoulder,[5,5,5],dark);m.limb(shoulder,elbow,4.3,silver);m.ellipsoid(elbow,[3.5,3.5,3.5],blue);m.limb(elbow,hand,3.6,blue);m.ellipsoid(hand,[4,4.5,3.4],silver);
 const hip=P(side*6,-2),knee=P(side*6,-17),foot=P(side*6,-29);m.ellipsoid(hip,[4,4,4],dark);m.limb(hip,knee,4.6,silver);m.ellipsoid(knee,[3.7,3.7,3.7],dark);m.limb(knee,foot,4.4,blue);m.ellipsoid(add(foot,[0,-2,-2]),[5.5,3.5,7],silver);
 }
 m.ellipsoid(P(0,16),[13,17,8],silver,undefined,undefined,20,.58);
 m.ellipsoid(P(0,-1),[10,5,6],blue,undefined,undefined,12,.65);
 m.ellipsoid(P(0,16,8.5),[9,10,2],dark,undefined,undefined,20,.55);
 m.ellipsoid(P(0,11+progress*.09,10.5),[4,Math.max(1,progress*.075),1.2],"#e2bb65",undefined,undefined,14,.6);
 const open=Math.min(1,progress/5,(100-progress)/5),hatch=P(-9-6*open,16,9+4*open);
 m.ellipsoid(hatch,[Math.max(2,7-5*open),10,1.7],blue,undefined,undefined,18,.48);
 const axis=unit([-tilt,.85*(1-tilt)-.2*tilt,0.10]),body=add(grip,mul(axis,2)),tip=add(body,mul(axis,11));
 m.ellipsoid(body,[4.8,7.6,4.8],"#bd8c3c",axis,undefined,20,.6);
 m.ellipsoid(add(body,mul(axis,-1)),[4.85,3.8,4.85],"#e8c97f",axis,undefined,16,.55);
 m.ellipsoid(add(body,mul(axis,8)),[2.6,2.2,2.6],silver,axis);
 m.limb(add(body,mul(axis,8)),tip,1.6,dark);
 if(tilt>.75&&progress<99){
 const inlet=P(8,24,10);const control=add(mul(add(tip,inlet),.5),[0,-3,0]);
 m.limb(tip,control,.7,"#ffce75");m.limb(control,inlet,.7,"#e7ae47");
 }
}

type CompanionPalette=(typeof companionLooks)[keyof typeof companionLooks];
function makeDog(t:number,mode:string,palette:CompanionPalette){
 const walk=["walk","walkdog","dogwalk","dogrun","dogfetch"].includes(mode),standing=mode==="dogstand",sitting=mode==="dogsit",bow=mode==="dogbow"||mode==="dogstretch",sleep=mode==="dogsleep",pawMode=mode==="dogpaw"||mode==="dogwave";
 const happy=["doghappy","dogplay","dogpet","dogfeed","dogfetch"].includes(mode),sad=mode==="dogsad",alert=mode==="dogalert"||mode==="dogsurprise",roll=mode==="dogroll",run=mode==="dogrun"||mode==="dogfetch";
 const phase=Math.sin(t*(run?13:8)),ease=Math.min(1,t*2),pitch=(standing?.65:bow?-.42:sitting?.34:sleep?.12:0)*ease;
 const bob=mode==="dogjump"?Math.max(0,Math.sin(t*4))*13:walk?Math.abs(phase)*(run?4:2.3):sleep?-8:happy?Math.abs(Math.sin(t*5))*2:Math.sin(t*2)*.8;
 const yaw=mode==="dogspin"?t*2.5:walk?-.95:mode==="doglook"?-.04:-.35+Math.sin(t*.5)*.12;
 const m=new Mesh(yaw,.10,true),P=(x:number,y:number,z=0):Vec=>{const a=roll?Math.sin(t*1.3)*Math.PI:0,yy=y*Math.cos(pitch)+(z+15)*Math.sin(pitch);return [x*Math.cos(a)-yy*Math.sin(a),x*Math.sin(a)+yy*Math.cos(a)+bob-6*Math.abs(pitch)+(roll?8:0),-y*Math.sin(pitch)+(z+15)*Math.cos(pitch)-15]};
 const H=(x:number,y:number,z=0):Vec=>{const a=walk?0:yaw*.98,tilt=walk?0:Math.sin(t*(happy?2.4:1.2))*(happy?.19:.09);return P(x*Math.cos(a)+z*Math.sin(a),y+x*tilt+(sad?-3:happy?Math.sin(t*3)*1.5:0),z*Math.cos(a)-x*Math.sin(a)+12)};
 const {shell:steel,trim:blue,edge,joint}=palette,dark="#102942",cyan="#79ecff";
 // Compact quadruped chassis, layered armor and a separate neck joint.
 m.ellipsoid(P(0,3,-9),[11,10,20],blue,undefined,undefined,20,.67);
 m.ellipsoid(P(0,8,-10),[10.9,6,18.4],steel,undefined,undefined,20,.6);
 m.ellipsoid(P(0,3,9),[10,10,8],edge,undefined,undefined,16,.7);
 m.ellipsoid(P(0,12,10),[6,7,6],joint,undefined,undefined,12,.72);
 // Bright collar with raised metal buckle and gold tag, visible below the head.
 m.ellipsoid(P(0,11,12),[9.7,3.3,10.1],"#ad263f",undefined,undefined,24,.72);
 m.ellipsoid(P(0,11.4,12),[10,1.15,10.4],"#f66a76",undefined,undefined,24,.75);
 m.ellipsoid(P(0,10.6,22.5),[3.5,2.6,1.4],"#f4c66a",undefined,undefined,16,.6);
 m.ellipsoid(P(0,6.8,22.5),[2.7,3.2,1.1],"#ffd986",undefined,undefined,16,.75);
 m.ellipsoid(P(0,7,23.6),[1.1,1.2,.6],"#a87633");
 // Rounded rectangular visor and short canine muzzle use the same palette as Klinie.
 m.ellipsoid(H(0,24,0),[14.5,12.5,12],steel,undefined,undefined,24,.57);
 m.ellipsoid(H(0,25,8),[12.6,8.5,5.8],dark,undefined,undefined,24,.55);
 m.ellipsoid(H(0,17.1,12),[8.8,4.3,5.8],edge,undefined,undefined,18,.72);
 m.ellipsoid(H(0,18.5,17),[3.6,2.3,1.7],joint,undefined,undefined,12,.65);
 m.ellipsoid(H(0,15.2,17),[3.8,mode==="dogbark"?1.8+Math.abs(phase)*2:happy?2.0+Math.abs(phase)*.6:alert?1.8:.65,.7],dark);
 if(happy)m.ellipsoid(H(0,13.8,18),[2.1,2.8,1.0],"#ee8b9b",undefined,undefined,12,.7);
 const blink=sleep?.12:t%4.8>4.57?.18:sad?.54:happy?.69:alert?1.24:1;
 for(const side of [-1,1]){
  // Short, folded mechanical ears, not long rabbit-like antennae.

  m.ellipsoid(H(side*13,27+(happy?Math.sin(t*7+side)*2:alert?3:sad?-2:0),-1),[4.8,8.6,3.7],blue,[side*(alert?.35:.8),sad?-.94:-.6,.14+Math.sin(t*5+side)*.23],undefined,20,.72);
  m.ellipsoid(H(side*16,25+(happy?Math.sin(t*7+side)*2:alert?3:sad?-2:0),1),[2.7,5.2,2],steel,[side*(alert?.35:.8),sad?-.94:-.6,.14+Math.sin(t*5+side)*.23],undefined,14,.72);
  // Keep eye color consistent across every mood; expression uses shape and blinking only.
  m.ellipsoid(H(side*5.5,25,16.8),[2.7,3.8*blink,1.1],cyan,undefined,undefined,16,.68);
  m.ellipsoid(H(side*5.5,26.1,17.9),[1.1,1.1*blink,.35],"#e8ffff");
  m.ellipsoid(H(side*13.7,22,-2),[1.7,4,4],joint,undefined,undefined,12,.6);
  for(const z of [-21,7]){
   const phase=Math.sin(t*(run?13:8))*(z<0?-side:side),stride=walk?phase*(run?9:6):0,lift=walk?Math.max(0,phase)*(run?6:4):0;
   const raised=z>0&&(standing||pawMode&&side===1),raise=raised?ease*(standing?10:9+(mode==="dogwave"?phase*3:0)):0;const hip=P(side*8,-1,z),knee=P(side*8.7,-8+raise*.3,z+stride*.65+raise*.6),paw=P(side*8.7,-15+lift+raise-(walk?bob:0)+(sleep||sitting?4:0),z+stride+raise*1.15+(bow&&z>0?6:0));
   m.ellipsoid(hip,[4.7,4.7,4.7],edge,undefined,undefined,12,.8);
   m.limb(hip,knee,3.8,steel);m.ellipsoid(knee,[3.7,3.7,3.7],joint);
   m.limb(knee,paw,3.2,blue);
   m.ellipsoid(paw,[4.8,3.2,6.1],edge,undefined,undefined,16,.58);
   m.ellipsoid(add(paw,[0,-1.8,1]),[4.2,1.4,5.5],joint,undefined,undefined,12,.65);
  }
  m.ellipsoid(P(side*10,5,-9),[1.2,2.2,7],cyan,undefined,undefined,12,.55);
 }
 const wag=Math.sin(t*(happy?11:walk?8:sad?1.5:4.5))*(sad?1.5:happy?12:7);const tailBase=P(0,7,-28),tailMid=P(wag*.55,sad?9:14,-32),tailEnd=P(wag,sad?6:20,-35);
 m.ellipsoid(tailBase,[3.8,3.8,3.8],joint);m.limb(tailBase,tailMid,2.6,steel);m.limb(tailMid,tailEnd,2.2,blue);m.ellipsoid(tailEnd,[2.8,2.8,2.8],cyan);
 m.ellipsoid(P(0,14,-10),[6.5,2.2,6.2],joint,undefined,undefined,16,.6);
 m.ellipsoid(P(0,15.7,-10),[3.5,1.3,3.5],cyan);
 m.ellipsoid(P(0,5,17),[6,5,1.7],dark,undefined,undefined,16,.55);
 for(const [a,b] of [[[ -2,2,19],[-2,8,19]],[[-2,5,19],[2,8,19]],[[-2,5,19],[2,2,19]]])m.limb(P(a[0],a[1],a[2]),P(b[0],b[1],b[2]),.65,"#8db7ff");
 return m;
}
// Same rounded, lit surface renderer as the dog; no CSS boxes for this robot.
function makeRobot(t:number,mode:string,variant:number,mouth:number,boost:boolean,expression:number,mood:string,outfit:string,heading:number,design?:RobotDesign,phoneHold=0,headTurn=0,palette:CompanionPalette=companionLooks.classic){
 const family=mode==="joy"?"jump":mode==="dogpet"?"pet":mode==="sleep"?"sit":mode;const clip=robotMotionClip(motionIndex(family,variant)),u=t*clip.pace,amp=clip.reach,ph=clip.phase;
 const gait=mode==="walk"||mode==="run",dance=mode==="dance",flying=mode==="glide"||boost,jump=mode==="jump"||mode==="joy",sit=mode==="sit"||mode==="sleep";
 const stride=gait?Math.sin(u*(mode==="run"?11:6.5)):0, groove=Math.sin(u*5+ph);
 const lift=flying?6+Math.sin(u*2)*1.4:jump?Math.max(0,Math.sin(u*4))*9:sit?-5:gait?Math.abs(stride)*1.5:dance?Math.abs(groove)*2:Math.sin(u*2)*.55;
 const yaw=mode==="spin"?u*1.6:gait?Math.sin(u*3)*.14-.25:dance?groove*.22:-.10+Math.sin(u*.7+ph)*.13;
 const m=new Mesh(yaw+heading,.08,true),steel=design?.shell??palette.shell,blue=design?.trim??palette.trim,edge=design?companionLooks.classic.edge:palette.edge,dark="#102942",cyan=design?.eye??"#79ecff",joint=design?companionLooks.classic.joint:palette.joint;
 const bodyWidth=design?.bodyWidth??1,headWidth=design?.headWidth??1,headHeight=design?.headHeight??1;
 const P=(x:number,y:number,z=0):Vec=>[x,y+lift,z];
 const face=faceExpression(expression);const tilt=(mode==="think"?-.10:mode==="shake"?Math.sin(u*6)*.17:mode==="lookaround"?Math.sin(u*2)*.22:dance?groove*.09:Math.sin(u*.9+ph)*.045)*amp;const nod=mode==="nod"?Math.sin(u*5)*.18:mode==="bow"?.24+Math.sin(u*2)*.15:0;
 const H=(x:number,y:number,z=0):Vec=>{
  const width=x*headWidth,height=(y-35)*headHeight;
  const across=width*Math.cos(tilt)-height*Math.sin(tilt),depth=z*Math.cos(nod)+height*Math.sin(nod);
  return P(across*Math.cos(headTurn)-depth*Math.sin(headTurn),35+width*Math.sin(tilt)+height*Math.cos(tilt)-z*Math.sin(nod),across*Math.sin(headTurn)+depth*Math.cos(headTurn));
 };
 m.ellipsoid(P(0,4),[14*bodyWidth,12,10],blue,undefined,undefined,24,.65);
 m.ellipsoid(P(0,12,1),[15*bodyWidth,14,11],steel,undefined,undefined,24,.64);
 const clothing:Record<string,[string,string]>={casual:["#397f9d","#c4e2ee"],college:["#344f85","#f2cf83"],work:["#475566","#ced9e3"],sports:["#277d73","#f3d16b"],pajamas:["#8c7baf","#dfd6f5"],formal:["#293348","#f1f1f2"],jacket:["#98614e","#f0c69c"]};const garment=clothing[outfit];if(garment){m.ellipsoid(P(0,11,1),[15.7,14.3,11.5],garment[0],undefined,undefined,24,.78);m.ellipsoid(P(0,23,2),[8.4,2.4,7.1],garment[1],undefined,undefined,18,.8);m.ellipsoid(P(0,-1,1),[14.4,2,10.7],garment[1],undefined,undefined,20,.8);if(outfit==="college"||outfit==="jacket")m.ellipsoid(P(0,23,-6),[10,5,6],garment[0],undefined,undefined,18,.8);if(outfit==="formal"||outfit==="work"){m.limb(P(-3,23,11),P(0,18,13),1.2,garment[1]);m.limb(P(3,23,11),P(0,18,13),1.2,garment[1]);}}
 m.ellipsoid(P(0,11,10),[10.8,9.8,2.4],dark,undefined,undefined,20,.65);
 m.ellipsoid(P(0,12,12.4),[7.2,6.5,1.2],blue,undefined,undefined,18,.7);
 for(const [a,b] of [[[-3,7,14],[-3,17,14]],[[-3,12,14],[3,17,14]],[[-3,12,14],[3,7,14]]])m.limb(P(a[0],a[1],a[2]),P(b[0],b[1],b[2]),.9,cyan);
 m.ellipsoid(P(0,-7),[12,5,8],joint,undefined,undefined,18,.7);
 m.ellipsoid(P(0,25),[7,6,7],joint);
 m.ellipsoid(H(0,37),[18.3*headWidth,14.5*headHeight,13.8],steel,undefined,undefined,28,design?.visorShape??.58);
 m.ellipsoid(H(0,38,10),[15.4*headWidth,10.5*headHeight,6.6],dark,undefined,undefined,28,design?.visorShape??.55);
 const blink=u%4.6>4.42?.13:mood==="sad"?.6:mood==="angry"?.65:mood==="surprise"?1.18:1;const gaze=[0,-1.3,1.3,0,0,.8,-.8,.5][face.gaze],gazeY=[0,0,0,-1,1,-.7,.7,.9][face.gaze];
 for(const side of [-1,1]){
  m.ellipsoid(H(side*15.8,37,0),[3,5.3,5],blue,undefined,undefined,18,.65);
  const eyeX=side*6.5+gaze+Math.sin(u*.9+ph)*.35,eyeY=39+gazeY,eyeH=[4.1,2,4.8,2.9,3.6,.9][face.eyes]*blink;const brow=mood==="angry"?-.55:mood==="sad"?.5:[0,.3,-.3,.5,-.5,.1][face.brows];m.ellipsoid(H(eyeX,eyeY,17.7),[3.05,eyeH,1.1],cyan,undefined,undefined,18,.66);m.ellipsoid(H(eyeX-.65,eyeY+.8,18.65),[.9,Math.min(1.15,eyeH),.35],"#e8ffff");m.ellipsoid(H(side*6.5,44.3+[0,.6,-.5,.8,-.8,.3][face.brows],16.7),[3.2,.65,.8],cyan,undefined,undefined,12,.8);if(Math.abs(brow)>.2)m.limb(H(side*4,44.3+brow*2,17.3),H(side*9,44.3-brow*2,17.3),.54,cyan);
  const antenna=design?.antenna??"pair";
  if(antenna==="pair"||antenna==="short"||antenna==="center"&&side===1){
   const root=antenna==="center"?H(0,50,-1):H(side*10,48,-1);
   const tip=antenna==="center"?H(Math.sin(u*2)*1.2,61,-1):H(side*(12+Math.sin(u*2+side)*1.2),antenna==="short"?53:57,-1);
   m.ellipsoid(root,[3.1,2.9,3],joint);m.limb(root,tip,1.5,steel);m.ellipsoid(tip,[3.1,3.1,3.1],cyan,undefined,undefined,16);
  }
  const step=side*stride*amp,hip=P(side*7,-8),knee=P(side*8,-19+(sit?5:Math.max(0,step)*2),step*5),foot=P(side*8,-29+(sit?7:Math.max(0,step)*3),sit?10:step*8);
  m.ellipsoid(hip,[5.5,5.5,5.5],joint);m.limb(hip,knee,5.3,steel);m.ellipsoid(knee,[4.6,4.6,4.6],joint);m.limb(knee,foot,4.8,blue);
  m.ellipsoid(add(foot,[0,-1,2.4]),[6.5,4.3,8.5],edge,undefined,undefined,20,.60);m.ellipsoid(add(foot,[0,-3.5,2.4]),[6.1,1.7,8.1],joint,undefined,undefined,16,.65);
  if(flying){m.ellipsoid(add(foot,[0,-7,1]),[2.6,5.8+Math.sin(u*18+side)*1.2,2.6],"#398fe8");m.ellipsoid(add(foot,[0,-6,1]),[1.5,3.2,1.5],"#c8faff");}
  const shoulder=P(side*14*bodyWidth,20),wave=mode==="wave"&&side===1,point=mode==="point"&&side===1,pet=mode==="pet"||mode==="dogpet";
  const thinking=mode==="think"&&side===1;const swing=step*-6+(dance?groove*4:0);let elbow=P(side*(wave||point?20:18),wave?27:thinking?23:point?19:pet?5:9+(dance?groove*5:0),swing+((point||pet)?6:0));
  let hand=P(side*(wave?21:thinking?9:point?25:pet?12:18),wave?36+Math.sin(u*8+ph)*3*amp:thinking?29:point?19:pet?1:1+(dance?groove*7:0),swing*1.35+((point||pet||thinking)?13:0));
  if(mode==="shrug"){elbow=P(side*21,17,2);hand=P(side*25,23+groove*amp,5)}else if(mode==="clap"){elbow=P(side*18,16,9);hand=P(side*(3+Math.abs(Math.sin(u*5))*7*amp),21,18)}else if(mode==="stretch"){elbow=P(side*18,32,0);hand=P(side*20,46+groove*amp,1)}else if(mode==="salute"&&side===1){elbow=P(22,29,7);hand=P(10,45,17)}else if(mode==="crossarms"){elbow=P(side*16,9,7);hand=P(-side*5,17,16)}else if(mode==="hips"){elbow=P(side*23,8,0);hand=P(side*13,0,8)}else if(mode==="bow"){elbow=P(side*17,8,5);hand=P(side*12,0,12)}
  if(mode==="paint"&&side===1){
   const stroke=Math.sin(u*6);
   elbow=P(18,16,7);
   hand=P(15+stroke*2,24+stroke*3,19);
   const handle=add(hand,[-4,1,-1]),ferrule=add(hand,[8,4,3]),tip=add(hand,[13,5,4]);
   m.limb(handle,ferrule,1.3,"#c79670");
   m.limb(add(ferrule,[-3,-1,-1]),ferrule,1.65,edge);
   m.limb(ferrule,tip,1.48,"#735746");
   m.anchors["brush-tip"]=tip;
  }else if(mode==="banner"||mode==="bannerdown"){
   elbow=P(side*21,mode==="banner"?12:7,6);
   hand=P(side*15,mode==="banner"?20:9,18);
   m.anchors[side===-1?"left-grip":"right-grip"]=add(hand,[0,1,3]);
  }
  if(side===-1&&phoneHold>.01){
   const wrist=P(-25,27+Math.sin(u*3)*.8,16);
   elbow=add(elbow,mul(sub(P(-22,15,7),elbow),phoneHold));
   hand=add(hand,mul(sub(wrist,hand),phoneHold));
   if(phoneHold>.16){
    const phone=add(hand,[-2,2.6,3.5]);
    m.ellipsoid(phone,[3,5.1,1.2],"#23374b",undefined,undefined,18,.46);
    m.ellipsoid(add(phone,[0,0,1.15]),[2.4,4.5,.22],"#3e6381",undefined,undefined,16,.48);
    m.ellipsoid(add(phone,[1.2,3.1,1.4]),[.76,.76,.35],"#a4d9e9");
   }
  }
  if(garment){m.ellipsoid(shoulder,[6.8,6.4,6.5],garment[0],undefined,undefined,16,.8);m.limb(shoulder,elbow,5.6,garment[0]);}
  m.ellipsoid(shoulder,[6.3,6,6],edge,undefined,undefined,16,.72);m.limb(shoulder,elbow,5.1,steel);m.ellipsoid(elbow,[4.5,4.5,4.5],joint);m.limb(elbow,hand,4.6,blue);m.ellipsoid(hand,[5.1,5.3,4.3],steel,undefined,undefined,18,.72);
  for(let i=0;i<4;i++)m.ellipsoid(add(hand,[(i-1.5)*1.8,-3.7,1.9]),[.95,2.1,1.15],edge,undefined,undefined,8);
 }
 const widths=[4.1,4.8,3.6,3.3,2.3,5,3.9,2.8,4.5,3.1],heights=[.45,.8,.65,1.3,2,.9,1.1,.35,1.6,.55];const open=Math.max(.45,Math.min(3.4,heights[face.mouth]+mouth*2.7+(mood==="surprise"?1:0)));const width=widths[face.mouth];const curve=mood==="angry"||mood==="sad"||mood==="uncomfortable"?-1.8:mood==="happy"?1.6:face.mouth%3===0?1:face.mouth%3===1?-.8:0;if(mouth>.08||open>1.5)m.ellipsoid(H(0,32.4,17.5),[width,open,1],cyan,undefined,undefined,18,.8);else{m.limb(H(-width,32.4+curve,17.5),H(0,32.4,18),.65,cyan);m.limb(H(0,32.4,18),H(width,32.4+curve,17.5),.65,cyan);}
 return m;
}
const EMPTY_WARDROBE:Wardrobe={};
export function drawLocalQaFrame(canvas:HTMLCanvasElement,kind:"expression"|"movement",id:number,time:number){
 const clip=robotMotionClip(id);
 const mesh=makeRobot(time,kind==="expression"?"idle":clip.family,kind==="expression"?0:id%100,0,false,kind==="expression"?id:0,"neutral","",0);
 const context=canvas.getContext("2d",{willReadFrequently:true});
 if(context)mesh.draw(context,canvas.width,canvas.height,2.9,canvas.width/2,canvas.height*.64);
}
export default function CompanionMesh({kind,appearance,wardrobe=EMPTY_WARDROBE,motion="idle",action=false,progress=0,faceIndex=0,callMode=false,speaking=false,tools,design}:{kind:"human"|"dog"|"service"|"robot";appearance?:Appearance;wardrobe?:Wardrobe;motion?:string;action?:boolean;progress?:number;faceIndex?:number;callMode?:boolean;speaking?:boolean;tools?:"brush"|"banner";design?:RobotDesign}){
 const {looks}=useCompanionAppearance();
 const palette=companionLooks[kind==="dog"?looks.dog:looks.robot];
 const motionRef=useRef(motion),ref=useRef<HTMLCanvasElement>(null),progressRef=useRef(progress),callRef=useRef({index:faceIndex,speaking});
 motionRef.current=motion;
 progressRef.current=progress;
 callRef.current={index:faceIndex,speaking};
 const dog=kind==="dog",robot=kind==="robot",service=kind==="service";
 const humanMotion=dog||robot?"":motion;
 useEffect(()=>{
  const canvas=ref.current,g=canvas?.getContext("2d");
  if(!canvas||!g)return;
  g.imageSmoothingEnabled=true;
  g.imageSmoothingQuality="high";
  const reduce=window.matchMedia("(prefers-reduced-motion: reduce)");
  const anchors=Array.from(canvas.parentElement?.querySelectorAll<HTMLElement>("[data-tool-anchor]")??[]);
  let active=true,visible=true,frame=0,last=0,robotTime=0,phoneHold=0,headTurn=0;
  const origin=performance.now();
  let robotPrevious=origin;
  const draw=(time:number)=>{
   if(!active)return;
   if(visible&&!document.hidden&&(time-last>(callMode?100:dog?55:60)||last===0)){
    last=time;
    const parent=canvas.closest<HTMLElement>("[data-action]");
    const mode=dog?(parent?.dataset.dogMotion||motionRef.current):(parent?.dataset.action||motionRef.current);
    const scene=robot?canvas.closest<HTMLElement>(".klin-robot-scene"):null;
    const dt=Math.min(.12,Math.max(0,(time-robotPrevious)/1000));
    const rt=reduce.matches?0:scene?.dataset.paused==="true"?robotTime:robotTime+dt;
    robotTime=rt;
    robotPrevious=time;
    const call=canvas.closest<HTMLElement>(".klin-call-robot");
    const mouth=Number(call?.style.getPropertyValue("--klin-mouth")||0);
    const heading=Number(scene?.dataset.heading)||0;
    const t=reduce.matches?0:(time-origin)/1000;
    const poseBlend=reduce.matches?1:1-Math.exp(-dt*8);
    phoneHold+=((call?.dataset.phone==="true"?1:0)-phoneHold)*poseBlend;
    headTurn+=((Number(call?.dataset.gaze)||0)-headTurn)*poseBlend;
    const mesh=robot?makeRobot(rt,scene?.dataset.mode||motionRef.current,Number(scene?.dataset.variant||0),Number.isFinite(mouth)?mouth:0,scene?.dataset.boost==="true",Number(call?.dataset.expression||0),call?.dataset.emotion||scene?.dataset.expression||"neutral",call?.dataset.outfit||"",heading,design,phoneHold,headTurn,palette):dog?makeDog(rt,mode,palette):appearance?makeHuman(t,appearance,wardrobe,humanMotion,action,service?progressRef.current:undefined,callMode?callRef.current:undefined):null;
    const scale=robot?2.9:service?3.1:dog?3.8:callMode?3.8:2.45;
    const x=canvas.width/2,y=canvas.height*(robot ? .64 : callMode&&!dog ? .68 : .69);
    mesh?.draw(g,canvas.width,canvas.height,scale,x,y);
    for(const anchor of anchors){
     const point=mesh?.anchors[anchor.dataset.toolAnchor as ToolAnchor];
     if(mesh&&point){
      const [worldX,worldY]=mesh.view(point);
      anchor.style.left=((x+worldX*scale)/canvas.width*100)+"%";
      anchor.style.top=((y-worldY*scale)/canvas.height*100)+"%";
     }
     anchor.dataset.ready=String(!!point);
    }
   }
   if(visible&&!document.hidden&&!reduce.matches)frame=requestAnimationFrame(draw);
  };
  const refresh=()=>{cancelAnimationFrame(frame);last=0;robotPrevious=performance.now();draw(robotPrevious)};
  const observer=new IntersectionObserver(entries=>{
   const next=entries[0]?.isIntersecting??true;
   if(next!==visible){visible=next;refresh()}
  });
  observer.observe(canvas);
  draw(performance.now());
  const scene=robot?canvas.closest<HTMLElement>(".klin-robot-scene"):null;
  const observerOptions={attributes:true,attributeFilter:["data-mode","data-paused","data-boost","data-variant"]};
  const reducedPoseObserver=new MutationObserver(()=>{if(reduce.matches)refresh()});
  if(scene)reducedPoseObserver.observe(scene,observerOptions);
  const call=robot?canvas.closest<HTMLElement>(".klin-call-robot"):null;
  if(call)reducedPoseObserver.observe(call,{attributes:true,attributeFilter:["data-expression","data-emotion","data-outfit","data-phone","data-gaze"]});
  reduce.addEventListener("change",refresh);
  document.addEventListener("visibilitychange",refresh);
  return()=>{active=false;cancelAnimationFrame(frame);observer.disconnect();reducedPoseObserver.disconnect();reduce.removeEventListener("change",refresh);document.removeEventListener("visibilitychange",refresh)};
 },[kind,appearance,wardrobe,humanMotion,action,dog,service,robot,callMode,tools,design,palette]);
 const toolAnchors:ToolAnchor[]=tools==="brush"?["brush-tip"]:tools==="banner"?["left-grip","right-grip"]:[];
 return <><canvas ref={ref} width={robot?260:service?440:dog?360:callMode?280:180} height={robot?330:service?360:dog?300:callMode?420:280} aria-hidden="true" style={{width:robot?"100%":service||callMode?"100%":dog?96:74,height:robot?"100%":service||callMode?"auto":dog?80:116,display:"block",maxWidth:"100%",pointerEvents:"none"}}/>
 {toolAnchors.map(anchor=><span key={anchor} data-tool-anchor={anchor} aria-hidden="true" style={{position:"absolute",width:0,height:0,pointerEvents:"none"}}/>)}
 </>;
}
