import test from "node:test";
import assert from "node:assert/strict";
import {WORKERS,MAX_CLONES_PER_WORKER,MAX_VIRTUAL_USERS,cloneId,peerMessages,recordingLabel} from "../qa/worker-metadata.mjs";
test("295,000 virtual identities are bounded and unique",()=>{
 const ids=new Set();
 for(let w=1;w<=WORKERS;w++)for(let i=1;i<=MAX_CLONES_PER_WORKER;i++)ids.add(cloneId(w,i));
 assert.equal(ids.size,MAX_VIRTUAL_USERS);
 assert.throws(()=>cloneId(WORKERS+1,1));assert.throws(()=>cloneId(1,5001));
});
test("every worker has one peer sender and receiver",()=>{
 const messages=peerMessages(4);
 assert.equal(messages.length,WORKERS);
 assert.equal(new Set(messages.map(m=>m.from)).size,WORKERS);
 assert.equal(new Set(messages.map(m=>m.to)).size,WORKERS);
});
test("recording names preserve identity and cannot contain path separators",()=>{
 const name=recordingLabel({id:"qa-23",feature:"Chat / images",runId:"2026-12-04T12-00-00-000Z",cycle:4,status:"smoke-fail"},1);
 assert.equal(name,"QA-23_CHAT-IMAGES_2026-12-04T12-00-00-000Z_CYCLE-0004_TEST_SMOKE-FAIL_PAGE-01.webm");
 assert.throws(()=>recordingLabel({id:"../oops",feature:"Chat",runId:"2026-12-04T12-00-00-000Z",cycle:4,status:"blocked"},1));
});
