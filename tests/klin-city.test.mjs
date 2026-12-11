import test from "node:test";
import assert from "node:assert/strict";
import {CITY_LOTS,CITY_DESTINATIONS,cityLot,advanceCity,doorAmount,cityName,cityTargetFor,callBoundary,faceWorldStorageKey,parseFaceWorldSnapshot} from "../lib/klin-city.ts";
test("2,048 unique procedural lots have distinct IDs and locations",()=>{assert.equal(CITY_LOTS,2048);const lots=Array.from({length:CITY_LOTS},(_,i)=>cityLot(i));assert.equal(new Set(lots.map(l=>l.x)).size,CITY_LOTS);assert.equal(new Set(lots.map(l=>l.id)).size,CITY_LOTS);assert.equal(cityLot(-1).id,0);assert.equal(cityLot(99999).id,2047)});
test("walking uses bounded steps without overshoot and opens door along route",()=>{let p=0,opened=false;for(let i=0;i<500&&p<CITY_DESTINATIONS.park;i++){const next=advanceCity(p,CITY_DESTINATIONS.park,.1);assert.ok(next>=p&&next-p<=.400001);if(doorAmount(next,CITY_DESTINATIONS.park)>.8)opened=true;p=next;}assert.equal(p,CITY_DESTINATIONS.park);assert.ok(opened);assert.equal(advanceCity(p,0,.1),p-.4);assert.equal(cityName(CITY_DESTINATIONS.work),"Klin's workplace");assert.equal(cityName(CITY_DESTINATIONS.park),"City park");assert.equal(doorAmount(6,6),1);assert.equal(doorAmount(12,42),0)});
test("local commands are explicit; ordinary disagreement and help requests never end calls",()=>{assert.equal(cityTargetFor("Klinie, please go to the park!"),"park");assert.equal(cityTargetFor("go to work"),"work");assert.equal(cityTargetFor("what is a park"),null);for(const x of ["I disagree","this looks bad","I need help","someone threatened me","I am angry"])assert.equal(callBoundary(x),false);assert.equal(callBoundary("I will hurt you"),true);assert.equal(callBoundary("you are a worthless robot"),true)});
test("city resume keys are scoped to valid accounts and restore only bounded world state",()=>{
 const first="11111111-1111-4111-8111-111111111111",second="22222222-2222-4222-8222-222222222222";
 assert.notEqual(faceWorldStorageKey(first),faceWorldStorageKey(second));
 assert.equal(faceWorldStorageKey(undefined),null);
 assert.equal(faceWorldStorageKey("klin-wardrobe-preview"),null);
 const snapshot={position:11.5,target:CITY_DESTINATIONS.park,outfit:"college",autoOutfit:false,routineEnabled:false};
 assert.deepEqual(parseFaceWorldSnapshot(JSON.stringify({...snapshot,paymentToken:"unused"})),snapshot);
 for(const invalid of [{...snapshot,position:Infinity},{...snapshot,outfit:"unknown"},{...snapshot,target:1e9},{...snapshot,routineEnabled:"false"}]){
  assert.equal(parseFaceWorldSnapshot(JSON.stringify(invalid)),null);
 }
});
