import test from "node:test";import assert from "node:assert/strict";import {FACE_VARIANTS,faceExpression,callFacePose,HANDS,rockPaperScissors,faceCommand,cameraPan,cameraZoom,randomChoice} from "../lib/klin-face-call.ts";
import {isAnimationGalleryOwner} from "../lib/klin-animation-access.ts";
test("procedural rig has 2880 distinct bounded parameter combinations",()=>{assert.equal(FACE_VARIANTS,2880);const states=Array.from({length:FACE_VARIANTS},(_,i)=>JSON.stringify(faceExpression(i)));assert.equal(new Set(states).size,2880);assert.deepEqual(faceExpression(2880),faceExpression(0));assert.deepEqual(faceExpression(-1),faceExpression(2879))});
test("all nine rock paper scissors results are fair",()=>{for(const a of HANDS)for(const b of HANDS){const result=rockPaperScissors(a,b);assert.equal(result,a===b?"Tie":(HANDS.indexOf(a)-HANDS.indexOf(b)+3)%3===1?"You win":"Klin wins")}assert.equal(randomChoice(HANDS,()=>0),"Rock");assert.equal(randomChoice(HANDS,()=>.99),"Scissors")});
test("only explicit local commands change the virtual view",()=>{assert.equal(faceCommand("Please move your camera left!"),"left");assert.equal(faceCommand("play rock paper scissors"),"hands");assert.equal(faceCommand("find me in Miami"),null);assert.equal(faceCommand("open camera"),null);assert.equal(faceCommand("constructor"),null);assert.equal(cameraPan(25,10),25);assert.equal(cameraPan(-25,-10),-25);assert.equal(cameraZoom(1.5,.2),1.5);assert.equal(cameraZoom(.8,-.2),.8)});

import {gemCallLevel} from "../lib/klin-face-call.ts";
import {buildLocalHtml} from "../lib/klin-face-build.ts";
test("Gem warnings use actual balance and exempt free preview",()=>{assert.equal(gemCallLevel(.6,false),"empty");assert.equal(gemCallLevel(.7,false),"critical");assert.equal(gemCallLevel(5,false),"low");assert.equal(gemCallLevel(0,true),"normal");assert.equal(gemCallLevel(null,false),"normal")});
test("local builder assembles actual safe HTML and runnable fixed game/app scripts",()=>{assert.ok(!buildLocalHtml("game","Test","Hello","blue",1).includes('id="target"'));assert.ok(buildLocalHtml("game","Test","Hello","blue",3).includes('score=0'));assert.ok(buildLocalHtml("app","Test","Hello","green",3).includes('addEventListener'));assert.ok(buildLocalHtml("website","<script>alert(1)</script>","Hello","purple",3).includes('&lt;script&gt;'));assert.equal(faceCommand("Klin, build a game"),"build-game")});

test("spoken robot motion is explicit and never opens camera",()=>{for(const [request,expected] of [["Klinie, walk around","walk"],["please use your rocket boosters","glide"],["float","glide"],["dance","dance"],["stand still","stop"]])assert.equal(faceCommand(request),expected);for(const request of ["how do rockets fly","tell me how to dance","turn on my camera"])assert.equal(faceCommand(request),null)});
test("live call expressions follow conversational cues",()=>{
 const neutral=callFacePose("neutral");
 assert.equal(callFacePose("unknown"),neutral);
 assert.deepEqual(faceExpression(neutral),{eyes:0,brows:0,mouth:2,gaze:0});
 assert.notEqual(callFacePose("neutral",true),neutral);
 assert.equal(callFacePose("angry",true),callFacePose("angry"));
});
test("animation gallery requires the verified preview owner",()=>{
 const owner={id:"11111111-1111-4111-8111-111111111111",email_confirmed_at:"2026-12-11"};
 const env={VERCEL_ENV:"preview",KLIN_ANIMATION_OWNER_USER_ID:owner.id};
 assert.equal(isAnimationGalleryOwner(owner,env),true);
 assert.equal(isAnimationGalleryOwner({...owner,id:"other"},env),false);
 assert.equal(isAnimationGalleryOwner({...owner,email_confirmed_at:undefined},env),false);
 assert.equal(isAnimationGalleryOwner(null,env),false);
 assert.equal(isAnimationGalleryOwner(owner,{...env,VERCEL_ENV:"production"}),false);
});
