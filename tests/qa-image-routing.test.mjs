import test from "node:test";import assert from "node:assert/strict";import {routeImage,imageConfig} from "../lib/image-providers.ts";
const key="test-key-not-real-1234567890";
import sharp from "sharp";
const sample=await sharp({create:{width:3,height:2,channels:3,background:"#c48046"}}).png().toBuffer();const b64=sample.toString("base64");
const conf={openai:{key,model:"gpt-image-2"},gemini:key,canva:null,cloudflare:null};
test("explicit provider capacity advances to second provider without another reservation",async()=>{let calls=[];const mock=async(url)=>{calls.push(String(url));return calls.length===1?new Response("",{status:429}):Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:"image/png",data:b64}}]}}]})};const r=await routeImage({prompt:"A dragon",id:"test"},conf,mock);assert.equal(r.status,"ready");assert.equal(r.output.provider,"gemini");assert.equal(calls.length,2);});
test("policy rejection and ambiguous interruption never route around safety",async()=>{for(const status of [400,403,500]){let count=0;const mock=async()=>{count++;return new Response("",{status})};const r=await routeImage({prompt:"fixture",id:"test"},conf,mock);assert.equal(r.status,"blocked");assert.equal(count,1);}});
test("edit passes original bytes to both eligible providers; no text-only fallback",async()=>{const changed=(await sharp({create:{width:3,height:2,channels:3,background:"#2244aa"}}).png().toBuffer()).toString("base64");let calls=0;const mock=async(url,opts)=>{calls++;if(calls===1){assert.ok(String(url).endsWith("/edits"));assert.equal(Buffer.from(await opts.body.get("image").arrayBuffer()).toString("base64"),b64);return new Response("",{status:429})}const body=JSON.parse(opts.body);assert.equal(body.contents[0].parts[0].inlineData.data,b64);return Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:"image/png",data:changed}}]}}]});};const r=await routeImage({prompt:"turn it blue",source:{bytes:sample,mime:"image/png"},id:"test"},conf,mock);assert.equal(r.status,"ready");assert.equal(calls,2);});
test("unapproved provider configuration stays disabled",()=>{const c=imageConfig({OPENAI_API_KEY:key,KLIN_OPENAI_IMAGE_ENABLED:"true",KLIN_CANVA_SERVICE_TOKEN:key,KLIN_CANVA_IMAGE_PREVIEW_ENABLED:"true"});assert.equal(c.openai,null);assert.equal(c.canva,null);});

test("incomplete or corrupt image bytes cannot complete a reservation or trigger fallback",async()=>{
 const damaged=Buffer.from(sample);
 damaged.fill(0,Math.floor(damaged.length/2),damaged.length-12);
 for(const bytes of [sample.subarray(0,16),sample.subarray(0,-2),damaged,Buffer.from("not an image")]){
  let calls=0;
  const mock=async()=>{calls++;return Response.json({data:[{b64_json:bytes.toString("base64")}]});};
  const result=await routeImage({prompt:"a flying lion",id:"test"},conf,mock);
  assert.equal(result.status,"unavailable");
  assert.equal(calls,1);
 }
});

test("preview image-only availability uses the existing approved key without enabling shared video",()=>{assert.equal(imageConfig({KLIN_SHARED_IMAGE_ENABLED:"true",GEMINI_API_KEY:key}).gemini,key);assert.equal(imageConfig({KLIN_SHARED_IMAGE_ENABLED:"false",GEMINI_API_KEY:key}).gemini,null);assert.equal(imageConfig({KLIN_SHARED_IMAGE_ENABLED:"true"}).gemini,null);});

test("unchanged edit output is not accepted or retried through another provider",async()=>{for(const data of [b64,(await sharp(sample).png({compressionLevel:0}).toBuffer()).toString("base64")]){let calls=0;const mock=async()=>{calls++;return Response.json({data:[{b64_json:data}]})};const r=await routeImage({prompt:"turn it blue",source:{bytes:sample,mime:"image/png"},id:"no-op"},conf,mock);assert.equal(r.status,"unavailable");assert.equal(calls,1);}});
