import test from "node:test";
import assert from "node:assert/strict";
import {ACCUMULATION_ACTIVITY_POLICY,promotionalAccumulationEligibility} from "../lib/klin-accumulation-activity.ts";
const now=300000000;
const summary={windowStartMs:now-ACCUMULATION_ACTIVITY_POLICY.windowMs,windowEndMs:now,netEarnedGemsSpent:100,activeChatSeconds:3600,verified:true,optedIn:true,abuseFlag:false};
test("requires opt-in and explicit activation",()=>{
 assert.equal(promotionalAccumulationEligibility(summary,now).reason,"disabled");
 assert.equal(promotionalAccumulationEligibility({...summary,optedIn:false},now,true).eligible,false);
});
test("72-hour genuine usage qualifies at both thresholds",()=>{
 assert.equal(promotionalAccumulationEligibility(summary,now,true).eligible,true);
 for(const s of [{...summary,netEarnedGemsSpent:99},{...summary,activeChatSeconds:3599}])assert.equal(promotionalAccumulationEligibility(s,now,true).eligible,false);
});
test("rejects stale, unverified and flagged activity",()=>{
 for(const s of [{...summary,verified:false},{...summary,abuseFlag:true},{...summary,windowEndMs:now-1},{...summary,activeChatSeconds:259201}])assert.equal(promotionalAccumulationEligibility(s,now,true).eligible,false);
});
test("inactivity never revokes balances, base renewal or paid benefits",()=>{
 const r=promotionalAccumulationEligibility({...summary,netEarnedGemsSpent:0,activeChatSeconds:0},now,true);
 assert.equal(r.eligible,false);assert.equal(r.gemsRemaining,100);assert.equal(r.secondsRemaining,3600);
 assert.equal(r.preserveEarnedBalances,true);assert.equal(r.preservePaidBenefits,true);assert.equal(r.preserveBaseRenewals,true);
});
