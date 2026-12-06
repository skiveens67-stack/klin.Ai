// Transfer only fixed synthetic evidence files, after the isolated app stops. No production DB key.
import {readFile,realpath,lstat} from "node:fs/promises";
import {resolve,join,sep} from "node:path";
import {createHash} from "node:crypto";
const limit=20*1024*1024;
const hash=b=>createHash("sha256").update(b).digest("hex");
const storageOrigin="https://jkujzqvxzkzgpdlntoek.supabase.co";
export function evidencePaths(){return Array.from({length:59},(_,i)=>"qa-"+String(i+1).padStart(2,"0")).flatMap(workerId=>[["mailbox.webm","mailbox.webm"],["mailbox.png","mailbox.png"],["assignment/page-1.webm","page-1.webm"],["assignment/page-2.webm","page-2.webm"],["assignment/route.png","route.png"]].map(([relative,file])=>({workerId,file,relative:workerId+"/"+relative}))).concat([{workerId:"qa-01",file:"report.json",relative:"assigned-report.json"}]);}
export async function transfer(root,endpoint,token,fetcher=fetch){
 const u=new URL(endpoint);if(u.protocol!=="https:"||u.username||u.password||u.pathname!=="/api/qa/evidence-transfer"||u.search||u.hash||!token||token.length>1024)throw Error("Invalid configured evidence destination");
 const runId=JSON.parse(Buffer.from(token.split(".")[0],"base64url").toString()).runId;if(!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(runId))throw Error("Invalid run authorization");
 const dir=await realpath(root);let found=0,verified=0,failed=0;const delivered=[];
 async function authorize(body){const r=await fetcher(u.href,{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({runId,synthetic:true,...body}),redirect:"error",signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error("Authorization failed");const v=await r.json();const dest=new URL(v.url);if(dest.origin!==storageOrigin||!dest.pathname.startsWith("/storage/v1/object/")||!dest.pathname.includes("/klin-qa-private-evidence/"))throw Error("Unexpected storage destination");return dest.href;}
 for(const entry of evidencePaths()){
  let p;try{const candidate=join(dir,entry.relative),s=await lstat(candidate);if(!s.isFile()||s.isSymbolicLink())continue;p=await realpath(candidate);if(!p.startsWith(dir+sep))throw Error("Unexpected file");}catch{continue;}
  found++;try{
   const bytes=await readFile(p);if(bytes.length<1||bytes.length>limit)throw Error("Invalid evidence size");
   const mime=entry.file.endsWith(".webm")?"video/webm":entry.file.endsWith(".png")?"image/png":"application/json";
   const args={workerId:entry.workerId,file:entry.file};const url=await authorize({...args,action:"upload",bytes:bytes.length});
   const form=new FormData();form.append("cacheControl","0");form.append("",new Blob([bytes],{type:mime}),entry.file);
   const r=await fetcher(url,{method:"PUT",headers:{"x-upsert":"false"},body:form,redirect:"error",signal:AbortSignal.timeout(60000)});
   if(!r.ok)throw Error("Private upload failed");
   const verify=await fetcher(await authorize({...args,action:"verify"}),{redirect:"error",signal:AbortSignal.timeout(60000)});
   if(!verify.ok)throw Error("Readback failed");
   const got=Buffer.from(await verify.arrayBuffer());if(got.length!==bytes.length||hash(got)!==hash(bytes))throw Error("Readback mismatch");
   verified++;delivered.push({workerId:entry.workerId,file:entry.file,bytes:bytes.length,sha256:hash(bytes)});
  }catch{failed++;}
 }
 return {runId,expected:296,found,verified,failed,delivered};
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(new URL(import.meta.url).pathname)){
 try{const r=await transfer(process.env.KLIN_QA_EVIDENCE_DIR,process.env.KLIN_QA_EVIDENCE_ENDPOINT,process.env.KLIN_QA_EVIDENCE_TOKEN);console.log("QA_PRIVATE_DELIVERY="+JSON.stringify(r));if(r.verified!==r.expected||r.failed)process.exitCode=1;}catch{console.log("QA_PRIVATE_DELIVERY=blocked");process.exitCode=1;}
}
