import test from "node:test";
import assert from "node:assert/strict";
import {classifyBrainTask,chooseBrainModels} from "../lib/klin-brain-routing.ts";
const models={general:"openai/gpt-5.4-mini",coding:"anthropic/claude-sonnet-5.5",analysis:"spacexai/grok-4.3",complex:"openai/gpt-5.4",review:"anthropic/claude-sonnet-5.5"};
test("routes ordinary chat, coding, analysis and complex planning",()=>{assert.equal(classifyBrainTask("Hello"),"general");assert.equal(classifyBrainTask("Debug my Python code"),"coding");assert.equal(classifyBrainTask("Compare the forecasts"),"analysis");assert.equal(classifyBrainTask("Design a system"),"complex");});
test("review is opt-in and fallback is bounded to approved general model",()=>{assert.equal(chooseBrainModels("Design a system",models).review,undefined);assert.deepEqual(chooseBrainModels("Design a system",models,true),{task:"complex",primary:models.complex,fallback:models.general,review:models.review});assert.equal(chooseBrainModels("Hello",models).fallback,undefined);assert.equal(chooseBrainModels("Debug code",{general:models.general}).primary,models.general);});
