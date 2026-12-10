import test from "node:test";
import assert from "node:assert/strict";
import {rankDomainQuotes} from "../lib/klin-domain-ranking.ts";
import {createVerificationFixture,needsHumanCheck} from "../lib/klin-human-verification.ts";
import {createAppealFixture} from "../lib/klin-support-appeals.ts";
import {INFINITE_PLAN,isRewardEligiblePlan,creationEligibility} from "../lib/klin-membership-allowance.ts";
import {CHARITY_CATEGORIES,selectCharities,createCharityElection,donationQuote,annualGiving,createDonationCelebrationFixture} from "../lib/klin-gives-back.ts";
const price=(v)=>({currencyCode:"USD",value:v});
const quote=(domain,up,renew,available=true)=>({domain,available,prices:[{term:"YEAR",period:1,price:price(up),renewalPrice:price(renew)}]});
test("domain quotes rank cheapest available first and filter upfront budget",()=>{
 const items=[quote("a.com",500,4000),quote("a.net",1000,1200),quote("a.org",100,100,false)];
 const domains=items.map(x=>x.domain);
 assert.deepEqual(rankDomainQuotes(items,domains).map(x=>x.domain),["a.com","a.net","a.org"]);
 assert.deepEqual(rankDomainQuotes(items,domains,{sort:"three-year"}).map(x=>x.domain),["a.net","a.com","a.org"]);
 assert.deepEqual(rankDomainQuotes(items,domains,{budgetCents:700}).map(x=>x.domain),["a.com","a.org"]);
});
test("domain quotes reject unexpected domains and ambiguous duplicates",()=>{
 const a=quote("a.com",500,1000),b=quote("a.net",200,1000);
 assert.deepEqual(rankDomainQuotes([a,a,b],["a.com"]),[]);
 assert.throws(()=>rankDomainQuotes([a],["a.com"],{budgetCents:-1}));
 assert.equal(rankDomainQuotes([{...a,prices:[{term:"YEAR",period:1,price:price(-50)}]}],["a.com"])[0].registrationPrice,null);
});
test("human challenge requires trusted verification, binds session and rejects replay",()=>{
 const scope={subject:"u1",session:"s1",purpose:"signup"},gate=createVerificationFixture();
 const c=gate.issue(scope);assert.throws(()=>gate.issue(scope));
 assert.equal(gate.consume({...scope,session:"s2"},c.id,c.nonce,true),false);
 assert.equal(gate.consume(scope,c.id,c.nonce,false),false);
 assert.equal(gate.consume(scope,c.id,c.nonce,true),true);
 assert.equal(gate.consume(scope,c.id,c.nonce,true),false);
});
test("human challenges expire and cap failed attempts; verified low-risk sessions do not repeat checks",()=>{
 let t=1000;const scope={subject:"u",session:"s",purpose:"vote"},g=createVerificationFixture({clock:()=>t});
 let c=g.issue(scope);for(let i=0;i<3;i++)assert.equal(g.consume(scope,c.id,"wrong",true),false);
 assert.equal(g.consume(scope,c.id,c.nonce,true),false);c=g.issue(scope);t+=300000;assert.equal(g.consume(scope,c.id,c.nonce,true),false);
 assert.equal(needsHumanCheck({newSignup:false,unusualActivity:false,highRiskAction:false,sessionVerified:true}),false);
 assert.equal(needsHumanCheck({newSignup:false,unusualActivity:true,highRiskAction:false,sessionVerified:true}),true);
});
test("appeal is private, unique per owner and decision, and independently reviewed",()=>{
 const a=createAppealFixture(),c={id:"c",owner:"u",decisionId:"d",originalReviewer:"r1",reason:"Please reconsider this decision."};
 a.submit(c);assert.equal(a.read("other","c"),null);assert.throws(()=>a.submit({...c,id:"c2"}));
 const review={id:"c",reviewer:"r2",authorized:true,state:"overturned",resolution:"Original decision was incorrect."};
 assert.throws(()=>a.resolve({...review,authorized:false}));assert.throws(()=>a.resolve({...review,reviewer:"r1"}));assert.throws(()=>a.resolve({...review,reviewer:"u"}));
 assert.equal(a.resolve(review).state,"overturned");assert.throws(()=>a.resolve(review));
});
test("Infinite planned $700 membership has no starter Gems or reward route and remains disabled",()=>{
 assert.equal(INFINITE_PLAN.price,700);assert.equal(INFINITE_PLAN.starterGems,null);assert.equal(INFINITE_PLAN.plannedUnlimitedGems,true);
 assert.equal(INFINITE_PLAN.checkoutEnabled,false);assert.equal(isRewardEligiblePlan(INFINITE_PLAN.code),false);
 assert.equal(creationEligibility({balance:{images:0,videos:0},kind:"images",gemBalance:0,gemCost:10,verifiedInfinitePurchase:false}).allowed,false);
});
const pool=CHARITY_CATEGORIES.flatMap(category=>Array.from({length:12},(_,i)=>({id:category+i,category,verified:true})));
const slate=CHARITY_CATEGORIES.flatMap(category=>pool.filter(c=>c.category===category).slice(0,10));
test("charity draw is balanced, verified and unique",()=>{
 const chosen=selectCharities(pool);assert.equal(chosen.length,30);assert.equal(new Set(chosen.map(x=>x.id)).size,30);
 for(const c of CHARITY_CATEGORIES)assert.equal(chosen.filter(x=>x.category===c).length,10);
 assert.throws(()=>selectCharities(pool.slice(0,15)));assert.throws(()=>selectCharities([...pool,{...pool[0]}]));
});
test("daily voting uses verified person identity, not account, and one winner per category",()=>{
 let t=Date.parse("2027-12-22T17:00:00Z");const e=createCharityElection(2027,slate,()=>t);
 const vote=(personKey,charityId,verifiedPerson=true)=>e.vote({personKey,charityId,verifiedPerson});
 assert.equal(vote("person1","animal0"),true);assert.equal(vote("person1","animal1"),false);assert.equal(vote("person2","animal0",false),false);
 for(let i=2;i<=8;i++)assert.equal(vote("person"+i,i<=5?"animal0":i<=7?"animal1":"homeless0"),true);
 t+=86400000;assert.equal(vote("person1","children0"),true);assert.throws(()=>e.finalWinners());
 t=Date.parse("2028-01-01T05:00:00Z");assert.equal(vote("person99","animal0"),false);
 assert.deepEqual(e.finalWinners().map(x=>x.id),["animal0","homeless0","children0"]);
});
test("Christmas uses locked pre-Christmas rankings and selects five per category",()=>{
 let t=Date.parse("2027-12-24T18:00:00Z");const e=createCharityElection(2027,slate,()=>t);
 e.vote({personKey:"u",verifiedPerson:true,charityId:"animal9"});assert.throws(()=>e.christmasRecipients());
 t=Date.parse("2027-12-25T12:00:00Z");const before=e.christmasRecipients();assert.equal(before.length,15);
 assert.equal(before.find(x=>x.category==="animal").id,"animal9");
 e.vote({personKey:"u",verifiedPerson:true,charityId:"animal8"});assert.deepEqual(e.christmasRecipients(),before);
});
test("donation and annual profit calculations preserve every cent",()=>{
 assert.deepEqual(donationQuote(10000),{charityCents:9500,handlingCents:500,amountCents:10000});
 assert.deepEqual(donationQuote(1),{charityCents:1,handlingCents:0,amountCents:1});
 assert.deepEqual(annualGiving(100000000),{first:10000000,second:6000000,third:4000000,trees:2000000,retained:78000000,treeTarget:100,christmasSeparate:true});
 assert.equal(annualGiving(-1000).first,0);assert.throws(()=>donationQuote(-1));
});
test("settled donation creates one privacy-safe celebration; no live Gem or random prize issuance",()=>{
 const c=createDonationCelebrationFixture(),p={paymentId:"p1",settled:true,amountCents:10000,anonymous:true,displayName:"Private donor"};
 assert.equal(c.record({...p,settled:false}),null);const event=c.record(p);
 assert.equal(event.displayName,"Anonymous");assert.equal(event.danceSeconds,60);assert.equal(event.onlineUserGems,5);assert.equal(event.liveDistribution,false);assert.equal(event.randomRewardEnabled,false);
 assert.equal(c.record(p),null);
});
