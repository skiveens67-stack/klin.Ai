// CPU-only experimental tokenizer and neural intent classifier. Not a generative LLM.
// Original synthetic data only. Never train on customer memories or messages.
function mergePair(seq,pair){
 const result=[];
 for(let i=0;i<seq.length;i++){
  if(seq[i]===pair[0]&&seq[i+1]===pair[1]){result.push(seq[i]+seq[i+1]);i++;}
  else result.push(seq[i]);
 }
 return result;
}

export function trainTokenizer(samples, maxMerges=32){
 if(!Array.isArray(samples)||samples.length<1||samples.length>128||!Number.isInteger(maxMerges)||maxMerges<0||maxMerges>64||samples.some(s=>typeof s!=="string"||!s.length||s.length>512))throw Error("Invalid tokenizer corpus");
 let sequences=samples.map(s=>Array.from(s));
 const merges=[];
 for(let i=0;i<maxMerges;i++){
  const counts=new Map();
  for(const seq of sequences)for(let j=0;j<seq.length-1;j++){
   const key=JSON.stringify([seq[j],seq[j+1]]);
   counts.set(key,(counts.get(key)??0)+1);
  }
  const best=[...counts.entries()].sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:a[0]>b[0]?1:0))[0];
  if(!best||best[1]<2)break;
  const pair=JSON.parse(best[0]);merges.push(pair);
  sequences=sequences.map(seq=>mergePair(seq,pair));
 }
 return merges;
}

export function tokenize(text,merges){
 if(typeof text!=="string"||text.length>3000||!Array.isArray(merges)||merges.length>64||merges.some(p=>!Array.isArray(p)||p.length!==2||p.some(s=>typeof s!=="string"||!s.length||s.length>512)))throw Error("Invalid tokenizer input");
 let seq=Array.from(text);
 for(const pair of merges)seq=mergePair(seq,pair);
 return seq;
}

function words(text){
 if(typeof text!=="string"||text.length>3000)throw Error("Invalid text");
 return [...new Set(text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)??[])];
}

function features(text,vocab){
 const tokens=new Set(words(text));
 return vocab.map(w=>Number(tokens.has(w)));
}

function forward(model,x){
 const h=model.w1.map((row,i)=>Math.tanh(model.b1[i]+row.reduce((s,w,j)=>s+w*x[j],0)));
 const z=model.w2.map((row,i)=>model.b2[i]+row.reduce((s,w,j)=>s+w*h[j],0));
 const m=Math.max(...z),e=z.map(v=>Math.exp(v-m)),sum=e.reduce((a,b)=>a+b,0);
 return {h,p:e.map(v=>v/sum)};
}

export function trainIntent(samples,epochs=100){
 if(!Array.isArray(samples)||samples.length<8||samples.length>128||!Number.isInteger(epochs)||epochs<1||epochs>200||samples.some(s=>!s||typeof s.text!=="string"||!s.text.trim()||s.text.length>300||!["greeting","math","memory","coding"].includes(s.label)))throw Error("Invalid training corpus");
 const labels=["greeting","math","memory","coding"];
 if(labels.some(l=>!samples.some(s=>s.label===l)))throw Error("Missing training class");
 const vocab=[...new Set(samples.flatMap(s=>words(s.text)))].sort().slice(0,128);
 const hidden=12;
 let seed=123456789;
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed/4294967296-.5)*.3;}
 const model={labels,vocab,w1:Array.from({length:hidden},()=>vocab.map(()=>rand())),b1:Array(hidden).fill(0),w2:labels.map(()=>Array.from({length:hidden},()=>rand())),b2:labels.map(()=>0)};
 const data=samples.map(s=>({x:features(s.text,vocab),y:labels.indexOf(s.label)}));
 const lr=.12;
 function loss(){return data.reduce((n,d)=>n-Math.log(Math.max(1e-12,forward(model,d.x).p[d.y])),0)/data.length;}
 const initialLoss=loss();
 for(let epoch=0;epoch<epochs;epoch++)for(const {x,y} of data){
  const {h,p}=forward(model,x);
  const dz=p.map((v,i)=>v-Number(i===y));
  const dh=h.map((v,j)=>(1-v*v)*model.w2.reduce((s,row,i)=>s+row[j]*dz[i],0));
  for(let i=0;i<labels.length;i++){for(let j=0;j<hidden;j++)model.w2[i][j]-=lr*dz[i]*h[j];model.b2[i]-=lr*dz[i];}
  for(let j=0;j<hidden;j++){for(let k=0;k<x.length;k++)model.w1[j][k]-=lr*dh[j]*x[k];model.b1[j]-=lr*dh[j];}
 }
 return {model,initialLoss,finalLoss:loss(),parameters:hidden*vocab.length+hidden+labels.length*hidden+labels.length};
}

export function predictIntent(model,text){
 const x=features(text,model.vocab);
 if(!x.some(Boolean))return {label:"unknown",confidence:0};
 const {p}=forward(model,x),confidence=Math.max(...p);
 return {label:confidence>=.70?model.labels[p.indexOf(confidence)]:"unknown",confidence};
}

export const SYNTHETIC_TRAINING=[
  {
    "text": "hello good morning",
    "label": "greeting"
  },
  {
    "text": "hi there friend",
    "label": "greeting"
  },
  {
    "text": "hello hey there",
    "label": "greeting"
  },
  {
    "text": "good evening hello",
    "label": "greeting"
  },
  {
    "text": "calculate sum numbers",
    "label": "math"
  },
  {
    "text": "multiply numbers math",
    "label": "math"
  },
  {
    "text": "calculate division result",
    "label": "math"
  },
  {
    "text": "math add numbers",
    "label": "math"
  },
  {
    "text": "remember my preference",
    "label": "memory"
  },
  {
    "text": "save memory note",
    "label": "memory"
  },
  {
    "text": "forget saved memory",
    "label": "memory"
  },
  {
    "text": "remember save fact",
    "label": "memory"
  },
  {
    "text": "debug python code",
    "label": "coding"
  },
  {
    "text": "write javascript code",
    "label": "coding"
  },
  {
    "text": "fix code bug",
    "label": "coding"
  },
  {
    "text": "python programming debug",
    "label": "coding"
  }
];
export const SYNTHETIC_HELDOUT=[
  {
    "text": "hello friend",
    "label": "greeting"
  },
  {
    "text": "good morning there",
    "label": "greeting"
  },
  {
    "text": "calculate numbers",
    "label": "math"
  },
  {
    "text": "math division",
    "label": "math"
  },
  {
    "text": "remember memory",
    "label": "memory"
  },
  {
    "text": "save preference",
    "label": "memory"
  },
  {
    "text": "debug javascript",
    "label": "coding"
  },
  {
    "text": "python code bug",
    "label": "coding"
  }
];
