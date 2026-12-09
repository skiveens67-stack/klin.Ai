import test from "node:test";
import assert from "node:assert/strict";
import {reconcileFailedMedia} from "../lib/klin-media-reconciliation.ts";
test("confirmed refunds permit cleanup even if acknowledgement was lost",async()=>{
 let removed=0;
 const result=await reconcileFailedMedia({refund:async()=>{throw Error("network")},readState:async()=>"refunded",removeUploaded:async()=>{removed++;return true}});
 assert.deepEqual(result,{state:"refunded",needsReview:false});assert.equal(removed,1);
});
test("ready media is never removed even if settlement response failed",async()=>{
 const result=await reconcileFailedMedia({refund:async()=>false,readState:async()=>"ready",removeUploaded:async()=>assert.fail("ready media must remain")});
 assert.equal(result.state,"ready");assert.equal(result.needsReview,true);
});
test("reserved or unknown state cannot be reported as refunded",async()=>{
 for(const readState of [async()=>"reserved",async()=>null,async()=>{throw Error("read error")}]){
 const result=await reconcileFailedMedia({refund:async()=>true,readState,removeUploaded:async()=>assert.fail("unknown media must remain")});
 assert.deepEqual(result,{state:"unverified",needsReview:true});
 }
});
test("storage cleanup failure requires review without denying confirmed refund",async()=>{
 const result=await reconcileFailedMedia({refund:async()=>true,readState:async()=>"refunded",removeUploaded:async()=>false});
 assert.deepEqual(result,{state:"refunded",needsReview:true});
});
