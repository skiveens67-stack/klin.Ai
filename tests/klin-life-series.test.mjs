import test from "node:test";import assert from "node:assert/strict";
import {EPISODES,ALL_EPISODES,MONTHLY_SEASONS,canPublishScheduled,validMonthlyBatch,canPlayPreview,previewScenes,isPublished,monthKey} from "../lib/klin-life.ts";
test("eight unique episodes and safe educational variants",()=>{assert.equal(validMonthlyBatch(EPISODES),true);assert.equal(EPISODES.filter(e=>e.rating==="18+").length,2);for(const e of EPISODES){assert.ok(previewScenes(e,"educational").length);assert.ok(!/\bdamn\b|\bfuck\b/i.test(e.educational.join(" ")));}});
test("adult playback fails closed; education remains accessible",()=>{for(const e of EPISODES.filter(e=>e.rating==="18+")){assert.equal(canPlayPreview(e,"regular"),false);assert.deepEqual(previewScenes(e,"regular"),[]);assert.equal(canPlayPreview(e,"educational"),true);}});
test("no automatic publication; UTC date boundaries",()=>{const now=new Date("2027-02-01T00:00:00Z");assert.equal(monthKey(now),"2027-02");assert.equal(isPublished(null,now),false);assert.equal(isPublished("invalid",now),false);assert.equal(isPublished("2027-02-02T00:00:00Z",now),false);assert.equal(isPublished("2027-02-01T00:00:00Z",now),true);});

test("three future batches, 24 unique episodes, staggered dates and no automatic release",()=>{
 assert.equal(MONTHLY_SEASONS.length,3);assert.equal(ALL_EPISODES.length,32);assert.equal(new Set(ALL_EPISODES.map(e=>e.id)).size,32);
 for(const season of MONTHLY_SEASONS){assert.ok(validMonthlyBatch(season.episodes));assert.equal(season.episodes.filter(e=>e.rating==="18+").length,2);assert.equal(new Set(season.episodes.map(e=>e.plannedReleaseAt)).size,8);
 for(const e of season.episodes){assert.equal(e.plannedReleaseAt.slice(0,7),season.month);assert.equal(canPublishScheduled(e,new Date("2030-01-01")),false);assert.ok(previewScenes(e,"educational").length>=6);assert.ok(!/\b(damn|crap|fuck|shit)\b/i.test(e.educational.join(" ")));if(e.rating==="18+")assert.deepEqual(previewScenes(e,"regular"),[]);else assert.ok(previewScenes(e,"regular").length>=7);}
 assert.deepEqual(season.episodes.map(e=>e.plannedReleaseAt),season.episodes.map(e=>e.plannedReleaseAt).sort());
 }
});

test("strong language is limited to older regular previews and absent from educational editions",()=>{
 const strong=/\b(?:fuck|shit|bitch|asshole|bastard)\b/i;
 const profanity=/\b(?:fuck|shit|bitch|asshole|bastard|damn|crap|hell)\b/i;
 for(const e of ALL_EPISODES){assert.ok(!profanity.test(e.educational.join(" ")));if(strong.test(e.regular.join(" ")))assert.equal(e.rating,"16+");}
 for(const word of ["fuck","shit","bitch","asshole","bastard"])assert.ok(ALL_EPISODES.some(e=>e.regular.some(line=>new RegExp("\\b"+word+"\\b","i").test(line))));
});
