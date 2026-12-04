/** Project a real faceted three-dimensional crystal; no image asset or external request. */
type V=[number,number,number];
const ring=(radius:number,y:number,n=8):V[]=>Array.from({length:n},(_,i)=>[radius*Math.cos(i*Math.PI*2/n),y,radius*Math.sin(i*Math.PI*2/n)]);
const vertices:V[]=[...ring(13,-13),...ring(22,-3),[0,24,0]];
const faces:number[][]=[Array.from({length:8},(_,i)=>7-i)];
for(let i=0;i<8;i++){const j=(i+1)%8;faces.push([i,j,8+j],[i,8+j,8+i],[8+i,8+j,16])}
const palette=["#aef9ff","#56d6fa","#397fd6","#7a76ed","#2e98bf","#9af0f2","#6555bd","#3283b9"];
function project(v:V):V{const yaw=.39,pitch=.24;const x=v[0]*Math.cos(yaw)+v[2]*Math.sin(yaw),z=-v[0]*Math.sin(yaw)+v[2]*Math.cos(yaw);return [x,v[1]*Math.cos(pitch)-z*Math.sin(pitch),v[1]*Math.sin(pitch)+z*Math.cos(pitch)]}
const points=vertices.map(project);
const surfaces=faces.map((face,i)=>({i,z:face.reduce((a,j)=>a+points[j][2],0)/face.length,points:face.map(j=>(26+points[j][0]).toFixed(2)+","+(24+points[j][1]).toFixed(2)).join(" ")})).sort((a,b)=>a.z-b.z);
export default function KlinGem({size=22,animated=true}:{size?:number;animated?:boolean}){
 return <svg className={animated?"klin-gem-floating":undefined} width={size} height={size} viewBox="0 0 52 52" aria-hidden="true" focusable="false" style={{display:"inline-block",verticalAlign:"-.26em",flexShrink:0,filter:"drop-shadow(0 2px 3px #359bd377)"}}>
 <style>{`@keyframes klinGemFloat{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-3px) rotate(4deg)}} @keyframes klinGemSpark{0%,62%,100%{opacity:.18;transform:scale(.55)}76%{opacity:1;transform:scale(1.18)}88%{opacity:.6;transform:scale(.9)}} .klin-gem-floating{animation:klinGemFloat 3.2s ease-in-out infinite;transform-origin:center} .klin-gem-floating .klin-gem-spark{animation:klinGemSpark 3.8s ease-in-out infinite;transform-box:fill-box;transform-origin:center} .klin-gem-floating .klin-gem-spark:nth-last-child(1){animation-delay:-1.7s} @media(prefers-reduced-motion:reduce){.klin-gem-floating,.klin-gem-floating .klin-gem-spark{animation:none!important}}`}</style>
 <ellipse cx="26" cy="49" rx="14" ry="2" fill="#183259" opacity=".4"/>
 {surfaces.map(s=><polygon key={s.i} points={s.points} fill={s.i===0?"#d2faff":palette[(s.i-1)%palette.length]} stroke="#d1f7ff" strokeOpacity=".55" strokeWidth=".65" strokeLinejoin="round"/>)}
 <path className="klin-gem-spark" d="M14 7 15.7 12.3 21 14 15.7 15.7 14 21 12.3 15.7 7 14 12.3 12.3Z" fill="#fff" opacity=".95"/>
 <path className="klin-gem-spark" d="M32 18 33 21 36 22 33 23 32 26 31 23 28 22 31 21Z" fill="#e9ffff" opacity=".8"/>
 </svg>
}
