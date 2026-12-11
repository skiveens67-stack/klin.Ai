// Original, locally synthesized companion effects; no provider requests.
export const KLIN_SOUNDS=["pencil","brush","step","ladder","done","bark","flip","beep","pour","trip","glide","charge","mechanical"] as const;
export type KlinSound=typeof KLIN_SOUNDS[number];
export const SOUND_RATE=24000;
export function soundSamples(kind:KlinSound):Float32Array{
 const durations:Record<KlinSound,number>={pencil:.19,brush:.24,step:.18,ladder:.22,done:.65,bark:.35,flip:.38,beep:.56,pour:.28,trip:.3,glide:.34,charge:.55,mechanical:.24};
 const d=durations[kind],samples=new Float32Array(Math.round(d*SOUND_RATE));let seed=7831,filtered=0,phase=0;
 for(let i=0;i<samples.length;i++){
  const t=i/SOUND_RATE,p=t/d;seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const noise=seed/2147483648-1;filtered=.82*filtered+.18*noise;
  const envelope=Math.min(1,t/.009)*Math.pow(Math.max(0,1-p),.65);let value=0;
  switch(kind){
   case "pencil":value=(noise-filtered)*(.30+.16*Math.sin(t*160));break;
   case "brush":value=(filtered*1.7+noise*.16)*(.8+.2*Math.sin(t*55));break;
   case "pour":value=filtered*1.7+noise*.12;break;
   case "trip":value=(filtered*1.6+Math.sin(2*Math.PI*170*t)*.5)*(p<.5?1:.45);break;
   case "charge":value=.2*(Math.sin(2*Math.PI*392*t)+Math.sin(2*Math.PI*587*t))*Math.min(1,t*20);break;
   case "mechanical":value=(filtered*.8+Math.sin(2*Math.PI*181*t)*.4)*Math.pow(Math.abs(Math.sin(t*36)),3);break;
   default:{
    const f=kind==="beep"?(p<.48?660:880):kind==="done"?(p<.33?523:p<.66?659:784):kind==="bark"?310-160*p:kind==="step"?135-65*p:kind==="ladder"?920-560*p:kind==="flip"?300+1000*p:850-420*p;
    phase+=2*Math.PI*f/SOUND_RATE;
    value=Math.sin(phase)*.68+Math.sin(phase*2)*.18;
    if(kind==="bark")value=(value*.7+noise*.22)*(p<.48?1:.63);
    if(kind==="step"||kind==="ladder")value=value*.7+filtered*.5;
    break;
   }
  }
  samples[i]=Math.max(-.9,Math.min(.9,value*envelope*.94));
 }
 return samples;
}
export function soundWav(kind:KlinSound):Uint8Array<ArrayBuffer>{
 const samples=soundSamples(kind),buffer=new ArrayBuffer(44+samples.length*2),v=new DataView(buffer);
 const write=(offset:number,s:string)=>{for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i))};
 write(0,"RIFF");v.setUint32(4,buffer.byteLength-8,true);write(8,"WAVE");write(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,SOUND_RATE,true);v.setUint32(28,SOUND_RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);write(36,"data");v.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++)v.setInt16(44+i*2,Math.round(samples[i]*32767),true);
 return new Uint8Array(buffer);
}
