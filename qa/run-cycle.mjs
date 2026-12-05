// Schedule this guarded entrypoint locally; it never waits or runs overlapping batches.
import {readFile,writeFile,mkdir,open,unlink,rename} from "node:fs/promises";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
const interval=5*60*60*1000,rest=30*60*1000;
if(process.env.KLIN_QA_LOCAL_ONLY!=="YES"||process.env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321"||process.env.KLIN_QA_APP_URL!=="http://127.0.0.1:3000")throw Error("Isolated local QA only.");
await mkdir("qa-artifacts",{recursive:true,mode:0o700});
const statePath="qa-artifacts/cycle-state.json",lockPath="qa-artifacts/cycle.lock";
let lock;
try{lock=await open(lockPath,"wx",0o600)}catch(e){if(e.code==="EEXIST"){console.log("QA batch locked; skip. Inspect stale locks manually.");process.exit(0)}throw e}
async function save(state){await writeFile(statePath+".tmp",JSON.stringify(state,null,2),{mode:0o600});await rename(statePath+".tmp",statePath)}
try{
 let state={nextCycle:0,lastStarted:0,lastFinished:0};
 try{state=JSON.parse(await readFile(statePath,"utf8"))}catch(e){if(e.code!=="ENOENT")throw e}
 if(!Number.isSafeInteger(state.nextCycle)||state.nextCycle<0||![state.lastStarted,state.lastFinished].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error("Invalid QA cycle state.");
 const now=Date.now(),eligible=Math.max(state.lastStarted+interval,state.lastFinished+rest);
 if(now<eligible){console.log(JSON.stringify({status:"cooldown-or-interval",nextEligibleAt:new Date(eligible).toISOString()}))}
 else{
  const cycle=state.nextCycle;
  state.lastStarted=now;await save(state);
  let code=1;
  try{code=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[fileURLToPath(new URL("./run-local.mjs",import.meta.url))],{env:{...process.env,KLIN_QA_CYCLE:String(cycle)},stdio:"inherit"});child.once("error",reject);child.once("close",c=>resolve(c??1))})}
  finally{state.lastFinished=Date.now();if(code===0)state.nextCycle=cycle+1;await save(state)}
  console.log(JSON.stringify({cycle,status:code===0?"batch-finalized":"batch-failed",restUntil:new Date(state.lastFinished+rest).toISOString(),nextEligibleAt:new Date(Math.max(state.lastStarted+interval,state.lastFinished+rest)).toISOString()}));
  process.exitCode=code;
 }
}finally{await lock.close();await unlink(lockPath)}
