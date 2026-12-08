import test from "node:test";
import assert from "node:assert/strict";
import {sharedProviderAdmission,ACQUIRE_PROVIDER_LEASE} from "../lib/klin-shared-capacity.ts";
const env={KLIN_SHARED_CAPACITY_ENABLED:"true",VERCEL_ENV:"preview",KLIN_SHARED_LIMIT_GEMINI:"220",UPSTASH_REDIS_REST_URL:"https://test.upstash.io",UPSTASH_REDIS_REST_TOKEN:"synthetic-test"};
const id=()=> "00000000-0000-4000-8000-000000000001";
const response=result=>Response.json({result});
test("disabled outside explicitly enabled preview",async()=>{
 for(const e of [{...env,VERCEL_ENV:"production"},{...env,KLIN_SHARED_CAPACITY_ENABLED:"false"}]){
 const result=await sharedProviderAdmission("gemini",e,()=>{throw Error("must not call Redis")},id);
 assert.equal(result.state,"disabled");
 }
});
test("one reservation and one idempotent release",async()=>{
 const calls=[];const a=await sharedProviderAdmission("gemini",env,async(url,init)=>{calls.push(JSON.parse(init.body));return response(1)},id);
 assert.equal(a.state,"admitted");await a.release();await a.release();
 assert.deepEqual(calls,[["EVAL",ACQUIRE_PROVIDER_LEASE,1,"klin:capacity:preview:v1:gemini",220,90000,id()],["ZREM","klin:capacity:preview:v1:gemini",id()]]);
});
test("busy and unavailable fail closed without retries",async()=>{
 let calls=0;const busy=await sharedProviderAdmission("gemini",env,async()=>{calls++;return response(0)},id);
 assert.equal(busy.state,"busy");assert.equal(calls,1);
 const down=await sharedProviderAdmission("gemini",env,async()=>{calls++;throw Error("timeout")},id);
 assert.equal(down.state,"unavailable");assert.equal(calls,2);
});
test("bad configuration cannot send requests",async()=>{
 for(const e of [{...env,KLIN_SHARED_LIMIT_GEMINI:"0"},{...env,UPSTASH_REDIS_REST_URL:"https://upstash.io.example.com"},{...env,UPSTASH_REDIS_REST_TOKEN:""}]){
 let called=false;const a=await sharedProviderAdmission("gemini",e,async()=>{called=true;return response(1)},id);
 assert.equal(a.state,"unavailable");assert.equal(called,false);
 }
});
