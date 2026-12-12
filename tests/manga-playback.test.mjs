import test from "node:test";import assert from "node:assert/strict";
import {mangaVoiceStyle,mangaPageDelay} from "../lib/manga-voice.ts";
import {blueDemonReadLines} from "../lib/blue-demon-dialogue.ts";
test("character profiles differ and emotion modifies delivery",()=>{assert.notEqual(mangaVoiceStyle("blue","neutral").pitch,mangaVoiceStyle("kaito","neutral").pitch);assert.notEqual(mangaVoiceStyle("tokuko","angry").rate,mangaVoiceStyle("tokuko","cold").rate);assert.equal(mangaPageDelay(8),8000);assert.equal(mangaPageDelay(100),60000);});
test("dialogue splits mixed speakers, preserves silence and supports both languages",()=>{assert.deepEqual(blueDemonReadLines(1,15,"en-US").map(x=>x.speaker),["kaito","customer"]);assert.equal(blueDemonReadLines(3,14,"ja").length,0);assert.equal(blueDemonReadLines(5,19,"en-US")[0].text,"Fix.");assert.match(blueDemonReadLines(5,19,"ja")[0].text,/フィックス/);});
