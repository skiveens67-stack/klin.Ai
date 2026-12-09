import test from "node:test";
import assert from "node:assert/strict";
import {planHardWork,reviewHardWork} from "../experiments/klin-hard-planner.mjs";
const task=(id,dependsOn=[],resources=[],units=1)=>({id,kind:"code",dependsOn,resources,units});
const plan=(tasks,limits={parallel:2,units:100})=>planHardWork({synthetic:true,tasks,limits});
test("independent tasks run in bounded planned waves before dependent tasks",()=>{
 const p=plan([task("package",["test"]),task("test",["api","ui"]),task("ui"),task("api")]);
 assert.deepEqual(p.waves,[["api","ui"],["test"],["package"]]);
 assert.equal(p.estimatedUnits,4);
 assert.equal(p.executionEnabled,false);
});
test("resource locks prevent simultaneous edits and tasks are deterministic",()=>{
 const tasks=[task("b",[],["file"]),task("a",[],["file"]),task("c",[],["other"])];
 assert.deepEqual(plan(tasks).waves,[["a","c"],["b"]]);
 assert.deepEqual(plan([...tasks].reverse()).waves,plan(tasks).waves);
});
test("reject cyclic, missing, self and duplicate dependencies",()=>{
 for(const tasks of [[task("a",["b"]),task("b",["a"])],[task("a",["missing"])],[task("a",["a"])],[task("a"),task("a")],[task("a",["b","b"]),task("b")]])assert.throws(()=>plan(tasks));
});
test("reject exceeding concurrency and estimated work budgets or unsynthetic requests",()=>{
 assert.throws(()=>plan([task("a",[],[],8)],{parallel:1,units:7}));
 assert.throws(()=>plan([task("a"),task("b")],{parallel:1,units:1}));
 assert.throws(()=>plan([task("a")],{parallel:9,units:1}));
 assert.throws(()=>planHardWork({synthetic:false,tasks:[task("a")],limits:{parallel:1,units:1}}));
 assert.throws(()=>plan([{...task("a"),kind:"execute-shell"}]));
});
const passed=id=>({id,state:"passed",evidence:"a".repeat(64)});
test("declared passes never approve release or verify evidence",()=>{
 const p=plan([task("a"),task("b",["a"])]);
 assert.deepEqual(reviewHardWork(p,[passed("a"),passed("b")]),{state:"declared-passed",missing:[],failed:[],inconsistent:[],evidenceVerified:false,releaseApproved:false});
});
test("incomplete and inconsistent task reports cannot pass",()=>{
 const p=plan([task("a"),task("b",["a"])]);
 const r=reviewHardWork(p,[passed("b")]);
 assert.equal(r.state,"incomplete");assert.deepEqual(r.missing,["a"]);assert.deepEqual(r.inconsistent,["b"]);
 assert.equal(reviewHardWork(p,[{id:"a",state:"failed"},passed("b")]).state,"incomplete");
 assert.throws(()=>reviewHardWork(p,[passed("a"),passed("a")]));
 assert.throws(()=>reviewHardWork(p,[{id:"a",state:"passed"}]));
});
