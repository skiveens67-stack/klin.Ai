import "server-only";
import {createHmac,timingSafeEqual,randomBytes} from "node:crypto";
import {qaRunId} from "@/lib/qa-report-validation";
const key=()=>{const k=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!k)throw Error("Storage not configured");return createHmac("sha256",k).update("klin-qa-evidence-transfer-v1").digest();};
const mac=(s:string)=>createHmac("sha256",key()).update(s).digest("base64url");
export function issueEvidenceToken(owner:string,runId:string){
 if(!qaRunId(runId)||owner!==process.env.KLIN_QA_OWNER_USER_ID)throw Error("Invalid scope");
 const payload=Buffer.from(JSON.stringify({owner,runId,exp:Math.floor(Date.now()/1000)+7200,nonce:randomBytes(16).toString("hex")})).toString("base64url");
 return payload+"."+mac(payload);
}
export function readEvidenceToken(token:string){
 try{
  if(token.length>1024)return null;const [p,s,...extra]=token.split(".");if(!p||!s||extra.length)return null;
  const a=Buffer.from(s),b=Buffer.from(mac(p));if(a.length!==b.length||!timingSafeEqual(a,b))return null;
  const v=JSON.parse(Buffer.from(p,"base64url").toString());
  const now=Math.floor(Date.now()/1000);
  if(!qaRunId(v.runId)||!v.owner||v.owner!==process.env.KLIN_QA_OWNER_USER_ID||!Number.isSafeInteger(v.exp)||v.exp<=now||v.exp>now+7200)return null;
  return {owner:v.owner as string,runId:v.runId as string};
 }catch{return null;}
}
