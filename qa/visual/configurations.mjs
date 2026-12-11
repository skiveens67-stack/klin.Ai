const origin=process.env.KLIN_QA_APP_URL;
if(process.env.KLIN_QA_LOCAL_ONLY!=="YES"||!/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(origin??""))throw Error("Run this test against the disposable local visual fixture.");
const {chromium}=await import(process.env.KLIN_QA_PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({executablePath:process.env.KLIN_QA_CHROMIUM_PATH||undefined,headless:true});
try{
 const page=await browser.newPage();
 await page.goto(origin+"/visual-fixture-local",{waitUntil:"networkidle"});
 await page.waitForFunction(()=>typeof window.drawLocalQaFrame==="function");
 for(const [kind,count] of [["expression",2880],["movement",2200]]){
  const result=await page.evaluate(async ({kind,count})=>{
   const started=performance.now(),canvas=document.createElement("canvas");
   canvas.width=260;canvas.height=330;
   const ctx=canvas.getContext("2d",{willReadFrequently:true}),signatures=new Set();
   let empty=0,sameAtBothTimes=0;
   function signature(id,time){
    window.drawLocalQaFrame(canvas,kind,id,time);
    const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    let hash=2166136261,check=0,alpha=0;
    for(let i=0;i<data.length;i+=4){
     if(data[i+3]<20)continue;
     alpha++;
     hash=Math.imul(hash^i^data[i]^data[i+1]<<8^data[i+2]<<16^data[i+3]<<24,16777619);
     check=(check+Math.imul(i+1,data[i+2]+data[i+3]+1))|0;
    }
    if(alpha<1500)empty++;
    return `${hash}:${check}:${alpha}`;
   }
   for(let i=0;i<count;i++){
    let key=signature(i,kind==="expression"?0:.28);
    if(kind==="movement"){
     const other=signature(i,1.08);
     if(key===other)sameAtBothTimes++;
     key+=`/${other}`;
    }
    signatures.add(key);
    if(i%60===59)await new Promise(resolve=>setTimeout(resolve,0));
   }
   return {kind,renderedConfigurations:count,uniqueSampleSignatures:signatures.size,emptyFrames:empty,sameAtBothTimes,sampleTimes:kind==="expression"?[0]:[.28,1.08],elapsedMs:Math.round(performance.now()-started)};
  },{kind,count});
  console.log(JSON.stringify(result));
 }
}finally{await browser.close()}
