// Invoke outside the model broker with a separately provisioned owner public key.
import {readFile} from "node:fs/promises";
import {recordRevocation,effectiveVerdict} from "./owner-verdict.mjs";
const [mode,runId,recordPath]=process.argv.slice(2);
if(process.env.KLIN_QA_LOCAL_ONLY!=="YES"||!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(runId??""))throw Error("Local QA run required");
const key=process.env.KLIN_QA_OWNER_PUBLIC_KEY;
if(!key)throw Error("Owner public key not configured");
const dir="qa-artifacts/"+runId;
if(mode==="revoke"){
 const record=JSON.parse(await readFile(recordPath,"utf8"));
 if(record.runId!==runId)throw Error("Run mismatch");
 console.log(JSON.stringify(await recordRevocation(dir,record,key)));
}else if(mode==="show"){
 const report=JSON.parse(await readFile(dir+"/review.json","utf8"));
 console.log(JSON.stringify({...report,decisions:await Promise.all(report.decisions.map(d=>effectiveVerdict(dir,d,key,runId)))},null,2));
}else throw Error("Use show or revoke with a signed owner record");
