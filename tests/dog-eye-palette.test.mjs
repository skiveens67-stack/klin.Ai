import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
test("dog eye palette stays cyan through mood changes",()=>{const s=readFileSync(new URL("../components/companion/CompanionMesh.tsx",import.meta.url),"utf8");assert.ok(s.includes("H(side*5.5,25,16.8),[2.7,3.8*blink,1.1],cyan,"));assert.ok(s.includes("const blink=sleep?"));});
