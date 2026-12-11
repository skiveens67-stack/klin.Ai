// Local synthetic recall test. No account, database or provider data is read.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {expectedModel} from "../lib/klin-lab-relay.ts";
import {verifyLocalCheckpoint,ownerLabMessages} from "../lib/klin-lab-model.ts";
import {askLocalBrain,localBrainConfig} from "../lib/klin-local-brain.ts";
import {retrieveSavedMemories} from "../lib/klin-saved-memory.ts";

const [modelFile,keyFile]=process.argv.slice(2);
if(!modelFile||!keyFile)throw Error("Supply the verified owner checkpoint path and local key file");
const env={
 KLIN_LOCAL_BRAIN_ENABLED:"true",
 KLIN_LOCAL_BRAIN_PORT:"8090",
 KLIN_LOCAL_BRAIN_MODEL:expectedModel.name,
 KLIN_LOCAL_BRAIN_KEY:readFileSync(keyFile,"utf8").trim(),
 KLIN_LOCAL_BRAIN_TIMEOUT_MS:"145000",
};
const server=localBrainConfig(env);
assert(server);
await verifyLocalCheckpoint(server,modelFile);
const rows=[
 {slot:4,question:"Synthetic test greenhouse name",answer:"The test greenhouse is named Cedarlight."},
 {slot:6,question:"Travel color preference",answer:"Tangerine"},
];
const turns=[{role:"user",content:"What is my synthetic test greenhouse name? Give the name only if you know it."}];
const memories=retrieveSavedMemories(turns[0].content,rows).map(({id,text})=>({id,text}));
assert.deepEqual(memories.map(row=>row.id),["memory-4"]);
async function run(attached){
 const signal=AbortSignal.timeout(150000);
 const messages=await ownerLabMessages(server,turns,signal,attached);
 assert(messages);
 const result=await askLocalBrain(messages,{env,signal,greedy:true,maxTokens:96});
 assert.equal(result.state,"ready");
 return result.text;
}
const without=await run([]);
const withSavedMemory=await run(memories);
assert.doesNotMatch(without,/Cedarlight/i);
assert.match(withSavedMemory,/Cedarlight/i);
assert.doesNotMatch(withSavedMemory,/Tangerine/i);
console.log(JSON.stringify({checkpoint:expectedModel.checkpoint,parameters:expectedModel.parameters,
 savedMemoryMatches:memories.length,noMemory:without,savedMemory:withSavedMemory}));
