import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {inflateSync} from "node:zlib";
import {buildTrainingCheckpoint,validateTrainingCheckpoint,classifyWithCheckpoint} from "../experiments/klin-training-checkpoint.mjs";
import {renderKlino} from "../experiments/klino-volume.mjs";
import {encodeKlinoPng} from "../experiments/klino-png-export.mjs";
test("checkpoints are reproducible, round-trip and reject modified weights",()=>{
 const a=buildTrainingCheckpoint(),b=buildTrainingCheckpoint();
 assert.equal(a.sha256,b.sha256);
 const stored=JSON.parse(JSON.stringify(a));
 assert.equal(validateTrainingCheckpoint(stored).metrics.intentPassed,8);
 assert.equal(classifyWithCheckpoint(stored,"debug javascript").label,"coding");
 stored.payload.language.w[0][0]+=1;
 assert.throws(()=>validateTrainingCheckpoint(stored),/integrity/);
});
function chunks(bytes){
 assert.deepEqual([...bytes.subarray(0,8)],[137,80,78,71,13,10,26,10]);
 let offset=8;const found=[];
 while(offset<bytes.length){
  const length=bytes.readUInt32BE(offset),type=bytes.toString("ascii",offset+4,offset+8);
  assert.ok(offset+12+length<=bytes.length);
  found.push({type,data:bytes.subarray(offset+8,offset+8+length)});
  offset+=12+length;
 }
 assert.equal(found.at(-1).type,"IEND");assert.equal(offset,bytes.length);return found;
}
test("PNG and APNG encode exact RGB pixels, dimensions and frame order",()=>{
 for(const frames of [1,12]){
  const render=renderKlino({synthetic:true,scene:"wave",size:48,frames});
  const encoded=encodeKlinoPng(render),parts=chunks(encoded.bytes);
  assert.equal(parts[0].data.readUInt32BE(0),48);assert.equal(parts[0].data.readUInt32BE(4),48);
  const streams=parts.filter(p=>p.type==="IDAT"||p.type==="fdAT");
  assert.equal(streams.length,frames);
  streams.forEach((stream,frame)=>{
   const raw=inflateSync(stream.type==="IDAT"?stream.data:stream.data.subarray(4));
   for(let y=0;y<48;y++){
    assert.equal(raw[y*145],0);
    assert.deepEqual(raw.subarray(y*145+1,(y+1)*145),Buffer.from(render.pixels.subarray(frame*6912+y*144,frame*6912+(y+1)*144)));
   }
  });
  const actl=parts.find(p=>p.type==="acTL");
  if(frames>1){
   assert.equal(actl.data.readUInt32BE(0),frames);
   const ordered=parts.filter(p=>p.type==="fcTL"||p.type==="fdAT");
   ordered.forEach((p,i)=>assert.equal(p.data.readUInt32BE(0),i));
  }else assert.equal(actl,undefined);
 }
});
test("real local CLI saves and reloads checkpoint, exports media, refuses overwrites",()=>{
 const dir=mkdtempSync(join(tmpdir(),"klin-medium-"));
 const call=(...args)=>spawnSync(process.execPath,["--disable-warning=ExperimentalWarning","--experimental-strip-types","scripts/klin-medium.mjs",...args],{encoding:"utf8",timeout:15000});
 const ok=(...args)=>{const r=call(...args);assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);};
 try{
  const model=join(dir,"model.json"),image=join(dir,"scene.png"),animation=join(dir,"scene.apng");
  assert.equal(ok("train",model).state,"saved");
  assert.equal(ok("classify",model,"calculate numbers").label,"math");
  assert.equal(ok("run","v6-ultra-smart","calculate: (2+3)*4").text,"20");
  assert.equal(ok("run","x1-ultra-smart","Write a full novel").state,"model-required");
  assert.equal(ok("render","mountain","png","7",image).frames,1);
  assert.equal(ok("render","orb","apng","7",animation).frames,24);
  assert.equal(chunks(readFileSync(image))[0].type,"IHDR");assert.ok(chunks(readFileSync(animation)).some(p=>p.type==="acTL"));
  assert.notEqual(call("train",model).status,0);
  const bad=join(dir,"bad.json");writeFileSync(bad,"{}");
  assert.notEqual(call("classify",bad,"hello").status,0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
