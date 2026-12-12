import test from "node:test";
import assert from "node:assert/strict";
import {musicTimeline,musicVideoRequest} from "../lib/klin-music-video.ts";
import {PROVIDER_VOICES,validVoice,voiceModel} from "../lib/chat-preferences.ts";

test("explicit music video requests open the studio without catching ordinary questions",()=>{
 for(const input of ["Can you make me a music video, Clint?","Hey Klin, make a music video","Can I create a music-video with my photos?"]){
  assert.equal(musicVideoRequest(input),true,input);
 }
 for(const input of ["How can you make me a music video?","Make a video","I do not want a music video","What is a music video?"]){
  assert.equal(musicVideoRequest(input),false,input);
 }
});

test("visual cuts follow the same four-beat bars as the instrumental",()=>{
 assert.deepEqual(musicTimeline(0,120,3),{beat:0,scene:0});
 assert.deepEqual(musicTimeline(1.75,120,3),{beat:.5,scene:0});
 assert.deepEqual(musicTimeline(2,120,3),{beat:0,scene:1});
 assert.deepEqual(musicTimeline(6,120,3),{beat:0,scene:0});
 assert.equal(musicTimeline(10,120,0).scene,0);
});

test("eight distinct provider voice IDs route through a closed allowlist",()=>{
 assert.equal(PROVIDER_VOICES.length,8);
 assert.equal(new Set(PROVIDER_VOICES.map(({id})=>id)).size,8);
 for(const {id} of PROVIDER_VOICES)assert.equal(voiceModel(id),id);
 assert.equal(validVoice("device"),true);
 assert.equal(validVoice("anything?key=value"),false);
 assert.equal(voiceModel("anything?key=value"),"aura-2-thalia-en");
});
