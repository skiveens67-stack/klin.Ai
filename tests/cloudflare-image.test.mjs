import test from "node:test";
import assert from "node:assert/strict";
import {cloudflareImageConfig,canFallbackImage,generateCloudflareImage} from "../lib/cloudflare-image.ts";
const config={account:"a".repeat(32),token:"t".repeat(24)};
test("cloudflare image provider is disabled without explicit safety and budget approvals",()=>{
 assert.equal(cloudflareImageConfig({CLOUDFLARE_ACCOUNT_ID:config.account,CLOUDFLARE_AI_TOKEN:config.token,KLIN_CLOUDFLARE_IMAGE_ENABLED:"true"}),null);
 assert.deepEqual(cloudflareImageConfig({CLOUDFLARE_ACCOUNT_ID:config.account,CLOUDFLARE_AI_TOKEN:config.token,KLIN_CLOUDFLARE_IMAGE_ENABLED:"true",KLIN_CLOUDFLARE_BUDGET_APPROVED:"true",KLIN_CLOUDFLARE_SAFETY_APPROVED:"true"}),config);
});
test("fallback is restricted to shared image quota errors, never blocked requests",()=>{
 const p={kind:"image",own:false,status:429,prompt:"A blue mountain"};
 assert.equal(canFallbackImage(p),true);
 for(const changes of [{status:400},{status:403},{own:true},{kind:"video"},{prompt:"a".repeat(2049)}])assert.equal(canFallbackImage({...p,...changes}),false);
});
test("provider rejects unsafe or missing classification before image generation",async()=>{
 let calls=0;const mock=async()=>{calls++;return Response.json({success:true,result:{response:"unsafe"}})};
 assert.equal(await generateCloudflareImage("fixture",config,mock),null);assert.equal(calls,1);
});
test("approved synthetic prompt uses fixed guard and image model endpoints",async()=>{
 const calls=[];const mock=async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return Response.json(calls.length===1?{success:true,result:{response:"safe"}}:{success:true,result:{image:"YWJjZGVmZ2hpamts"}})};
 assert.equal(await generateCloudflareImage("fixture",config,mock),"YWJjZGVmZ2hpamts");assert.equal(calls.length,2);assert.ok(calls[0].url.endsWith("/@cf/meta/llama-guard-3-8b"));assert.ok(calls[1].url.endsWith("/@cf/black-forest-labs/flux-1-schnell"));assert.equal(calls[1].body.steps,4);
});
