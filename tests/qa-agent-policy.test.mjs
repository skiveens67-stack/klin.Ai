import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {qaRoute,QA_PROVIDER_ROTATION} from "../qa/tool-routing.mjs";
import {imageProviderAssignment,imageProviderProposal,IMAGE_PROVIDER_TEAM,IMAGE_PROVIDER_CANDIDATES} from "../qa/image-provider-team.mjs";
import {validatePlan,QA_ADMIN_COMMANDS} from "../qa/agent-brain.mjs";
import {validateRepair,proposalDigest} from "../qa/repair-policy.mjs";
test("all 59 identities rotate across all nine providers",async()=>{
 const roles=JSON.parse(await readFile(new URL("../qa/accounts.json",import.meta.url),"utf8"));
 for(const role of roles){
  const routes=Array.from({length:QA_PROVIDER_ROTATION.length},(_,i)=>qaRoute(role,i));
  assert.equal(new Set(routes.map(r=>r.rotationProvider)).size,QA_PROVIDER_ROTATION.length);
  assert.ok(routes.every(r=>r.brainLabel==="Klin V6 Ultra Smart"&&!r.providerCallsEnabled));
 }
});
test("AI plan never grants arbitrary commands",()=>{
 assert.deepEqual(validatePlan({prompt:"Check voice layout",checks:["no-overflow"]}),{prompt:"Check voice layout",checks:["no-overflow"]});
 assert.equal(validatePlan({prompt:"Run shell",checks:["exec"]}),null);
 assert.ok(!QA_ADMIN_COMMANDS.includes("shell"));
});
test("repair allowlist rejects unsafe selectors, properties and values",()=>{
 const p={command:"propose_visual_fix",selector:".klin-live-transcript",property:"font-size",value:16};
 assert.deepEqual(validateRepair(p),p);assert.equal(proposalDigest(p).length,64);
 for(const bad of [{...p,selector:"body"},{...p,property:"display"},{...p,value:"16;url(foo)"},{...p,value:999},{...p,command:"deploy"}])assert.equal(validateRepair(bad),null);
 assert.notEqual(proposalDigest(p),proposalDigest({...p,value:17}));
});

test("image provider specialists remain proposal-only and isolated",async()=>{
 const roles=JSON.parse(await readFile(new URL("../qa/accounts.json",import.meta.url),"utf8"));
 assert.deepEqual(roles.filter(r=>imageProviderAssignment(r.id)).map(r=>r.id).sort(),["qa-23","qa-24","qa-25"]);
 assert.deepEqual(Object.values(IMAGE_PROVIDER_TEAM).map(r=>r.duty),["research","integration-proposal","quality-and-fallback"]);
 for(const role of roles){
  const proposal=qaRoute(role,0).imageProviderSpecialist;
  if(!imageProviderAssignment(role.id)){assert.equal(proposal,null);continue;}
  assert.equal(proposal.approvalRequired,true);
  assert.equal(proposal.providerCallsEnabled,false);
  assert.equal(proposal.connectionAllowed,false);
  assert.ok(Object.isFrozen(imageProviderAssignment(role.id)));
  assert.deepEqual(proposal.candidates,IMAGE_PROVIDER_CANDIDATES.map(c=>c.id));
 }
 for(const id of ["constructor","__proto__","toString","qa-99",null,{}])assert.equal(imageProviderProposal(id),null);
 assert.ok(IMAGE_PROVIDER_CANDIDATES.every(c=>Object.isFrozen(c)&&c.status==="research-required"));
 const proposal=imageProviderProposal("qa-23");proposal.candidates.length=0;
 assert.equal(imageProviderProposal("qa-23").candidates.length,IMAGE_PROVIDER_CANDIDATES.length);
});
