// Standards-based PNG/APNG export for the bounded local procedural renderer.
// No external codecs, shell execution, providers or untrusted metadata.
import {deflateSync} from "node:zlib";
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
const u16=n=>{const b=Buffer.alloc(2);b.writeUInt16BE(n);return b;};
function crc32(data){
 let c=0xffffffff;
 for(const byte of data){c^=byte;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}
 return (c^0xffffffff)>>>0;
}
function chunk(type,data){
 const body=Buffer.concat([Buffer.from(type,"ascii"),data]);
 return Buffer.concat([u32(data.length),body,u32(crc32(body))]);
}
export function encodeKlinoPng(render,{fps=8}={}){
 if(!render||render.kind!=="procedural-rgb-volume"||!Number.isInteger(render.size)||render.size<16||render.size>96||!Number.isInteger(render.frames)||render.frames<1||render.frames>24||render.size*render.size*render.frames>221184||!(render.pixels instanceof Uint8Array)||render.pixels.length!==render.size*render.size*render.frames*3||!Number.isInteger(fps)||fps<1||fps>24)throw Error("Invalid render");
 const {size,frames,pixels}=render,animated=frames>1;
 const pieces=[Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",Buffer.concat([u32(size),u32(size),Buffer.from([8,2,0,0,0])]))];
 if(animated)pieces.push(chunk("acTL",Buffer.concat([u32(frames),u32(0)])));
 let sequence=0;
 const stride=size*3,frameBytes=stride*size;
 for(let frame=0;frame<frames;frame++){
  const raw=Buffer.alloc((stride+1)*size);
  for(let y=0;y<size;y++)raw.set(pixels.subarray(frame*frameBytes+y*stride,frame*frameBytes+(y+1)*stride),y*(stride+1)+1);
  const compressed=deflateSync(raw,{level:6});
  if(animated)pieces.push(chunk("fcTL",Buffer.concat([u32(sequence++),u32(size),u32(size),u32(0),u32(0),u16(1),u16(fps),Buffer.from([0,0])])));
  pieces.push(frame===0?chunk("IDAT",compressed):chunk("fdAT",Buffer.concat([u32(sequence++),compressed])));
 }
 pieces.push(chunk("IEND",Buffer.alloc(0)));
 return {mimeType:animated?"image/apng":"image/png",bytes:Buffer.concat(pieces),frames,fps:animated?fps:null,learnedDiffusion:false};
}
