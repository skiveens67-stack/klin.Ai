import assert from "node:assert/strict";
import test from "node:test";
import {isNumberOnlyRequest,numberOnlyReply} from "../lib/klin-lab-answer.ts";
import {askLocalBrain} from "../lib/klin-local-brain.ts";

test("only an explicit number-only request enables the response format",()=>{
 assert.equal(isNumberOnlyRequest("What is 9 + 4? Reply with the number only."),true);
 assert.equal(isNumberOnlyRequest("What is 9 + 4? Answer only the number."),true);
 assert.equal(isNumberOnlyRequest("What is 9 + 4? Explain your answer."),false);
 assert.equal(isNumberOnlyRequest("Why did the test say 'reply with the number only'?"),false);
});

test("formatting extracts only the final value, without computing from prose",()=>{
 for(const [reply,expected] of [
  ["The count is 13.\n\n**Final answer: 13**","13"],
  ["Answer: **-0.25**","-0.25"],["3/4","3/4"],["12.","12"],
  ["The last value is uncertain. It could be 12 or 13.","The last value is uncertain. It could be 12 or 13."],
  ["9 + 4 = 13","9 + 4 = 13"],
 ])assert.equal(numberOnlyReply(reply),expected);
});

test("number-only formatting cannot use a generation that was cut off",async()=>{
 const env={KLIN_LOCAL_BRAIN_ENABLED:"true",KLIN_LOCAL_BRAIN_KEY:"a".repeat(32),KLIN_LOCAL_BRAIN_MODEL:"fixture"};
 const messages=[{role:"user",content:"Give the number only."}];
 const fetcher=async()=>new Response(
  'data: {"choices":[{"delta":{"content":"13"},"finish_reason":"length"}]}\n\ndata: [DONE]\n\n',
  {headers:{"content-type":"text/event-stream"}},
 );
 assert.deepEqual(await askLocalBrain(messages,{env,fetcher,onToken:()=>{},requireStop:true}),{state:"unavailable"});
 assert.deepEqual(await askLocalBrain(messages,{env,fetcher,onToken:()=>{}}),{state:"ready",text:"13"});
});
