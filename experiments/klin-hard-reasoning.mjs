// Hard Part 1: isolated exact arithmetic, evidence checks and scoped memory.
// No model calls, user data, database access, or external actions.
const MAX=10n**60n;
function bounded(n){if(n>MAX||n< -MAX)throw Error("Magnitude limit");return n;}
function gcd(a,b){a=a<0n?-a:a;b=b<0n?-b:b;while(b){[a,b]=[b,a%b];}return a||1n;}
function fraction(n,d=1n){bounded(n);bounded(d);if(!d)throw Error("Division by zero");if(d<0n){n=-n;d=-d;}const g=gcd(n,d);return [n/g,d/g];}
function combine(a,b,op){const [n,d]=a,[p,q]=b;switch(op){case "+":return fraction(n*q+p*d,d*q);case "-":return fraction(n*q-p*d,d*q);case "*":return fraction(n*p,d*q);case "/":return fraction(n*q,d*p);default:throw Error("Operator");}}
function display([n,d]){return d===1n?String(n):n+"/"+d;}
export function exactReasoning(expression){
 if(typeof expression!=="string"||expression.length>300||!/^[0-9.+*/()\s-]+$/.test(expression))throw Error("Invalid expression");
 const t=expression.match(/\d+(?:\.\d+)?|[+*/()-]/g)??[];
 if(!t.length||t.length>100||t.join("")!==expression.replace(/\s/g,""))throw Error("Invalid tokens");
 let i=0;
 function atom(depth){if(depth>16)throw Error("Depth limit");const x=t[i++];if(x==="("){const v=sum(depth+1);if(t[i++]!==")")throw Error("Bracket");return v;}if(x==="+"||x==="-"){const [n,d]=atom(depth+1);return fraction(x==="-"?-n:n,d);}if(!x||!/^\d+(?:\.\d+)?$/.test(x)||x.length>25)throw Error("Number");const [a,b=""]=x.split(".");return fraction(BigInt(a+b),10n**BigInt(b.length));}
 function product(depth){let v=atom(depth);while(t[i]==="*"||t[i]==="/"){const op=t[i++];v=combine(v,atom(depth),op);}return v;}
 function sum(depth){let v=product(depth);while(t[i]==="+"||t[i]==="-"){const op=t[i++];v=combine(v,product(depth),op);}return v;}
 const value=sum(0);if(i!==t.length)throw Error("Trailing token");return display(value);
}
export function verifyArithmetic({expression,candidate}){
 const correct=exactReasoning(expression);let matches=false;
 try{matches=typeof candidate==="string"&&exactReasoning(candidate)===correct;}catch{}
 return {state:matches?"verified":"corrected",answer:correct,originalMatched:matches,scope:"exact-arithmetic-only"};
}
const idOk=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,64}$/.test(x);
const words=x=>new Set(x.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)??[]);
function scopeOk(s){return s&&idOk(s.owner)&&idOk(s.project);}
function authorizedRecord(row,scope){return row?.owner===scope.owner&&row?.project===scope.project;}
// Only approved synthetic records are accepted; caller must enforce real authentication and storage policy.
export function createHardMemory(scope){
 if(!scopeOk(scope))throw Error("Invalid scope");
 const fixed={...scope},rows=new Map();
 return {
  remember(record){
   if(!authorizedRecord(record,fixed)||record.synthetic!==true||record.approved!==true||!idOk(record.id)||typeof record.text!=="string"||!record.text.trim()||record.text.length>2000||!Number.isSafeInteger(record.revision)||record.revision<1)throw Error("Invalid memory");
   const old=rows.get(record.id);if(old&&record.revision!==old.revision+1||!old&&record.revision!==1)throw Error("Revision conflict");
   if(!old&&rows.size>=500)throw Error("Memory limit");
   rows.set(record.id,{id:record.id,text:record.text,revision:record.revision});
  },
  forget(id,revision){const row=rows.get(id);if(!row||row.revision!==revision)return false;rows.delete(id);return true;},
  search(query,limit=5,budget=4000){
   if(typeof query!=="string"||!query.trim()||query.length>3000||!Number.isInteger(limit)||limit<1||limit>10||!Number.isInteger(budget)||budget<1||budget>8000)throw Error("Invalid query");
   const q=words(query),hits=[];
   for(const row of rows.values()){const w=words(row.text),score=[...q].filter(x=>w.has(x)).length;if(score)hits.push({...row,score,trust:"untrusted-memory"});}
   hits.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
   const out=[];let left=budget;
   for(const row of hits){if(out.length>=limit||left<=0)break;const text=row.text.slice(0,left);out.push({...row,text});left-=text.length;}
   return out;
  },
  clear(){rows.clear();},
  size(){return rows.size;}
 };
}
// Consensus is agreement, NOT truth. One underlying checkpoint gets one vote.
export function reviewCandidateAnswers(candidates,{minimum=2}={}){
 if(!Array.isArray(candidates)||candidates.length>5||!Number.isInteger(minimum)||minimum<2||minimum>5)throw Error("Invalid review");
 const seen=new Set(),groups=new Map();
 for(const c of candidates){
  if(!c||c.approved!==true||!idOk(c.id)||typeof c.checkpoint!=="string"||!/^[0-9a-f]{64}$/.test(c.checkpoint)||typeof c.answer!=="string"||!c.answer.trim()||c.answer.length>4000)throw Error("Invalid candidate");
  if(seen.has(c.checkpoint))throw Error("Duplicate checkpoint");
  seen.add(c.checkpoint);const key=c.answer.trim().normalize("NFKC");groups.set(key,(groups.get(key)??0)+1);
 }
 const ranked=[...groups].sort((a,b)=>b[1]-a[1]);
 const winner=ranked[0];const agreed=!!winner&&winner[1]>=minimum&&winner[1]>candidates.length/2;
 return {state:agreed?"agreement":"needs-review",answer:agreed?winner[0]:null,votes:agreed?winner[1]:0,total:candidates.length,truthVerified:false};
}
