// Offline QA escalation guard, never a production traffic driver.
export const TARGETS=Object.freeze([3009000,10000000,100000000,1000000000,2000000000]);
export const PROTOCOLS=Object.freeze([
 ["P01","Traffic monitoring","Measure each modeled tick; live telemetry not connected"],
 ["P02","Rate limiting","Model admits only bounded queue volume; deployed limiter unverified"],
 ["P03","Request queuing","Bounded model queue; real distributed queue unverified"],
 ["P04","Auto-scaling","No assumed scaling; require measured infrastructure evidence"],
 ["P05","Account isolation","Separate synthetic identities only; mailbox security test passed separately"],
 ["P06","Database protection","No database writes or production credentials"],
 ["P07","Customer priority","No live customers or customer traffic in model"],
 ["P08","Emergency shutdown","Latch stop on critical pressure or invalid evidence"],
 ["P09","Message recovery","Model accounting only; real chat persistence unverified"],
 ["P10","Temporary expiration","Expire all modeled identities after 300 seconds"],
 ["P11","Recovery","Verify queue drain and accounting invariants"],
 ["P12","Evidence","Capture aggregate measurements; actual video unavailable"],
 ["P13","Spending protection","No network, paid provider calls or actual accounts"],
 ["P14","Supervisor approval","No automatic deploy or source repair from a stress result"]
].map(([id,name,scope])=>Object.freeze({id,name,scope})));
export const LIMITS=Object.freeze({maxRejectionRatio:0.05,criticalQueueRatio:0.9,consecutiveCriticalSamples:3});
export function classify({requests,rejected,queue,queueLimit}){
 if(![requests,rejected,queue,queueLimit].every(Number.isSafeInteger)||requests<0||rejected<0||rejected>requests||queue<0||queueLimit<=0||queue>queueLimit)return {level:4,reason:"invalid measurement"};
 const ratio=requests?rejected/requests:0;
 if(ratio>LIMITS.maxRejectionRatio||queue/queueLimit>=LIMITS.criticalQueueRatio)return {level:3,reason:"critical modeled pressure"};
 if(rejected>0)return {level:2,reason:"modeled request rejection"};
 if(queue>0)return {level:1,reason:"modeled queue building"};
 return {level:0,reason:"normal"};
}
export function nextProjectionTarget({target,peakVirtualUsers,invariantsPassed,modelRecovered,modelRejected,criticalStop}){
 const index=TARGETS.indexOf(target);
 if(index<0||index===TARGETS.length-1||peakVirtualUsers!==target||invariantsPassed!==true||modelRecovered!==true||modelRejected!==0||criticalStop!==null)return null;
 return TARGETS[index+1];
}
export function liveReadiness(evidence={}){
 const required=["isolatedDeployment","verifiedDatabaseBackup","testedRestore","actualRateLimiter","actualQueue","actualAutoscaling","actualDatabaseProtection","customerIsolation","actualMessageRecovery","spendCap","abortControl","privateEvidence","ownerApproval"];
 return {ready:false,missing:required.filter(k=>evidence[k]!==true),reason:"Offline policy cannot authorize a real load test; separate reviewed isolated test harness required"};
}
