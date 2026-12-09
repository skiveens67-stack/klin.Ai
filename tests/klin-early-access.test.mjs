import test from "node:test";
import assert from "node:assert/strict";
import {earlyAccessPolicy,earlyAccessDecision,releaseManifestAllows} from "../lib/klin-early-access.mjs";
const id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const user={id,email_confirmed_at:"2026-12-01"};
const start=Date.parse("2027-01-01T00:00:00Z");
const env={KLIN_EARLY_ACCESS_START:"2027-01-01T00:00:00Z",KLIN_EARLY_ACCESS_END:"2027-01-15T00:00:00Z",KLIN_EARLY_ACCESS_USERS:id};
test("verified invited account only",()=>{
 const p=earlyAccessPolicy(env,start);
 assert.equal(earlyAccessDecision(p,user),"allowed");
 assert.equal(earlyAccessDecision(p,{...user,id:"other"}),"denied");
 assert.equal(earlyAccessDecision(p,{id}),"denied");
 assert.equal(earlyAccessDecision(p,null),"login");
});
test("time boundaries and malformed policy fail closed",()=>{
 assert.equal(earlyAccessDecision(earlyAccessPolicy(env,start-1),user),"closed");
 assert.equal(earlyAccessDecision(earlyAccessPolicy(env,start+14*86400000),user),"closed");
 assert.equal(earlyAccessPolicy({...env,KLIN_EARLY_ACCESS_END:"2027-01-16"},start).valid,false);
 assert.equal(earlyAccessPolicy({...env,KLIN_EARLY_ACCESS_USERS:""},start).valid,false);
});
test("model budget, unique checkpoints and approved IDs",()=>{
 const m=[{id:"demo",sha256:"a".repeat(64),parameters:10,approved:true}];
 assert.equal(releaseManifestAllows(m,10,"demo"),true);
 assert.equal(releaseManifestAllows(m,9,"demo"),false);
 assert.equal(releaseManifestAllows(m,10,"other"),false);
 assert.equal(releaseManifestAllows([...m,{...m[0],id:"copy"}],20,"demo"),false);
 assert.equal(releaseManifestAllows([{...m[0],approved:false}],10,"demo"),false);
});
