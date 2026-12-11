import assert from "node:assert/strict";
const base=process.env.KLIN_SMOKE_URL??"http://127.0.0.1:3197";
const target=new URL(base);
if(target.hostname!=="127.0.0.1"||target.protocol!=="http:"||target.port!=="3197"||target.pathname!=="/")throw Error("Use the isolated localhost build only.");
const reads=["/api/creator-groups","/api/creator-groups/projects?group="+"a".repeat(32),"/api/chat-plugins?chat=00000000-0000-4000-8000-000000000001","/api/gives-back/vote","/api/gives-back/results","/api/support/appeals","/api/admin/appeals","/api/developer/keys","/api/shared-controls"];
const writes=["/api/creator-groups","/api/creator-groups/projects","/api/chat-plugins","/api/gives-back/vote","/api/gives-back/quote","/api/marketplace/quote","/api/support/appeals","/api/admin/appeals","/api/account/export","/api/developer/keys","/api/shared-controls"];
async function request(path,options={}){return fetch(base+path,{...options,redirect:"manual",signal:AbortSignal.timeout(10000)});}
let ready=false;
for(let i=0;i<30;i++){try{const r=await request("/");if(r.status<500){await r.body?.cancel();ready=true;break;}await r.body?.cancel();}catch{}await new Promise(r=>setTimeout(r,1000));}
assert.equal(ready,true,"Local application did not start");
for(const path of reads){const r=await request(path);assert.equal(r.status,path.startsWith("/api/admin/")?403:401,path);await r.body?.cancel();console.log("PASS unauthenticated GET",path);}
for(const path of writes){
 const cross=await request(path,{method:"POST",headers:{Origin:"https://untrusted.invalid","Content-Type":"application/json"},body:"{}"});assert.equal(cross.status,403,path+" cross-origin");await cross.body?.cancel();
 const local=await request(path,{method:"POST",headers:{Origin:"http://localhost:3197", "Content-Type":"application/json"},body:"{}"});assert.equal(local.status,path.startsWith("/api/admin/")?403:401,path+" anonymous");await local.body?.cancel();
 console.log("PASS cross-origin and anonymous POST",path);
}
console.log("31 nonpayment HTTP access-control checks passed. No customer sessions or providers used.");
