// Klino CPU procedural prototype: noise to analytic RGB scene volume; not learned diffusion or video encoding.
export function renderKlino(input){
 if(!input||input.synthetic!==true||!["orb","mountain","wave"].includes(input.scene))throw Error("Unsupported synthetic scene");
 const {size=48,frames=1,seed=42}=input;
 if(!Number.isInteger(size)||size<16||size>96||!Number.isInteger(frames)||frames<1||frames>24||!Number.isSafeInteger(seed)||size*size*frames>221184)throw Error("Render limits");
 let state=seed>>>0;
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const length=size*size*frames*3,volume=new Float32Array(length),target=new Float32Array(length);
 for(let t=0;t<frames;t++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/(size-1),v=y/(size-1),phase=t/Math.max(1,frames-1)*Math.PI*2;
  let rgb;
  if(input.scene==="orb"){
   const r=Math.hypot(u-(.5+.14*Math.sin(phase)),v-.47);
   rgb=r<.25?[240-420*r,170-280*r,90+220*r]:[18+25*v,24+30*v,60+55*v];
  }else if(input.scene==="mountain"){
   const ridge=.5+.14*Math.sin(u*15)+.05*Math.cos(u*37+phase);
   rgb=v>ridge?[36+40*v,76+50*v,82+40*v]:[155+80*v,123+60*v,180+30*v];
  }else{
   const wave=.5+.13*Math.sin(u*11-phase);
   rgb=v>wave?[20,110+65*v,170+45*v]:[125+65*v,190+35*v,220+25*v];
  }
  const offset=((t*size+y)*size+x)*3;
  for(let k=0;k<3;k++){target[offset+k]=rgb[k];volume[offset+k]=random()*255;}
 }
 // Whole frame-stack refinement towards an analytic scene, not learned diffusion.
 function error(){let sum=0;for(let i=0;i<length;i++){const d=volume[i]-target[i];sum+=d*d;}return sum/length;}
 const initialMse=error(),history=[initialMse];
 for(let pass=0;pass<12;pass++){for(let i=0;i<length;i++)volume[i]+=.4*(target[i]-volume[i]);history.push(error());}
 const pixels=new Uint8Array(length);for(let i=0;i<length;i++)pixels[i]=Math.max(0,Math.min(255,Math.round(volume[i])));
 return {kind:"procedural-rgb-volume",size,frames,pixels,initialMse,finalMse:history.at(-1),history,learnedDiffusion:false,externalCalls:0};
}

export function klinoFramePpm(render,frame=0){
 if(!render||render.kind!=="procedural-rgb-volume"||!Number.isInteger(render.size)||render.size<16||render.size>96||!Number.isInteger(render.frames)||render.frames<1||render.frames>24||!(render.pixels instanceof Uint8Array)||render.pixels.length!==render.size*render.size*render.frames*3||!Number.isInteger(frame)||frame<0||frame>=render.frames)throw Error("Invalid frame");
 const n=render.size*render.size*3,header=Uint8Array.from("P6\n"+render.size+" "+render.size+"\n255\n",c=>c.charCodeAt(0)),output=new Uint8Array(header.length+n);
 output.set(header);output.set(render.pixels.subarray(frame*n,(frame+1)*n),header.length);return output;
}
