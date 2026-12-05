import test from "node:test";
import assert from "node:assert/strict";
import {creationPaymentPolicy,calculateCreationQuote} from "../lib/pricy.ts";
test("creation time ceiling and strict two-hour deposit threshold",()=>{
 assert.equal(creationPaymentPolicy(120).downPaymentRequired,false);
 assert.equal(creationPaymentPolicy(121).downPaymentRequired,true);
 assert.equal(creationPaymentPolicy(5760).accepted,true);
 assert.equal(creationPaymentPolicy(5761).accepted,false);
});
test("quote covers both payment fees, cost and positive target margin",()=>{
 const q=calculateCreationQuote({estimatedMinutes:121,projectCostCents:10000,processingFeeBps:300,processingFixedCents:30,profitMarginBps:1500,depositBps:3000});
 assert.equal(q.payments.length,2);
 assert.equal(q.depositCents+q.remainingCents,q.totalCents);
 assert.equal(q.estimatedProfitCents,q.totalCents-q.estimatedProcessingCents-10000);
 assert.ok(q.estimatedProfitCents>=Math.ceil(q.totalCents*0.15));
 assert.equal(q.advisoryOnly,true);
 assert.equal(q.taxCents,null);
});
test("do not invent deposit or quote out-of-scope work",()=>{
 const inputs={projectCostCents:10000,processingFeeBps:300,processingFixedCents:30,profitMarginBps:1500};
 assert.throws(()=>calculateCreationQuote({...inputs,estimatedMinutes:121}));
 assert.throws(()=>calculateCreationQuote({...inputs,estimatedMinutes:5761,depositBps:3000}));
});
