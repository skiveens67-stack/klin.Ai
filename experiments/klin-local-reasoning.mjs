// Bounded CPU-only reasoning and allowlisted pure local tools. No arbitrary execution.
export function reasonFacts(input){
 if(!input||!Array.isArray(input.facts)||!Array.isArray(input.rules)||input.facts.length>128||input.rules.length>128)throw Error("Invalid reasoning input");
 const valid=x=>typeof x==="string"&&/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(x);
 if(!valid(input.query)||!input.facts.every(valid)||input.rules.some(r=>!r||!Array.isArray(r.if)||r.if.length<1||r.if.length>8||!r.if.every(valid)||!valid(r.then)))throw Error("Invalid facts or rules");
 const proved=new Set(input.facts),steps=[];
 for(let pass=0;pass<input.rules.length;pass++){
  let changed=false;
  for(const rule of input.rules){
   if(!proved.has(rule.then)&&rule.if.every(f=>proved.has(f))){
    proved.add(rule.then);steps.push({if:[...rule.if],then:rule.then});changed=true;
   }
  }
  if(!changed)break;
 }
 return {state:proved.has(input.query)?"entailed":"unknown",steps};
}

export function arithmetic(expression){
 if(typeof expression!=="string"||expression.length>160||!/^[0-9+\-*/()\s]+$/.test(expression))throw Error("Invalid expression");
 const tokens=expression.match(/\d+|[+\-*/()]/g)??[];
 if(!tokens.length||tokens.length>64||tokens.some(x=>/^\d+$/.test(x)&&x.length>12))throw Error("Expression limit");
 let i=0;
 const bound=1000000000000000;
 function check(n){if(!Number.isSafeInteger(n)||Math.abs(n)>bound)throw Error("Integer limit or noninteger result");return n;}
 function atom(depth){if(depth>12)throw Error("Depth limit");const t=tokens[i++];if(t==="("){const n=sum(depth+1);if(tokens[i++]!==")")throw Error("Unclosed bracket");return n;}if(t==="-"||t==="+")return check((t==="-"?-1:1)*atom(depth+1));if(!t||!/^\d+$/.test(t))throw Error("Expected integer");return check(Number(t));}
 function product(depth){let n=atom(depth);while(tokens[i]==="*"||tokens[i]==="/"){const op=tokens[i++],b=atom(depth);if(op==="/"&&b===0)throw Error("Division by zero");n=check(op==="*"?n*b:n/b);}return n;}
 function sum(depth){let n=product(depth);while(tokens[i]==="+"||tokens[i]==="-"){const op=tokens[i++],b=product(depth);n=check(op==="+"?n+b:n-b);}return n;}
 const value=sum(0);if(i!==tokens.length)throw Error("Unexpected token");return value;
}

export function executeLocalTool(request){
 if(!request||request.synthetic!==true)return {state:"invalid"};
 try{
  if(request.tool==="arithmetic")return {state:"ready",value:arithmetic(request.expression)};
  if(request.tool==="logic")return {state:"ready",value:reasonFacts(request.input)};
  return {state:"denied"};
 }catch{return {state:"invalid"};}
}
