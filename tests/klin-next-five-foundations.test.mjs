import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {issueDeveloperKey,developerKeyId,verifyDeveloperKey,revokeDeveloperKey,publicDeveloperKey} from "../lib/klin-developer-keys.ts";
import {sealPluginCredential,openPluginCredential,pluginActionAllowed} from "../lib/klin-chat-plugin-policy.ts";
import {identityEligibility,identityPublicStatus} from "../lib/klin-identity-policy.ts";
import {createCreatorGroup,publicCreatorGroup,requestCreatorMembership,reviewCreatorMembership,mayUseCreatorProject,mayRevealFamilyContact} from "../lib/klin-creator-group-policy.ts";
import {buildScopedAccountExport,issueRecoveryTicket,consumeRecoveryTicket} from "../lib/klin-privacy-recovery.ts";
test("API keys are random, hash-only at rest, scoped and expiring",()=>{
 const a=issueDeveloperKey("u",["chat:write"],1000,60000),b=issueDeveloperKey("u",["chat:write"],1000,60000);
 assert.notEqual(a.token,b.token);assert.equal(developerKeyId(a.token),a.record.id);
 assert.equal(JSON.stringify(a.record).includes(a.token),false);assert.equal("digest" in publicDeveloperKey(a.record),false);
 assert.equal(verifyDeveloperKey(a.token,a.record,"chat:write",1001),true);
 for(const [token,record,scope,now] of [[b.token,a.record,"chat:write",1001],[a.token,a.record,"image:create",1001],[a.token,a.record,"chat:write",61000],[a.token,a.record,"chat:write",999],["wrong",a.record,"chat:write",1001]])assert.equal(verifyDeveloperKey(token,record,scope,now),false);
 assert.throws(()=>issueDeveloperKey("u",["admin"],1000));assert.throws(()=>issueDeveloperKey("u",["chat:write","chat:write"],1000));assert.throws(()=>issueDeveloperKey("u",["chat:write"],1000,1));
});
test("API revocation requires owner and preserves revocation on retries",()=>{
 const a=issueDeveloperKey("u",["projects:read"],1000);
 assert.throws(()=>revokeDeveloperKey(a.record,"other",2000));
 const revoked=revokeDeveloperKey(a.record,"u",2000);assert.equal(revokeDeveloperKey(revoked,"u",3000).revokedAt,2000);
 assert.equal(verifyDeveloperKey(a.token,revoked,"projects:read",3000),false);
});
const scope={owner:"u",chat:"c",connection:"x",provider:"vercel"};
test("plugin secret is encrypted and cannot be opened in another chat or with a wrong key",()=>{
 const key=randomBytes(32),secret="test-fixture-credential",envelope=sealPluginCredential(scope,secret,key);
 assert.equal(JSON.stringify(envelope).includes(secret),false);
 assert.equal(openPluginCredential(scope,envelope,key),secret);
 for(const patch of [{owner:"other"},{chat:"other"},{connection:"other"},{provider:"github"}])assert.throws(()=>openPluginCredential({...scope,...patch},envelope,key));
 assert.throws(()=>openPluginCredential(scope,envelope,randomBytes(32)));
 const changed={...envelope,tag:(envelope.tag[0]==="0"?"1":"0")+envelope.tag.slice(1)};assert.throws(()=>openPluginCredential(scope,changed,key));
});
test("plugin read/write permissions fail closed and sensitive actions require approval",()=>{
 const input={scope,authenticatedOwner:"u",activeChat:"c",action:"deployments:read",grantedActions:["deployments:read","deploy:preview"],revoked:false,explicitApproval:false};
 assert.equal(pluginActionAllowed(input),true);
 assert.equal(pluginActionAllowed({...input,action:"deploy:preview"}),false);
 assert.equal(pluginActionAllowed({...input,action:"deploy:preview",explicitApproval:true}),true);
 for(const patch of [{activeChat:"other"},{authenticatedOwner:"other"},{revoked:true},{grantedActions:[]},{action:"deploy:production",explicitApproval:true}])assert.equal(pluginActionAllowed({...input,...patch}),false);
});
const adult={userId:"u",providerSessionId:"provider-session",status:"verified",ageOver18:true,uniquePersonKey:"person",businessVerified:true,verifiedAt:1000,expiresAt:2000};
test("identity attestation gates adult business, selling and payouts",()=>{
 assert.equal(identityEligibility(adult,"u","business:create",1500).allowed,true);
 assert.equal(identityEligibility(adult,"u","payout:request",1500).allowed,true);
 assert.equal(identityEligibility({...adult,ageOver18:false},"u","business:create",1500).reason,"adult-verification-required");
 assert.equal(identityEligibility({...adult,businessVerified:false},"u","business:sell",1500).reason,"business-verification-required");
 for(const [a,u,t] of [[adult,"other",1500],[adult,"u",2000],[adult,"u",999],[{...adult,status:"pending"},"u",1500],[null,"u",1500]])assert.equal(identityEligibility(a,u,"marketplace:sell",t).allowed,false);
});
test("verified unique person can vote without adult status; public status omits sensitive identifiers",()=>{
 assert.equal(identityEligibility({...adult,ageOver18:false},"u","vote:person",1500).allowed,true);
 assert.equal(identityEligibility({...adult,uniquePersonKey:null},"u","vote:person",1500).allowed,false);
 const p=identityPublicStatus(adult,"u",1500);assert.deepEqual(p,{status:"verified",adult:true,business:true});
 assert.equal(identityPublicStatus(adult,"other",1500).status,"unverified");
 assert.equal(identityPublicStatus(adult,"u",2000).status,"expired");
});
test("creator group has hashed password, pending requests and owner-only approval",()=>{
 const {group,membership}=createCreatorGroup({owner:"u",name:"My game",category:"game",password:"test-password"});
 assert.equal(JSON.stringify(group).includes("test-password"),false);assert.equal("passwordDigest" in publicCreatorGroup(group),false);
 assert.equal(mayUseCreatorProject(group.id,"u",membership,"manage"),true);
 const input={group,authenticatedUser:"friend",password:"test-password",rateLimitPassed:true,existing:null};
 assert.equal(requestCreatorMembership({...input,password:"wrong-password"}),null);assert.equal(requestCreatorMembership({...input,rateLimitPassed:false}),null);
 const pending=requestCreatorMembership(input);assert.equal(pending.status,"pending");assert.equal(mayUseCreatorProject(group.id,"friend",pending,"read"),false);
 const review={group,authenticatedOwner:"u",membership:pending,decision:"approve",role:"editor"};
 assert.throws(()=>reviewCreatorMembership({...review,authenticatedOwner:"friend"}));
 const active=reviewCreatorMembership(review);assert.equal(mayUseCreatorProject(group.id,"friend",active,"edit"),true);
 assert.equal(mayUseCreatorProject(group.id,"friend",active,"manage"),false);
 assert.equal(mayUseCreatorProject("different","friend",active,"read"),false);
 assert.equal(requestCreatorMembership({...input,existing:active}),null);
});
test("family contact sharing requires permission and respects restrictions",()=>{
 const p={viewerIsOwner:false,contactSharedWithViewer:true,activeMembership:true,guardianRestrictionsPassed:true,blocked:false};
 assert.equal(mayRevealFamilyContact(p),true);
 for(const patch of [{blocked:true},{guardianRestrictionsPassed:false},{contactSharedWithViewer:false},{activeMembership:false}])assert.equal(mayRevealFamilyContact({...p,...patch}),false);
});
test("account export is scoped, reauthenticated and excludes credential fields",()=>{
 const row={owner:"u",id:"r",kind:"chat",title:"Chat",body:"hello",createdAt:1000,apiKey:"secret",passwordHash:"secret"};
 const result=buildScopedAccountExport("u",[row,{...row,owner:"other",body:"private"}],true);
 assert.deepEqual(result.data,[{id:"r",kind:"chat",title:"Chat",body:"hello",createdAt:1000}]);
 assert.throws(()=>buildScopedAccountExport("u",[row],false));
 assert.throws(()=>buildScopedAccountExport("u",[row,row],true));
});
test("recovery ticket requires proof, expires and is bound to session and account",()=>{
 const a=issueRecoveryTicket({owner:"u",session:"s",trustedRecoveryProof:true,now:1000});
 const input={record:a.record,owner:"u",session:"s",token:a.token,now:1001,trustedRecoveryProof:true};
 assert.equal(JSON.stringify(a.record).includes(a.token),false);
 for(const patch of [{owner:"other"},{session:"other"},{trustedRecoveryProof:false},{now:601000},{token:"wrong"}])assert.equal(consumeRecoveryTicket({...input,...patch}),null);
 const used=consumeRecoveryTicket(input);assert.equal(used.used,true);assert.equal(consumeRecoveryTicket({...input,record:used}),null);
 assert.throws(()=>issueRecoveryTicket({owner:"u",session:"s",trustedRecoveryProof:false,now:1000}));
});
