// Original synthetic character-level neural bigram experiment. Not a general-purpose LLM.
export function prepareCorpus(records){
 if(!Array.isArray(records)||records.length<8||records.length>128)throw Error("Corpus size");
 const seen=new Set(),ids=new Set(),train=[],holdout=[];
 for(const r of records){
  if(!r||typeof r.id!=="string"||!/^synthetic-[0-9]{1,4}$/.test(r.id)||ids.has(r.id)||r.origin!=="original-synthetic"||r.approved!==true||typeof r.text!=="string"||!r.text.trim()||r.text.length>256||!["train","holdout"].includes(r.split))throw Error("Unapproved record");
  const key=r.text.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
  if(seen.has(key))throw Error("Duplicate across corpus");seen.add(key);ids.add(r.id);
  (r.split==="train"?train:holdout).push(r.text);
 }
 if(train.length<4||holdout.length<2)throw Error("Missing split");
 return {train,holdout,manifest:{originalSyntheticOnly:true,train:train.length,holdout:holdout.length,customerData:false}};
}

export function trainLanguage(records,epochs=35){
 if(!Array.isArray(records)||records.length<4||records.length>128||!Number.isInteger(epochs)||epochs<1||epochs>100||records.some(r=>typeof r!=="string"||!r.trim()||r.length>256))throw Error("Invalid synthetic corpus");
 const vocab=[...new Set(records.flatMap(r=>Array.from(r)))].sort();
 if(vocab.length>96)throw Error("Vocabulary limit");
 const tokens=["<start>","<end>",...vocab],n=tokens.length,ids=new Map(tokens.map((t,i)=>[t,i]));
 const sequences=records.map(r=>[0,...Array.from(r,c=>ids.get(c)),1]);
 // Train a neural next-character model: one-hot token input, learned
 // logits and softmax; a deliberately tiny bigram model, not a transformer.
 const w=Array.from({length:n},()=>Array(n).fill(0));
 const probs=i=>{const max=Math.max(...w[i]),e=w[i].map(v=>Math.exp(v-max)),s=e.reduce((a,b)=>a+b,0);return e.map(v=>v/s);};
 function loss(){let total=0,count=0;for(const seq of sequences)for(let i=1;i<seq.length;i++){total-=Math.log(Math.max(1e-12,probs(seq[i-1])[seq[i]]));count++;}return total/count;}
 const initialLoss=loss();
 for(let epoch=0;epoch<epochs;epoch++)for(const seq of sequences)for(let i=1;i<seq.length;i++){
  const row=w[seq[i-1]],p=probs(seq[i-1]),y=seq[i];
  for(let j=0;j<n;j++)row[j]+=.15*(Number(j===y)-p[j]);
 }
 return {model:{tokens,w},initialLoss,finalLoss:loss(),parameters:n*n};
}

export function generateLanguage(model,prefix="",maxNew=60,seed=123){
 if(typeof prefix!=="string"||prefix.length>120||!Number.isInteger(maxNew)||maxNew<1||maxNew>120||!Number.isSafeInteger(seed))throw Error("Invalid generation request");
 if(!model||!Array.isArray(model.tokens)||model.tokens.length<3||model.tokens.length>98||!Array.isArray(model.w)||model.w.length!==model.tokens.length||model.w.some(r=>!Array.isArray(r)||r.length!==model.tokens.length||r.some(x=>!Number.isFinite(x)||Math.abs(x)>100)))throw Error("Invalid checkpoint");
 const ids=new Map(model.tokens.map((t,i)=>[t,i]));
 if(Array.from(prefix).some(c=>!ids.has(c)))return {state:"unknown-prefix",text:""};
 let current=prefix?ids.get(Array.from(prefix).at(-1)):0,text=prefix;
 for(let i=0;i<maxNew;i++){
  const logits=model.w[current],max=Math.max(...logits.slice(1)),p=logits.slice(1).map(v=>Math.exp(v-max));
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  let draw=seed/4294967296*p.reduce((a,b)=>a+b,0),next=1;
  for(let j=0;j<p.length;j++){draw-=p[j];if(draw<=0){next=j+1;break;}}
  if(next===1)return {state:"generated",text};
  text+=model.tokens[next];current=next;
 }
 return {state:"generated",text};
}

export function evaluateLanguage(model,holdout){
 const ids=new Map(model.tokens.map((t,i)=>[t,i]));let loss=0,count=0,unknown=0;
 for(const text of holdout){
  const seq=[0,...Array.from(text,c=>ids.get(c)),1];
  for(let j=1;j<seq.length;j++){
   if(seq[j]===undefined||seq[j-1]===undefined){unknown++;continue;}
   const logits=model.w[seq[j-1]],max=Math.max(...logits),den=logits.reduce((s,v)=>s+Math.exp(v-max),0);
   loss+=max+Math.log(den)-logits[seq[j]];count++;
  }
 }
 return {evaluatedTransitions:count,unknownTransitions:unknown,meanLoss:count?loss/count:null,perplexity:count?Math.exp(loss/count):null,generalLanguageQualityVerified:false};
}
export const LANGUAGE_CORPUS=[
  {
    "id": "synthetic-1",
    "text": "the red fox runs",
    "origin": "original-synthetic",
    "approved": true,
    "split": "train"
  },
  {
    "id": "synthetic-2",
    "text": "the blue bird flies",
    "origin": "original-synthetic",
    "approved": true,
    "split": "train"
  },
  {
    "id": "synthetic-3",
    "text": "the green frog hops",
    "origin": "original-synthetic",
    "approved": true,
    "split": "train"
  },
  {
    "id": "synthetic-4",
    "text": "the small cat sleeps",
    "origin": "original-synthetic",
    "approved": true,
    "split": "train"
  },
  {
    "id": "synthetic-5",
    "text": "the red bird sings",
    "origin": "original-synthetic",
    "approved": true,
    "split": "train"
  },
  {
    "id": "synthetic-6",
    "text": "the blue fox rests",
    "origin": "original-synthetic",
    "approved": true,
    "split": "train"
  },
  {
    "id": "synthetic-7",
    "text": "the green leaf falls",
    "origin": "original-synthetic",
    "approved": true,
    "split": "train"
  },
  {
    "id": "synthetic-8",
    "text": "the small dog runs",
    "origin": "original-synthetic",
    "approved": true,
    "split": "train"
  },
  {
    "id": "synthetic-9",
    "text": "the red cat rests",
    "origin": "original-synthetic",
    "approved": true,
    "split": "holdout"
  },
  {
    "id": "synthetic-10",
    "text": "the blue bird sings",
    "origin": "original-synthetic",
    "approved": true,
    "split": "holdout"
  },
  {
    "id": "synthetic-11",
    "text": "the green frog rests",
    "origin": "original-synthetic",
    "approved": true,
    "split": "holdout"
  },
  {
    "id": "synthetic-12",
    "text": "the small fox runs",
    "origin": "original-synthetic",
    "approved": true,
    "split": "holdout"
  }
];
