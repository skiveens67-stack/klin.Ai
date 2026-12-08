// Reproducible bounded CPU training bundle, using only the reviewed in-repo corpus.
import {createHash} from "node:crypto";
import {prepareCorpus,trainLanguage,evaluateLanguage,LANGUAGE_CORPUS,generateLanguage} from "./klin-language-training.mjs";
import {trainIntent,predictIntent,trainTokenizer,tokenize,SYNTHETIC_TRAINING,SYNTHETIC_HELDOUT} from "./klin-neural-foundation.mjs";
const digest=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const finite=(x)=>typeof x==="number"&&Number.isFinite(x)&&Math.abs(x)<=100;
const vector=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(finite);
const matrix=(x,m,n)=>Array.isArray(x)&&x.length===m&&x.every(r=>vector(r,n));
export function buildTrainingCheckpoint(){
 const {train,holdout,manifest}=prepareCorpus(LANGUAGE_CORPUS);
 const language=trainLanguage(train),intent=trainIntent(SYNTHETIC_TRAINING);
 const merges=trainTokenizer(SYNTHETIC_TRAINING.map(x=>x.text));
 const evaluation=evaluateLanguage(language.model,holdout);
 const classification=SYNTHETIC_HELDOUT.map(r=>({expected:r.label,actual:predictIntent(intent.model,r.text).label}));
 const passed=classification.filter(x=>x.expected===x.actual).length;
 const payload={schema:1,kind:"klin-cpu-training",corpusSha256:digest({language:LANGUAGE_CORPUS,intent:SYNTHETIC_TRAINING,holdout:SYNTHETIC_HELDOUT}),manifest,language:language.model,intent:intent.model,merges,metrics:{languageParameters:language.parameters,intentParameters:intent.parameters,languageInitialLoss:language.initialLoss,languageFinalLoss:language.finalLoss,holdout:evaluation,intentPassed:passed,intentTotal:classification.length},generalLanguageQualityVerified:false};
 return {payload,sha256:digest(payload)};
}
export function validateTrainingCheckpoint(bundle){
 if(!bundle||typeof bundle!=="object"||typeof bundle.sha256!=="string"||!/^[a-f0-9]{64}$/.test(bundle.sha256))throw Error("Invalid checkpoint");
 const p=bundle.payload;
 if(!p||p.schema!==1||p.kind!=="klin-cpu-training"||p.generalLanguageQualityVerified!==false||p.manifest?.customerData!==false||p.manifest?.originalSyntheticOnly!==true||p.corpusSha256!==digest({language:LANGUAGE_CORPUS,intent:SYNTHETIC_TRAINING,holdout:SYNTHETIC_HELDOUT}))throw Error("Unsupported checkpoint");
 const l=p.language,i=p.intent;
 if(!l||!Array.isArray(l.tokens)||l.tokens.length<3||l.tokens.length>98||l.tokens[0]!=="<start>"||l.tokens[1]!=="<end>"||l.tokens.slice(2).some(t=>typeof t!=="string"||Array.from(t).length!==1)||new Set(l.tokens).size!==l.tokens.length||!matrix(l.w,l.tokens.length,l.tokens.length))throw Error("Invalid language weights");
 if(!i||JSON.stringify(i.labels)!==JSON.stringify(["greeting","math","memory","coding"])||!Array.isArray(i.vocab)||i.vocab.length<1||i.vocab.length>128||i.vocab.some(v=>typeof v!=="string"||v.length>300)||new Set(i.vocab).size!==i.vocab.length||!matrix(i.w1,12,i.vocab.length)||!vector(i.b1,12)||!matrix(i.w2,4,12)||!vector(i.b2,4))throw Error("Invalid intent weights");
 tokenize("checkpoint validation",p.merges);
 if(digest(p)!==bundle.sha256)throw Error("Checkpoint integrity mismatch");
 // A checksum detects damage, not trusted provenance or production safety.
 return p;
}
export function classifyWithCheckpoint(bundle,text){
 const p=validateTrainingCheckpoint(bundle);
 return predictIntent(p.intent,text);
}
export function generateWithCheckpoint(bundle,prefix,limit,seed){
 const p=validateTrainingCheckpoint(bundle);
 return generateLanguage(p.language,prefix,limit,seed);
}
