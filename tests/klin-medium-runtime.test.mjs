import test from "node:test";
import assert from "node:assert/strict";
import {prepareCorpus,trainLanguage,generateLanguage,evaluateLanguage,LANGUAGE_CORPUS} from "../experiments/klin-language-training.mjs";
import {renderKlino,klinoFramePpm} from "../experiments/klino-volume.mjs";
import {runMediumPrototype} from "../experiments/klin-medium-runtime.mjs";
import {LOCAL_V_MODES} from "../lib/klin-local-v-series.ts";
test("language training improves loss on separate synthetic holdout",()=>{
 const {train,holdout}=prepareCorpus(LANGUAGE_CORPUS),fit=trainLanguage(train),base=trainLanguage(train,1);
 assert.ok(fit.finalLoss<fit.initialLoss);
 assert.ok(evaluateLanguage(fit.model,holdout).meanLoss<evaluateLanguage(base.model,holdout).meanLoss);
 assert.equal(generateLanguage(fit.model,"the ",32,19).state,"generated");
 assert.deepEqual(generateLanguage(fit.model,"the ",32,19),generateLanguage(fit.model,"the ",32,19));
 assert.equal(generateLanguage(fit.model,"🐇").state,"unknown-prefix");
 assert.throws(()=>prepareCorpus([...LANGUAGE_CORPUS,{...LANGUAGE_CORPUS[0],id:"synthetic-99",split:"holdout"}]));
});
test("Klino creates reproducible RGB frame stacks and PPM bytes",()=>{
 const input={synthetic:true,scene:"orb",frames:12,size:48,seed:7};
 const a=renderKlino(input),b=renderKlino(input);
 assert.deepEqual(a.pixels,b.pixels);
 assert.equal(a.pixels.length,48*48*3*12);
 assert.ok(a.finalMse<a.initialMse);
 assert.equal(a.learnedDiffusion,false);
 assert.equal(klinoFramePpm(a,0).length,6925);
 assert.notDeepEqual(klinoFramePpm(a,0),klinoFramePpm(a,3));
 assert.throws(()=>renderKlino({...input,frames:25}));
});
test("all 21 modes share offline logic and Klino, without fabricating model answers",async()=>{
 for(const mode of LOCAL_V_MODES){
  const math=await runMediumPrototype({synthetic:true,mode,prompt:"calculate: (2+3)*4"});
  assert.equal(math.text,"20");assert.equal(math.modelCalls,0);
  const art=await runMediumPrototype({synthetic:true,mode,prompt:"klino image: wave"});
  assert.equal(art.state,"artifact");assert.equal(art.artifact.frames,1);
  const unknown=await runMediumPrototype({synthetic:true,mode,prompt:"Write an original detailed novel"});
  assert.equal(unknown.state,"model-required");assert.equal(unknown.modelCalls,0);
 }
 assert.equal(LOCAL_V_MODES.length,21);
});
