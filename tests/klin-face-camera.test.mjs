import assert from "node:assert/strict";
import test from "node:test";
import {cityProjection,easeFaceLens,faceLensTarget} from "../lib/klin-face-camera.ts";

test("the handheld lens follows its carrier and can frame the route ahead",()=>{
 const stationary={position:2,pan:0,zoom:1};
 const selfie=faceLensTarget("selfie",24,1,stationary,0,1);
 const [selfieX]=cityProjection(selfie,390,422).project([24,0,2]);
 assert.equal(selfie.position,24);
 assert.equal(selfieX,390*.49);
 const forward=faceLensTarget("surroundings",24,1,stationary,0,1);
 assert.equal(forward.position,27.6);
 assert(cityProjection(forward,390,422).project([24,0,2])[0]<selfieX);
 assert.equal(faceLensTarget("surroundings",24,-1,stationary,0,1).position,20.4);
});

test("a placed lens stays in world space while Klinie moves across its frame",()=>{
 const stationary={position:8,pan:4,zoom:1};
 const attached=faceLensTarget("stationary",10,1,stationary,20,1.5);
 assert.deepEqual(attached,stationary);
 assert.deepEqual(faceLensTarget("stationary",14,1,stationary,-12,.9),stationary);
 const {project}=cityProjection(stationary,390,422);
 assert(project([14,0,2])[0]>project([10,0,2])[0]);
});

test("camera transitions converge without overshooting after an interrupted frame",()=>{
 let lens={position:0,pan:0,zoom:1};
 const target={position:6,pan:-20,zoom:.88};
 for(let i=0;i<120;i++){
  const next=easeFaceLens(lens,target,i===5?2:.035);
  assert(next.position>=lens.position&&next.position<=target.position);
  assert(next.pan<=lens.pan&&next.pan>=target.pan);
  assert(next.zoom<=lens.zoom&&next.zoom>=target.zoom);
  lens=next;
 }
 assert.deepEqual(lens,target);
});
