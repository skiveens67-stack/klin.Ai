import test from "node:test";
import assert from "node:assert/strict";
import {musicTimeline,musicVideoTimingValid,soundtrackWav} from "../lib/klin-music-video.ts";
import {musicVideoRequest,musicVideoPreset} from "../lib/klin-music-request.ts";
import {PROVIDER_VOICES,validVoice,voiceModel} from "../lib/chat-preferences.ts";

test("explicit music video requests open the studio without catching ordinary questions",()=>{
 for(const input of ["Can you make me a music video, Clint?","Hey Klin, make a music video","Can I create a music-video with my photos?","Can u make a video of me dancing in an alien arcade and make a song for it?","Could you help me create a music video with pictures of me?","I want a music video about an astronaut","I have a clip of me dancing. Turn it into a music video.","Turn my photos into a video with my vocals","Make a reel of me dancing"]){
  assert.equal(musicVideoRequest(input),true,input);
 }
 for(const input of ["How can you make me a music video?","Make a video","I do not want a music video","What is a music video?","Make a storyboard for a music video","Make a thumbnail for my music video","Generate an image of a music video set","Make an image of a girl dancing","Give me ideas for a music video","I have some clips. What is a music video?"]){
  assert.equal(musicVideoRequest(input),false,input);
 }
});

test("visual cuts follow the same four-beat bars as the instrumental",()=>{
 assert.deepEqual(musicTimeline(0,120,3),{beat:0,scene:0});
 assert.deepEqual(musicTimeline(1.75,120,3),{beat:.5,scene:0});
 assert.deepEqual(musicTimeline(2,120,3),{beat:0,scene:1});
 assert.deepEqual(musicTimeline(6,120,3),{beat:0,scene:0});
 assert.equal(musicTimeline(10,120,0).scene,0);
 const scenes=Array.from({length:32},(_,index)=>musicTimeline(index/4,80,9,8).scene);
 assert.deepEqual([...new Set(scenes)],[0,1,2,3,4,5,6,7,8]);
 assert.equal(musicVideoPreset("a music video about an astronaut in a neon arcade"),"electronic");
 assert.equal(musicVideoPreset("make a chill dance video"),"lofi");
});

test("downloadable stereo WAV has interleaved PCM and a valid declared length",async()=>{
 const track={numberOfChannels:2,length:2,sampleRate:44100,getChannelData(i){return new Float32Array(i?[1,.5]:[-1,-.5]);}};
 const wav=soundtrackWav(track);
 const data=await wav.arrayBuffer(),view=new DataView(data);
 assert.equal(wav.type,"audio/wav");
 assert.equal(Buffer.from(data,0,4).toString("ascii"),"RIFF");
 assert.equal(Buffer.from(data,8,4).toString("ascii"),"WAVE");
 assert.equal(view.getUint16(22,true),2);
 assert.equal(view.getUint32(24,true),44100);
 assert.equal(view.getUint32(40,true),8);
 assert.deepEqual([44,46,48,50].map(offset=>view.getInt16(offset,true)),[-32768,32767,-16384,16384]);
});

test("an eight-second soundtrack cannot be marked ready with a stretched ten-second capture",()=>{
 assert.equal(musicVideoTimingValid(8,8.1),true);
 assert.equal(musicVideoTimingValid(8,10.48),false);
 assert.equal(musicVideoTimingValid(20,21.5),false);
});

test("eight distinct provider voice IDs route through a closed allowlist",()=>{
 assert.equal(PROVIDER_VOICES.length,8);
 assert.equal(new Set(PROVIDER_VOICES.map(({id})=>id)).size,8);
 for(const {id} of PROVIDER_VOICES)assert.equal(voiceModel(id),id);
 assert.equal(validVoice("device"),true);
 assert.equal(validVoice("anything?key=value"),false);
 assert.equal(voiceModel("anything?key=value"),"aura-2-thalia-en");
});
