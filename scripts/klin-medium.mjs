// Local operator CLI. Explicit synthetic-only commands; no hosted deployment,
// customer inputs, automatic training on chats, external model calls or spending.
import {readFileSync,writeFileSync,openSync,closeSync,fstatSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {buildTrainingCheckpoint,validateTrainingCheckpoint,classifyWithCheckpoint,generateWithCheckpoint} from "../experiments/klin-training-checkpoint.mjs";
import {runMediumPrototype} from "../experiments/klin-medium-runtime.mjs";
import {renderKlino} from "../experiments/klino-volume.mjs";
import {encodeKlinoPng} from "../experiments/klino-png-export.mjs";
function encodeMp4(render){
 const video=spawnSync("ffmpeg",[
  "-nostdin","-hide_banner","-loglevel","error","-f","rawvideo","-pixel_format","rgb24",
  "-video_size",`${render.size}x${render.size}`,"-framerate","8","-i","pipe:0",
  "-frames:v",String(render.frames),"-an","-threads","1","-c:v","libx264","-pix_fmt","yuv420p",
  "-movflags","frag_keyframe+empty_moov+default_base_moof","-f","mp4","pipe:1"
 ],{input:render.pixels,timeout:10000,maxBuffer:1024*1024});
 if(video.error?.code==="ENOENT")throw Error("MP4 export requires a local FFmpeg installation with libx264.");
 if(video.error||video.status!==0||video.stdout?.subarray(4,8).toString("ascii")!=="ftyp")throw Error("FFmpeg could not encode the procedural video.");
 return {frames:render.frames,mimeType:"video/mp4",bytes:video.stdout};
}
function readCheckpoint(path){
 const fd=openSync(path,"r");
 try{
  const stat=fstatSync(fd);
  if(!stat.isFile()||stat.size>1024*1024)throw Error("Checkpoint size or type invalid");
  const data=readFileSync(fd,{encoding:"utf8"});
  if(Buffer.byteLength(data)>1024*1024)throw Error("Checkpoint too large");
  const bundle=JSON.parse(data);
  validateTrainingCheckpoint(bundle);return bundle;
 }finally{closeSync(fd);}
}
const print=value=>console.log(JSON.stringify(value));
const [cmd,...args]=process.argv.slice(2);
try{
 if(cmd==="train"&&args.length===1){
  const bundle=buildTrainingCheckpoint();validateTrainingCheckpoint(bundle);
  writeFileSync(args[0],JSON.stringify(bundle),{flag:"wx",mode:0o600});
  print({state:"saved",sha256:bundle.sha256,metrics:bundle.payload.metrics});
 }else if(cmd==="classify"&&args.length===2){
  print(classifyWithCheckpoint(readCheckpoint(args[0]),args[1]));
 }else if(cmd==="generate"&&args.length===2){
  print({...generateWithCheckpoint(readCheckpoint(args[0]),args[1],60,123),experimentalLanguage:true});
 }else if(cmd==="run"&&args.length===2){
  const result=await runMediumPrototype({synthetic:true,mode:args[0],prompt:args[1]});
  if(result.state==="artifact")throw Error("Use render to export a media file.");
  print({state:result.state,mode:result.mode,method:result.method,text:result.text,modelCalls:result.modelCalls});
 }else if(cmd==="render"&&args.length===4){
  const [scene,format,seed,path]=args;
  if(!["png","apng","mp4"].includes(format)||!/^\d{1,9}$/.test(seed)||!path.toLowerCase().endsWith("."+format))throw Error("Invalid render arguments");
  const render=renderKlino({synthetic:true,scene,seed:Number(seed),size:96,frames:format==="png"?1:24});
  const encoded=format==="mp4"?encodeMp4(render):encodeKlinoPng(render);
  writeFileSync(path,encoded.bytes,{flag:"wx",mode:0o600});
  print({state:"saved",mimeType:encoded.mimeType,frames:encoded.frames,bytes:encoded.bytes.length,learnedDiffusion:false});
 }else throw Error("Usage: train FILE | classify FILE TEXT | generate FILE PREFIX | run MODE PROMPT | render SCENE png|apng|mp4 SEED FILE");
}catch(error){console.error(error instanceof Error?error.message:"Local operation failed");process.exitCode=1;}
