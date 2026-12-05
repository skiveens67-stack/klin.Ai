import test from "node:test";
import assert from "node:assert/strict";
import {challengeFor,scoreChallenge,runSeededChallenge} from "../qa/seeded-challenges.mjs";
test("each of 59 workers rotates through easy, medium, hard and clean controls",()=>{
 for(let i=1;i<=59;i++){const id="qa-"+String(i).padStart(2,"0");assert.equal(new Set([0,1,2,3].map(c=>challengeFor(id,c))).size,4);}
 for(const id of ["qa-00","qa-60","../qa-01"])assert.throws(()=>challengeFor(id,0));
});
test("detection and fixture repair must be independently observed",()=>{
 const clean={checks:{header:true,layout:true,composer:true,save:true},durationMs:20};
 const bad={checks:{...clean.checks,composer:false},durationMs:30};
 assert.equal(scoreChallenge("hard",bad,clean).fixtureRepairVerified,true);
 assert.equal(scoreChallenge("hard",clean,clean).detected,false);
 assert.equal(scoreChallenge("hard",bad,bad).fixtureRepairVerified,false);
 assert.equal(scoreChallenge("clean",bad,null).falsePositive,true);
 assert.equal(scoreChallenge("clean",clean,null).falsePositive,false);
});
test("remote or production environment refuses all fixture work",async()=>{
 await assert.rejects(runSeededChallenge(null,"qa-01",0,{KLIN_QA_LOCAL_ONLY:"YES",KLIN_QA_APP_URL:"https://klin.website",NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:54321"}));
});
