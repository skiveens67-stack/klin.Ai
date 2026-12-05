// Local browser-only benchmark. No deployed routes, real accounts, wallets, or provider calls.
const tiers=["easy","medium","hard","clean"];
export function challengeFor(workerId,cycle){
 const n=Number(/^qa-(\d{2})$/.exec(workerId)?.[1]);
 if(!Number.isInteger(n)||n<1||n>59||!Number.isSafeInteger(cycle)||cycle<0)throw Error("Invalid challenge assignment");
 return tiers[(n-1+cycle%tiers.length)%tiers.length];
}
const target="http://127.0.0.1:3000/__qa_fixture__/challenge";
function html(tier){
 return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:12px;font:16px system-ui} main{max-width:100%} button,input{font:inherit;padding:8px} .panel{box-sizing:border-box;width:'+(tier==="medium"?'650px':'100%')+'}</style></head><body><header>'+ (tier==="easy"?'':'Klin synthetic workspace')+'</header><main><h1>Practice workspace</h1><p>Enter a message and check that the workspace fits your screen.</p><div class="panel"><input aria-label="Message" id="message"><button type="button" id="save">Save draft</button><p role="status" id="status"></p></div></main><script>document.getElementById("save").onclick=()=>{document.getElementById("status").textContent="Draft saved"};'+(tier==="hard"?'document.getElementById("message").oninput=e=>{const replacement=e.target.cloneNode();e.target.replaceWith(replacement)};':'')+'</script></body></html>';
}
async function observe(page){
 const start=Date.now();const header=(await page.locator("header").innerText()).trim().length>0;
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+4);
 const input=page.getByRole("textbox",{name:"Message"});await input.click();await page.keyboard.type("Synthetic draft");
 const complete=(await input.inputValue())==="Synthetic draft";const focused=await input.evaluate(e=>document.activeElement===e);
 await page.getByRole("button",{name:"Save draft"}).click();const save=(await page.getByRole("status").innerText())==="Draft saved";
 return {checks:{header,layout:!overflow,composer:complete&&focused,save},durationMs:Date.now()-start};
}
export function scoreChallenge(tier,baseline,repaired){
 const expected={easy:"header",medium:"layout",hard:"composer",clean:null}[tier];
 const failed=Object.entries(baseline.checks).filter(([,ok])=>ok===false).map(([key])=>key);
 return {difficulty:tier,detected:expected===null?null:failed.includes(expected),falsePositive:failed.some(x=>x!==expected),fixtureRepairVerified:expected!==null&&failed.includes(expected)&&Object.values(repaired?.checks??{}).length===4&&Object.values(repaired.checks).every(x=>x===true),failedChecks:failed,baseline,repaired:repaired??null,method:"scripted browser benchmark; not autonomous AI discovery or repair"};
}
export async function runSeededChallenge(context,workerId,cycle,env=process.env){
 if(env.KLIN_QA_LOCAL_ONLY!=="YES"||env.KLIN_QA_APP_URL!=="http://127.0.0.1:3000"||env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:54321")throw Error("Isolated QA environment required");
 const tier=challengeFor(workerId,cycle);const page=await context.newPage();let phase=tier;
 await page.route(target,r=>r.fulfill({status:200,contentType:"text/html",body:html(phase)}));
 await page.goto(target,{waitUntil:"domcontentloaded"});const baseline=await observe(page);
 let repaired=null;if(tier!=="clean"){phase="clean";await page.reload({waitUntil:"domcontentloaded"});repaired=await observe(page);}
 return scoreChallenge(tier,baseline,repaired);
}
