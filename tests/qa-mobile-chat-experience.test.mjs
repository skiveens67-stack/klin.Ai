import test from "node:test";import assert from "node:assert/strict";import {replyReaction,draftParts,composeDraft,atLatest,resizeFollowAction} from "../lib/klin-chat-experience.ts";
test("custom emojis remain serialized while plain composer text has no shortcodes",()=>{const parts=draftParts("Hi :klin_shock: :klin_sad:");assert.equal(parts.tokens.length,2);assert.equal(parts.text.trim(),"Hi");assert.equal(composeDraft("Hi",parts.tokens),"Hi :klin_shock: :klin_sad:");assert.equal(draftParts(":klin_shock:").text,"");assert.equal(draftParts("hello ").text,"hello ");});
test("reaction classification covers anger, joy, care, sadness and surprise",()=>{for(const [input,want] of [["I am mad","angry"],["I am happy","joy"],["I feel unsafe","safe"],["I feel sad","sad"],[":klin_shock:","surprise"],["I won","proud"]])assert.equal(replyReaction(input,""),want);});
test("new messages and keyboard resizing can move the reader away from latest",()=>{assert.equal(atLatest(1000,700,300),true);assert.equal(atLatest(1200,700,300),false);assert.equal(atLatest(1000,700,100),false);assert.equal(atLatest(1200,1100,100),true);});

test("keyboard resize restores following only at the latest position or when already following",()=>{
 assert.equal(resizeFollowAction(1000,700,300,false,false),"resume");
 assert.equal(resizeFollowAction(1200,700,300,false,false),"hold");
 assert.equal(resizeFollowAction(1200,700,300,true,false),"follow");
 assert.equal(resizeFollowAction(1000,700,300,false,true),"hold");
 assert.equal(resizeFollowAction(1200,700,300,true,true),"hold");
 assert.equal(resizeFollowAction(1000,700,0,true,false),"hold");
 assert.equal(resizeFollowAction(NaN,700,300,true,false),"hold");
});
