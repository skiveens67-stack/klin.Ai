import test from "node:test";
import assert from "node:assert/strict";
import {lexicalTokens,retrieveKnowledge,calculateExact,deterministicBrain} from "../lib/klin-brain-foundations.ts";
test("lexical token normalization and bounded input",()=>{
 assert.deepEqual(lexicalTokens("Ｈello, WORLD! Café 42"),["hello","world","café","42"]);
 assert.throws(()=>lexicalTokens("x".repeat(16001)));
});
test("exact arithmetic uses integers and reduced fractions",()=>{
 for(const [input,expected] of [["What is 17 plus 25?","42"],["999999999999999 * 999999999999999","999999999999998000000000000001"],["-6 / -8","3/4"],["6 / -8","-3/4"],["2 / 0","Division by zero is undefined."],["4 minus -2","6"]])assert.equal(calculateExact(input),expected);
 assert.equal(calculateExact("2+2; process.exit()"),null);
 assert.equal(calculateExact("2 + 2 * 3"),null);
});
test("retrieval selects matching supplied evidence only",()=>{
 const entries=[{id:"a",text:"Klin supports website creation."},{id:"b",text:"Cats sleep."},{id:"c",text:"Klin supports app creation."}];
 assert.deepEqual(retrieveKnowledge("Klin website",entries).map(e=>e.id),["a","c"]);
 assert.deepEqual(retrieveKnowledge("unknown",entries),[]);
 assert.throws(()=>retrieveKnowledge("Klin",[entries[0],entries[0]]));
});
test("no pretend generated answer when no model exists",()=>{
 assert.equal(deterministicBrain({synthetic:true,prompt:"2+2"}).text,"4");
 assert.equal(deterministicBrain({synthetic:true,prompt:"Write a story"}).state,"model-required");
 assert.equal(deterministicBrain({synthetic:false,prompt:"2+2"}).state,"invalid");
});
