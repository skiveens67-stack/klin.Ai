// Auth-only GET: bounded retries for the exact preview deployment to become ready.
// Never calls Gemini or consumes its budget.
import {getGeminiWorker} from "./gemini-worker.mjs";
import {setTimeout as sleep} from "node:timers/promises";
const w=getGeminiWorker();let result;
for(let i=0;i<12;i++){
 result=await w.preflight();
 console.log("QA_TRUSTED_PREFLIGHT="+JSON.stringify({attempt:i+1,...result}));
 if(result.ready){if(result.remaining<118)throw Error("Today's QA quota is not sufficient for a full run");break;}
 if(i<11)await sleep(15000);
}
if(!result?.ready)throw Error("Trusted GitHub identity could not reach the exact deployed bridge; no model calls attempted");
