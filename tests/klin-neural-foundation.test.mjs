import test from "node:test";
import assert from "node:assert/strict";
import {trainTokenizer,tokenize,trainIntent,predictIntent,SYNTHETIC_TRAINING,SYNTHETIC_HELDOUT} from "../experiments/klin-neural-foundation.mjs";
import {reasonFacts,arithmetic,executeLocalTool} from "../experiments/klin-local-reasoning.mjs";
test("learned tokenizer is deterministic and reversible on Unicode",()=>{
 const corpus=SYNTHETIC_TRAINING.map(s=>s.text);
 const merges=trainTokenizer(corpus);
 assert.deepEqual(merges,trainTokenizer(corpus));assert.equal(merges.length,32);
 const text="hello café 🐇";assert.equal(tokenize(text,merges).join(""),text);
 assert.throws(()=>trainTokenizer(corpus,65));
});
test("tiny neural network learns synthetic categories and abstains on unknown vocabulary",()=>{
 const {model,initialLoss,finalLoss,parameters}=trainIntent(SYNTHETIC_TRAINING);
 assert.equal(parameters,460);assert.ok(finalLoss<initialLoss);
 for(const item of SYNTHETIC_HELDOUT)assert.equal(predictIntent(model,item.text).label,item.label);
 assert.equal(predictIntent(model,"quasar").label,"unknown");
 assert.throws(()=>trainIntent(SYNTHETIC_TRAINING,201));
});
test("bounded arithmetic, rule inference and denied tools",()=>{
 assert.equal(arithmetic("2+3*4"),14);assert.equal(arithmetic("(2+3)*4"),20);assert.equal(arithmetic("-(-2+5)"),-3);
 assert.throws(()=>arithmetic("2/3"));assert.throws(()=>arithmetic("1/0"));assert.throws(()=>arithmetic("process.exit()"));
 assert.equal(executeLocalTool({synthetic:true,tool:"shell"}).state,"denied");
 assert.equal(executeLocalTool({synthetic:false,tool:"arithmetic",expression:"2+2"}).state,"invalid");
 assert.equal(reasonFacts({facts:["a"],rules:[{if:["b"],then:"c"},{if:["a"],then:"b"}],query:"c"}).state,"entailed");
 assert.equal(reasonFacts({facts:["a"],rules:[{if:["b"],then:"c"},{if:["c"],then:"b"}],query:"c"}).state,"unknown");
});
