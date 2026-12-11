import test from "node:test";
import assert from "node:assert/strict";
import {MOTION_COUNT,MOTION_FAMILIES,motionIndex,robotMotionClip} from "../lib/klin-motion-library.ts";
test("motion library contains 2,200 unique parameter combinations across 22 families",()=>{
 assert.equal(MOTION_COUNT,2200);
 const combos=new Set();
 for(let i=0;i<MOTION_COUNT;i++){
 const c=robotMotionClip(i);assert.equal(c.id,i);assert.ok(MOTION_FAMILIES.includes(c.family));assert.equal(motionIndex(c.family,i%100),i);combos.add(JSON.stringify([c.family,c.pace,c.reach,c.style,c.phase]));
 }
 assert.equal(combos.size,2200);
});
test("invalid motion selections are bounded",()=>{assert.equal(robotMotionClip(-1).id,0);assert.equal(robotMotionClip(99999).id,2199);assert.equal(robotMotionClip(NaN).id,0);assert.equal(motionIndex("walk",-1),199);assert.equal(motionIndex("walk",NaN),100);});
