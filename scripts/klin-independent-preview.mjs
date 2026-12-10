import {readFileSync} from "node:fs";
import {verifyPairing} from "../lib/klin-lab-pairing.ts";
import {previewSystem} from "../lib/klin-preview-profiles.ts";
import {createServer} from "node:http";
import {askLocalBrain,localBrainConfig} from "../lib/klin-local-brain.ts";


const localOrigin="http://127.0.0.1:3000";
const origin=process.env.KLIN_INDEPENDENT_PREVIEW_ORIGIN??localOrigin;
const cloudOrigin=/^https:\/\/[a-z0-9]+--3000--preview\.chatgpt\.site$/.test(origin);
if(process.env.KLIN_INDEPENDENT_PREVIEW_ENABLED!=="true"||!localBrainConfig()||(!cloudOrigin&&origin!==localOrigin)){
 throw new Error("Enable and configure the isolated independent preview before starting.");
}

const assets=new Map([
 ["/",["text/html; charset=utf-8",readFileSync(new URL("../experiments/independent-preview/index.html",import.meta.url))]],
 ["/chat.js",["text/javascript; charset=utf-8",readFileSync(new URL("../experiments/independent-preview/chat.js",import.meta.url))]],
]);
const system=previewSystem("Check calculations and respect exact output formats.");
const usedGrants=new Map();
if(cloudOrigin&&process.env.KLIN_LAB_KEY_FILE){
 assets.set("/pair",["text/html; charset=utf-8",Buffer.from('<!doctype html><meta name="viewport" content="width=device-width"><title>Connect private compute</title><main><h1>Private Klin compute</h1><p id="pair-status" role="status">Waiting for the owner testing page. Keep this tab open.</p></main><script src="/pair.js" defer></script>')]);
 assets.set("/pair.js",["text/javascript; charset=utf-8",readFileSync(new URL("../experiments/independent-preview/pair.js",import.meta.url))]);
}
async function readConversation(request){
 let size=0;
 const chunks=[];
 for await(const chunk of request.iterator({destroyOnReturn:false})){
  size+=chunk.length;
  if(size>24000)return null;
  chunks.push(chunk);
 }
 try{
  const {messages}=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if(!Array.isArray(messages)||messages.length<1||messages.length>13||messages.length%2!==1)return null;
  if(messages.some((m,i)=>m?.role!==(i%2===0?"user":"assistant")||typeof m.content!=="string"||!m.content.trim()||m.content.length>3000))return null;
  if(messages.reduce((n,m)=>n+m.content.length,0)>10000)return null;
  return messages;
 }catch{return null;}
}

let running=false;
const server=createServer({requestTimeout:10000,headersTimeout:10000,connectionsCheckingInterval:1000},async(request,response)=>{
 response.setHeader("Cache-Control","private, no-store");
 response.setHeader("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
 response.setHeader("X-Content-Type-Options","nosniff");
 response.setHeader("Referrer-Policy","no-referrer");
 const fail=(status,error)=>{
  response.statusCode=status;
  response.setHeader("Content-Type","application/json");
  response.end(JSON.stringify({error}));
 };
 const asset=request.method==="GET"&&assets.get(request.url);
 if(asset){
  response.setHeader("Content-Type",asset[0]);
  response.end(asset[1]);
  return;
 }
 if(request.method==="POST"&&request.url==="/api/pair"&&assets.has("/pair")){
  if(request.headers.origin!==origin||request.headers["content-type"]!=="application/json")return fail(403,"Invalid origin.");
  let body="",bytes=0;
  try{
   for await(const chunk of request){bytes+=chunk.length;if(bytes>4096)return fail(413,"Too large.");body+=chunk.toString();}
   const {origin:peer,grant}=JSON.parse(body);
   const claim=verifyPairing(grant,peer,origin,readFileSync(process.env.KLIN_LAB_KEY_FILE,"utf8").trim());
   for(const [id,expires] of usedGrants)if(expires<=Date.now())usedGrants.delete(id);
   if(!claim||usedGrants.has(claim.id))return fail(403,"Expired or invalid pairing.");
   usedGrants.set(claim.id,claim.expires);response.end("{}");
  }catch{return fail(400,"Invalid pairing.");}
  return;
 }
 if(request.method!=="POST"||request.url!=="/api/chat")return fail(404,"Unknown route.");
 if(request.headers.origin!==origin||request.headers["content-type"]!=="application/json")return fail(403,"Use the private chat page.");
 if(Number(request.headers["content-length"])>24000)return fail(413,"Conversation is too large.");
 if(running)return fail(429,"The local model is answering another request. Try again shortly.");
 running=true;
 const abort=new AbortController();
 const onClose=()=>abort.abort();
 let heartbeat;
 response.once("close",onClose);
 try{
  const messages=await readConversation(request);
  if(abort.signal.aborted)return;
  if(!messages){
   response.setHeader("Connection","close");
   return fail(400,"Invalid conversation.");
  }
  response.setHeader("Content-Type","application/x-ndjson; charset=utf-8");
  response.setHeader("X-Accel-Buffering","no");
  response.flushHeaders();
  heartbeat=setInterval(()=>{if(!response.destroyed)response.write("\n");},10000);
  const write=(event)=>{if(!response.destroyed)response.write(JSON.stringify(event)+"\n");};
  const answer=await askLocalBrain([system,...messages],{greedy:true,maxTokens:320,signal:abort.signal,onToken:token=>write({token})});
  if(!response.destroyed)response.end(JSON.stringify({state:answer.state})+"\n");
 }catch{
  if(!response.destroyed)response.destroy();
 }finally{
  clearInterval(heartbeat);
  response.off("close",onClose);
  running=false;
 }
});
server.listen(3000,cloudOrigin?"0.0.0.0":"127.0.0.1",()=>console.log("Klin independent preview listening on port 3000."));
