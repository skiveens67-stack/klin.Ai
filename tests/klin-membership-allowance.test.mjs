import test from "node:test";
import assert from "node:assert/strict";
import {UNLIMITED_PLAN,INFINITE_PLAN,mediaGrantPolicy,isRewardEligiblePlan,addAllowanceGrant,quoteAllowanceExchange,creationEligibility} from "../lib/klin-membership-allowance.ts";
test("free renews weekly and paid creation counts increase",()=>{
 assert.deepEqual(mediaGrantPolicy("free"),{images:5,videos:3,periodDays:7,carryover:true});
 assert.deepEqual(mediaGrantPolicy("creator"),{images:25,videos:5,periodDays:1,carryover:true});
 assert.equal(mediaGrantPolicy("enterprise").images,100);
 assert.equal(mediaGrantPolicy("unknown").periodDays,7);
});
test("Infinite is purchase only and cannot be rewarded",()=>{
 assert.equal(isRewardEligiblePlan(UNLIMITED_PLAN),false);
 assert.equal(isRewardEligiblePlan("unknown"),false);
 assert.equal(isRewardEligiblePlan("plus"),true);
 assert.equal(INFINITE_PLAN.checkoutEnabled,false);
 assert.equal(INFINITE_PLAN.trialEligible,false);
});
test("unused grants accumulate",()=>{
 assert.deepEqual(addAllowanceGrant({images:25,videos:5},{images:25,videos:5}),{images:50,videos:10});
 assert.throws(()=>addAllowanceGrant({images:-1,videos:5},{images:25,videos:5}));
});
test("exchange deducts finite allowance and refuses unapproved prices",()=>{
 const input={balance:{images:25,videos:5},kind:"images",quantity:5};
 assert.throws(()=>quoteAllowanceExchange({...input,approvedGemRate:null}));
 assert.deepEqual(quoteAllowanceExchange({...input,approvedGemRate:2}),{remaining:{images:20,videos:5},gems:10});
 assert.throws(()=>quoteAllowanceExchange({...input,quantity:26,approvedGemRate:2}));
});
test("Gems remain mandatory even for Infinite",()=>{
 const input={balance:{images:25,videos:0},kind:"images",gemCost:10,gemBalance:0,verifiedInfinitePurchase:false};
 assert.equal(creationEligibility(input).reason,"gems");
 assert.equal(creationEligibility({...input,verifiedInfinitePurchase:true}).reason,"gems");
 assert.equal(creationEligibility({...input,gemBalance:10}).allowed,true);
 assert.equal(creationEligibility({...input,gemBalance:10,balance:{images:0,videos:0}}).reason,"allowance");
 assert.equal(creationEligibility({...input,gemBalance:10,balance:{images:0,videos:0},verifiedInfinitePurchase:true}).allowed,true);
});
