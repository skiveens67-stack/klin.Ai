// Pure planning prototype: never executes a command, invokes a model, bills, or deploys.
// Inputs are synthetic; caller-supplied estimates are not measured runtime or capacity.
const kinds=new Set(["research","reasoning","design","code","test","review","package"]);
const validId=id=>typeof id==="string"&&/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(id);
function requireThat(ok,message){if(!ok)throw new Error(message);}
export function planHardWork(input){
 requireThat(input?.synthetic===true,"Synthetic tasks only");
 const {tasks,limits}=input;
 requireThat(Array.isArray(tasks)&&tasks.length>0&&tasks.length<=128,"Task count");
 requireThat(limits&&Number.isSafeInteger(limits.parallel)&&limits.parallel>=1&&limits.parallel<=8&&Number.isSafeInteger(limits.units)&&limits.units>=1&&limits.units<=1000000,"Invalid budget");
 const byId=new Map(),remaining=new Set(),completed=new Set(),waves=[];
 let units=0;
 for(const task of tasks){
  requireThat(task&&validId(task.id)&&!byId.has(task.id)&&kinds.has(task.kind),"Invalid or duplicate task");
  requireThat(Number.isSafeInteger(task.units)&&task.units>=1&&task.units<=limits.units,"Invalid task estimate");
  requireThat(Array.isArray(task.dependsOn)&&task.dependsOn.length<=32&&task.dependsOn.every(validId)&&new Set(task.dependsOn).size===task.dependsOn.length&&!task.dependsOn.includes(task.id),"Invalid dependencies");
  requireThat(Array.isArray(task.resources)&&task.resources.length<=32&&task.resources.every(validId)&&new Set(task.resources).size===task.resources.length,"Invalid resource locks");
  units+=task.units;
  requireThat(units<=limits.units,"Work budget exceeded");
  const copy={id:task.id,kind:task.kind,units:task.units,dependsOn:[...task.dependsOn],resources:[...task.resources]};
  byId.set(task.id,copy);remaining.add(task.id);
 }
 for(const task of byId.values())requireThat(task.dependsOn.every(id=>byId.has(id)),"Missing dependency");
 while(remaining.size){
  const wave=[],locks=new Set();
  for(const id of [...remaining].sort()){
   const task=byId.get(id);
   if(!task.dependsOn.every(dep=>completed.has(dep))||task.resources.some(r=>locks.has(r)))continue;
   wave.push(id);for(const r of task.resources)locks.add(r);
   if(wave.length===limits.parallel)break;
  }
  requireThat(wave.length>0,"Cyclic dependency");
  waves.push(wave);
  for(const id of wave){remaining.delete(id);completed.add(id);}
 }
 return {state:"planned",synthetic:true,executionEnabled:false,estimatedUnits:units,waves,tasks:[...byId.values()]};
}

// Independent readiness check over declared result evidence. This does not authenticate evidence.
export function reviewHardWork(plan,results){
 requireThat(plan?.state==="planned"&&plan.synthetic===true&&plan.executionEnabled===false,"Invalid plan");
 const verified=planHardWork({synthetic:true,tasks:plan.tasks,limits:{parallel:8,units:1000000}});
 requireThat(Array.isArray(results)&&results.length<=verified.tasks.length,"Invalid results");
 const expected=new Map(verified.tasks.map(t=>[t.id,t])),seen=new Map();
 for(const result of results){
  requireThat(result&&expected.has(result.id)&&!seen.has(result.id)&&["passed","failed","skipped"].includes(result.state),"Invalid result");
  if(result.state==="passed")requireThat(typeof result.evidence==="string"&&/^[a-f0-9]{64}$/.test(result.evidence),"Evidence digest required");
  seen.set(result.id,result.state);
 }
 const missing=verified.tasks.filter(t=>!seen.has(t.id)).map(t=>t.id);
 const failed=verified.tasks.filter(t=>seen.has(t.id)&&seen.get(t.id)!=="passed").map(t=>t.id);
 const inconsistent=verified.tasks.filter(t=>seen.get(t.id)==="passed"&&t.dependsOn.some(d=>seen.get(d)!=="passed")).map(t=>t.id);
 return {state:missing.length||failed.length||inconsistent.length?"incomplete":"declared-passed",missing,failed,inconsistent,evidenceVerified:false,releaseApproved:false};
}
