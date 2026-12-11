import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";import {KLIN_SOUNDS,soundSamples,soundWav} from "../lib/klin-sound-wave.ts";
test("rocket sound is bounded, non-silent and a valid local WAV",()=>{assert.ok(KLIN_SOUNDS.includes("rocket"));const sample=soundSamples("rocket");assert.ok(sample.some(v=>Math.abs(v)>.05));assert.ok(sample.every(v=>Number.isFinite(v)&&Math.abs(v)<=.9));assert.equal(Buffer.from(soundWav("rocket")).subarray(0,4).toString(),"RIFF")});
test("drawing uses the shared mesh's foot-mounted thrusters and brush anchor",()=>{
 const drawing=readFileSync(new URL("../components/chat/ChatCreation.tsx",import.meta.url),"utf8");
 const mesh=readFileSync(new URL("../components/companion/CompanionMesh.tsx",import.meta.url),"utf8");
 assert.match(drawing,/ArtistRobot paused=\{paused\} tools="brush"/);
 assert.match(drawing,/scene\.dataset\.boost/);
 assert.match(drawing,/Hovering with rocket boosters/);
 assert.match(mesh,/if\(flying\)\{m\.ellipsoid\(add\(foot,\[0,-7,1\]\)/);
 assert.match(mesh,/m\.anchors\["brush-tip"\]=tip/);
 assert.doesNotMatch(drawing,/drawArtistLadder|beginLadder|ladderEvent|ladderAnchor|function RobotSolid/);
});
