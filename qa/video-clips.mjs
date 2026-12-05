// Extract small, timestamped clips from verified synthetic QA recordings. No arbitrary shell or remote URLs.
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {realpath,stat,mkdir,readFile,unlink} from "node:fs/promises";
import {resolve,sep} from "node:path";
import {createHash,randomBytes} from "node:crypto";
const run=promisify(execFile),MAX_CLIP_SECONDS=30;
export function parseTimestamp(v){
 if(typeof v!=="string"||!/^\d{1,3}:[0-5]\d$/.test(v))throw Error("Use MM:SS");
 const [m,s]=v.split(":").map(Number);return m*60+s;
}
export function clipWindow(start,end,duration){
 const a=parseTimestamp(start),b=parseTimestamp(end);
 if(!Number.isFinite(duration)||duration<=0||a>=duration||b<=a||b-a>MAX_CLIP_SECONDS)throw Error("Invalid clip range");
 return {start:a,end:Math.min(b,duration)};
}
export async function extractClip(dir,entry,item,range){
 const env=process.env;
 if(env.KLIN_QA_LOCAL_ONLY!=="YES"||env.KLIN_QA_APP_URL!=="http://127.0.0.1:3000"||env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321"||!entry.recording?.complete||!/^qa-(0[1-9]|[1-4][0-9]|50)$/.test(entry.id)||!entry.recording.pages.some(p=>p.file===item.file&&p.bytes===item.bytes))throw Error("Synthetic recording required");
 const root=await realpath(dir+"/"+entry.id);
 if(!item.file.startsWith(entry.id+"/")||!item.file.endsWith(".webm"))throw Error("Invalid recording reference");
 const source=await realpath(resolve(dir,item.file)),info=await stat(source);
 if(!source.startsWith(root+sep)||!info.isFile()||info.size!==item.bytes||!info.size)throw Error("Invalid source");
 const probe=await run("ffprobe",["-v","error","-protocol_whitelist","file,pipe","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",source],{timeout:15000,maxBuffer:65536});
 const window=clipWindow(range.start,range.end,Number(probe.stdout.trim()));
 await mkdir(root+"/clips",{recursive:true,mode:0o700});
 const clipRoot=await realpath(root+"/clips");if(!clipRoot.startsWith(root+sep))throw Error("Invalid clip directory");
 const name="clip-"+String(window.start).replace(".","-")+"-"+String(window.end).replace(".","-")+"-"+randomBytes(6).toString("hex")+".webm";
 const output=clipRoot+"/"+name;
 try{
  await run("ffmpeg",["-nostdin","-v","error","-protocol_whitelist","file,pipe","-ss",String(window.start),"-i",source,"-t",String(window.end-window.start),"-map","0:v:0","-an","-vf","scale=480:-2","-r","12","-c:v","libvpx-vp9","-b:v","400k","-threads","2","-fs","9000000","-n",output],{timeout:60000,maxBuffer:65536});
  const s=await stat(output);if(!s.isFile()||!s.size||s.size>10*1024*1024)throw Error("Clip unavailable");
  const data=await readFile(output);
  return {data,file:entry.id+"/clips/"+name,sourceFile:item.file,startSeconds:window.start,endSeconds:window.end,sha256:createHash("sha256").update(data).digest("hex")};
 }catch(e){await unlink(output).catch(()=>{});throw e}
}
