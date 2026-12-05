import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {qaRoute,QA_TOOLS,QA_BRAIN_LABEL} from "../qa/tool-routing.mjs";
test("all 50 rotating roles get high-effort specialist profiles without implying live AI execution",async()=>{
 const roles=JSON.parse(await readFile(new URL("../qa/accounts.json",import.meta.url),"utf8"));
 assert.equal(roles.length,50);
 for(const role of roles){const r=qaRoute(role);assert.equal(r.brainLabel,QA_BRAIN_LABEL);assert.equal(r.reasoningEffort,"high");assert.equal(r.actualEngine,"playwright");assert.equal(r.aiAgentActive,false);assert.equal(r.providerCallsEnabled,false);assert.ok(r.plannedTools.every(t=>Object.hasOwn(QA_TOOLS,t)))}
});
test("media, games, voice and app builders route to appropriate tools",()=>{
 for(const [feature,tool] of [["Image generation","canva"],["Video generation","gemini"],["Playground","unity"],["Voice call","deepgram"],["Business builder","github"],["Checkout sandbox","stripe"]])assert.ok(qaRoute({feature}).plannedTools.includes(tool));
});
