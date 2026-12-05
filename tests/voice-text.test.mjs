import test from "node:test";
import assert from "node:assert/strict";
import {voicePlainText} from "../lib/klin-voice-text.ts";
test("voice strips internal emoji notation without losing normal text",()=>{assert.equal(voicePlainText("Ready! :klin_spark: :klin_shield: Let's go. :klin_rocket:"),"Ready! Let's go.");assert.equal(voicePlainText("Hi :klinmy_smile_abcdef_bounce_my-emoji: there"),"Hi there");assert.equal(voicePlainText("Normal :smile: text"),"Normal :smile: text");assert.equal(voicePlainText(":klin_robot:"),"");});
