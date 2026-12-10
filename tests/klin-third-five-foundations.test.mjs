import test from "node:test";
import assert from "node:assert/strict";
import {exchangeQuote,placeBusinessBid,closeBusinessAuction,transitionSale} from "../lib/klin-exchange-settlement.ts";
import {authorizeBankSpend} from "../lib/klin-bank-authorization.ts";
import {createAdmissionQueue} from "../lib/klin-admission-queue.ts";
import {createQACoordination} from "../lib/klin-qa-coordination.ts";
import {KLIN_VOICES,chooseVoice,voiceTrainingEligible} from "../lib/klin-voice-engine-policy.ts";
test("exchange commission conserves cents",()=>{
 assert.deepEqual(exchangeQuote(500000),{grossCents:500000,commissionCents:75000,sellerBeforeOtherFeesCents:425000,currency:"USD"});
 assert.equal(exchangeQuote(1).sellerBeforeOtherFeesCents,1);assert.throws(()=>exchangeQuote(-1));
});
test("business auctions enforce bidder eligibility, timing, price and owner separation",()=>{
 const a={id:"auction",seller:"seller",startsAt:100,endsAt:200,startingCents:1000,highest:null,closed:false};
 const b={buyer:"buyer",bidId:"b1",amountCents:1000,verifiedBuyer:true,now:150};
 for(const p of [{buyer:"seller"},{verifiedBuyer:false},{now:200},{amountCents:999}])assert.throws(()=>placeBusinessBid(a,{...b,...p}));
 const next=placeBusinessBid(a,b);assert.equal(next.highest.amountCents,1000);
 assert.throws(()=>placeBusinessBid(next,{...b,bidId:"b2"}));
 assert.throws(()=>closeBusinessAuction(next,199));assert.equal(closeBusinessAuction(next,200).closed,true);
});
test("settlement only follows verified partner and ownership evidence",()=>{
 const s={id:"sale",seller:"s",buyer:"b",amountCents:1000,state:"awaiting-funds",partnerReference:null};
 const e={kind:"funds",saleId:"sale",partnerReference:"partner",amountCents:1000,verifiedPartnerEvent:true};
 for(const p of [{verifiedPartnerEvent:false},{amountCents:999},{kind:"settled"}])assert.throws(()=>transitionSale(s,{...e,...p}));
 const f=transitionSale(s,e);assert.equal(f.state,"funds-confirmed");
 assert.throws(()=>transitionSale(f,{...e,kind:"ownership-reviewed",approvedOwnershipTransfer:false}));
 const r=transitionSale(f,{...e,kind:"ownership-reviewed",approvedOwnershipTransfer:true});
 assert.equal(transitionSale(r,{...e,kind:"settled"}).state,"settled");
 assert.equal(transitionSale(r,{...e,kind:"dispute"}).state,"disputed");
 assert.throws(()=>transitionSale(r,{...e,kind:"settled",partnerReference:"other"}));
});
test("bank spending approval binds recipient, exact amount, time, and verified balance",()=>{
 const q={id:"q",owner:"u",beneficiary:"merchant",currency:"USD",amountCents:1000,expiresAt:5000};
 const a={quoteId:"q",owner:"u",beneficiary:"merchant",currency:"USD",amountCents:1000,approved:true,used:false,approvedAt:1000};
 const b={owner:"u",partnerAccount:"account",availableCents:5000,asOf:1000,verified:true};
 const r=authorizeBankSpend(q,a,b,2000);assert.equal(r.allowed,true);assert.equal(r.liveTransfer,false);
 for(const p of [{amountCents:999},{beneficiary:"other"},{approved:false},{used:true},{owner:"other"}])assert.equal(authorizeBankSpend(q,{...a,...p},b,2000).allowed,false);
 assert.equal(authorizeBankSpend(q,a,{...b,availableCents:999},2000).reason,"insufficient-funds");
 assert.equal(authorizeBankSpend(q,a,{...b,verified:false},2000).allowed,false);
 assert.equal(authorizeBankSpend(q,a,b,5000).allowed,false);
});
test("admission queue prioritizes paid work while giving free users a turn",()=>{
 let t=100;const q=createAdmissionQueue({verifiedSlots:1,maxQueued:6,leaseMs:1000,clock:()=>t});
 for(const [id,tier] of [["p1","priority"],["p2","priority"],["p3","priority"],["a1","paid"],["a2","paid"],["f1","free"]])assert.equal(q.enqueue(id,tier).state,"queued");
 assert.equal(q.enqueue("f1","free").state,"duplicate");assert.equal(q.enqueue("extra","free").state,"backpressure");
 const ids=[];for(let i=0;i<6;i++){const x=q.admit();ids.push(x.job.id);assert.equal(q.admit(),null);assert.equal(q.release(x.job.id,true),true);}
 assert.deepEqual(ids,["p1","a1","p2","f1","a2","p3"]);
});
test("expired worker lease does not free capacity before trusted termination",()=>{
 let t=0;const q=createAdmissionQueue({verifiedSlots:1,maxQueued:2,leaseMs:1000,clock:()=>t});
 q.enqueue("a","free");q.enqueue("b","paid");const first=q.admit();t=1001;
 assert.equal(q.status().expired,1);assert.equal(q.admit(),null);assert.equal(q.release(first.job.id,false),false);assert.equal(q.release(first.job.id,true),true);assert.ok(q.admit());
});
test("QA requires unique reports, five-minute reviews and full rest interval",()=>{
 let t=1000;const q=createQACoordination(["a","b"],()=>t);assert.equal(q.start(),true);assert.equal(q.start(),false);
 const report={worker:"a",recordingSha256:"a".repeat(64),summary:"Synthetic test completed",finishedAt:t};
 assert.equal(q.submit({...report,worker:"other"}),false);assert.equal(q.submit(report),true);assert.equal(q.submit(report),false);assert.equal(q.beginReview("a"),true);
 assert.equal(q.decide("a","approve"),false);t+=300000;assert.equal(q.decide("a","approve"),true);assert.equal(q.finish(),false);
 assert.equal(q.submit({...report,worker:"b",finishedAt:t}),true);assert.equal(q.beginReview("b"),true);t+=300000;assert.equal(q.decide("b","needs-detail"),true);
 assert.equal(q.finish(),true);assert.equal(q.start(),false);t=1000+300*60000;assert.equal(q.start(),true);
});
test("voice selection prefers a verified local mapping only when enabled",()=>{
 const p={voice:"kai",speed:1,style:"natural"},m={id:"kai",provider:"elevenlabs",modelVoiceId:"provider-voice",approved:true,verified:true},l={...m,provider:"klin-local",modelVoiceId:"local-voice"};
 assert.equal(KLIN_VOICES.length,8);assert.equal(chooseVoice(p,[m,l],false).voice.provider,"elevenlabs");assert.equal(chooseVoice(p,[m,l],true).voice.provider,"klin-local");
 assert.equal(chooseVoice(p,[{...m,verified:false}],false).state,"unavailable");assert.equal(chooseVoice(p,[m,m],false).state,"ambiguous");assert.throws(()=>chooseVoice({...p,speed:3},[m],false));
});
test("voice training requires consent and training rights for every recording",()=>{
 const r={source:"provider-output",recordingSha256:"a".repeat(64),licenseReference:"explicit training license",trainingRightsVerified:true,voiceConsentVerified:true,revoked:false};
 assert.equal(voiceTrainingEligible(r),true);for(const p of [{trainingRightsVerified:false},{voiceConsentVerified:false},{revoked:true},{licenseReference:""}])assert.equal(voiceTrainingEligible({...r,...p}),false);
});
