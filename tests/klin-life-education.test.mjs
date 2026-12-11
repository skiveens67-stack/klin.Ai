import test from "node:test";import assert from "node:assert/strict";
import {CITY_PEOPLE,CITY_ROBOT_DESIGNS,cityRoutine,cityDaylight,cityTargetFor,cityName,CITY_DESTINATIONS,dailyOutfit,residentTarget} from "../lib/klin-city.ts";
import {EDU_SCENES,EDU_TOPICS,EDU_PLANS,LESSONS,educationScene,customEducationScene} from "../lib/klin-education.ts";
test("college is the only school and named residents have bounded schedules",()=>{assert.equal(cityTargetFor("go to school"),"college");assert.equal(cityTargetFor("meet Lily"),"college");assert.equal(cityName(CITY_DESTINATIONS.college),"Klin College");assert.equal(cityRoutine(9,1).destination,"college");assert.equal(cityRoutine(9,6).destination,"park");assert.equal(cityRoutine(23,2).destination,"bedroom");assert.equal(new Set(CITY_PEOPLE.map(x=>x.id)).size,10);assert.equal(residentTarget(CITY_PEOPLE.find(x=>x.id==="lily"),10),132)});
test("time zones are derived from device local hour and wardrobe follows activities",()=>{assert.equal(cityDaylight(0),"night");assert.equal(cityDaylight(6),"sunrise");assert.equal(cityDaylight(9),"morning");assert.equal(cityDaylight(14),"afternoon");assert.equal(cityDaylight(18),"sunset");assert.equal(cityDaylight(20),"evening");assert.equal(dailyOutfit(23,"bedroom"),"pajamas");assert.equal(dailyOutfit(9,"college"),"college")});
test("residents have separate homes and silhouettes and follow their own hours",()=>{
 for(const id of ["mom","dad","milo","nora"]){
  const person=CITY_PEOPLE.find(person=>person.id===id);
  assert.equal(cityName(residentTarget(person,23)),"Family home");
 }
 const lily=CITY_PEOPLE.find(person=>person.id==="lily");
 assert.equal(cityName(lily.home),"Lily’s residence");
 assert.equal(cityTargetFor("visit your family"),"family");
 assert.equal(residentTarget(lily,10,6),lily.home);
 assert.equal(residentTarget(lily,14,6),CITY_DESTINATIONS.cafe);
 assert.equal(cityRoutine(19,3).destination,"family");
 assert.equal(cityRoutine(19,2).destination,"home");
 const silhouettes=CITY_PEOPLE.map(({id})=>{
  const {headWidth,headHeight,bodyWidth,antenna}=CITY_ROBOT_DESIGNS[id];
  return JSON.stringify([headWidth,headHeight,bodyWidth,antenna]);
 });
 assert.equal(new Set(silhouettes).size,CITY_PEOPLE.length);
});
test("educational scene parameters are distinct, plans increase time, and custom choices stay on topic",()=>{assert.equal(EDU_SCENES,2160);const variants=new Set(Array.from({length:EDU_SCENES},(_,i)=>{const s=educationScene(i);return JSON.stringify([s.topic,s.terrain,s.lighting,s.view])}));assert.equal(variants.size,2160);assert.equal(EDU_TOPICS.length,12);for(const t of EDU_TOPICS){assert.ok(LESSONS[t].answers[LESSONS[t].correct]);assert.equal(customEducationScene(t,"Sunset").topic,t)}assert.ok(EDU_PLANS[2].minutes>EDU_PLANS[1].minutes&&EDU_PLANS[1].minutes>EDU_PLANS[0].minutes)});
