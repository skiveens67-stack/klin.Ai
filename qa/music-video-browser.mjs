import assert from "node:assert/strict";
const {chromium,webkit,devices}=await import(process.env.KLIN_QA_PLAYWRIGHT_MODULE||"playwright");

const origin=process.env.KLIN_QA_APP_URL;
const base=process.env.KLIN_QA_VISUAL_OUTPUT;
assert(process.env.KLIN_QA_LOCAL_ONLY==="YES"&&/^http:\/\/(127\.0\.0\.1|localhost):\d{4,5}$/.test(origin??"")&&base?.startsWith("/"));
const mobileWebKit=process.env.KLIN_QA_WEBKIT==="YES";
const browser=await (mobileWebKit ? webkit.launch() : chromium.launch({executablePath:process.env.KLIN_QA_CHROMIUM_PATH||undefined,headless:true,args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]}));
try{
 const context=await browser.newContext({...(mobileWebKit ? devices["iPhone 13"] : {viewport:{width:390,height:844},permissions:["microphone"]}),reducedMotion:"reduce",acceptDownloads:true});
 await context.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
 const page=await context.newPage(),errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 await page.goto(origin+"/music-fixture-local",{waitUntil:"networkidle"});
 await page.addStyleTag({content:"nextjs-portal{display:none}"});
 const fingerprint=async locator=>{
  await locator.waitFor({state:"visible"});
  return locator.evaluate(canvas=>{
   const pixels=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
   let hash=0,count=0;
   for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>128){hash=(hash*11+pixels[i]+pixels[i+1]*3+pixels[i+2]*7)|0;count++;}
   return {hash,count};
  });
 };
 const robot=page.locator(".klin-dock-robot canvas"),dog=page.locator(".klin-dock-dog canvas");
 await page.waitForTimeout(350);
 const before=await fingerprint(robot),dogBefore=await fingerprint(dog);
 assert(before.count>0&&dogBefore.count>0);
 await page.getByLabel("Klinie appearance").selectOption("copper");
 await page.waitForTimeout(350);
 const copper=await fingerprint(robot);
 assert.notEqual(copper.hash,before.hash);
 assert.deepEqual(await fingerprint(dog),dogBefore);
 await page.getByLabel("Dog appearance").selectOption("ivory");
 await page.waitForTimeout(350);
 assert.notEqual((await fingerprint(dog)).hash,dogBefore.hash);
 await page.reload({waitUntil:"networkidle"});
 await page.waitForFunction(()=>{
  const chosen=[...document.querySelectorAll("select")].map(control=>control.value);
  return chosen.includes("copper")&&chosen.includes("ivory");
 });
 assert.equal(await page.getByLabel("Klinie appearance").inputValue(),"copper");
 assert.equal(await page.getByLabel("Dog appearance").inputValue(),"ivory");
 const prefix=mobileWebKit ? "webkit-" : "";
 await page.screenshot({path:base+"/"+prefix+"studio.png"});
 const consent=page.getByRole("checkbox",{name:/I have permission/});
 const make=page.getByRole("button",{name:"Create music video"});
 assert.equal(await make.isDisabled(),true);
 await consent.check();
 if(mobileWebKit) await page.getByLabel("Upload my vocals instead").setInputFiles(base+"/fixture.wav");
 else{
  await page.getByRole("button",{name:"Record my voice"}).click();
  await page.waitForTimeout(1100);
  await page.getByRole("button",{name:"Stop voice recording"}).click();
 }
 await page.getByLabel("Your recorded vocal track").waitFor();
 await page.getByLabel("Front photo").setInputFiles(base+"/fixture.png");
 await page.getByLabel("Your dance video").setInputFiles(base+"/fixture.mov");
 const soundtrack=page.getByRole("link",{name:"Download soundtrack"});
 if(mobileWebKit&&await page.getByText("This browser can make the soundtrack.",{exact:false}).isVisible()){
  assert.equal(await make.isDisabled(),true);
  await page.getByRole("button",{name:"Make soundtrack"}).click();
  await soundtrack.waitFor();
  const [audio]=await Promise.all([page.waitForEvent("download"),soundtrack.click()]);
  await audio.saveAs(base+"/"+prefix+audio.suggestedFilename());
  console.log(JSON.stringify({browser:"WebKit with iPhone viewport",videoEncoderAvailable:false,downloadedSoundtrack:true,properUnavailableState:true,applicationErrors:errors.length}));
 }else{
 await make.click();
 const link=page.getByRole("link",{name:"Download music video"});
 await link.waitFor({timeout:30000});
 const [download]=await Promise.all([page.waitForEvent("download"),link.click()]);
 await download.saveAs(base+"/"+prefix+download.suggestedFilename());
 const [audio]=await Promise.all([page.waitForEvent("download"),soundtrack.click()]);
 await audio.saveAs(base+"/"+prefix+audio.suggestedFilename());
 const clip=page.getByLabel("Your music video");
 assert.deepEqual(await clip.evaluate(el=>[el.videoWidth,el.videoHeight]),[640,360]);
 await page.getByRole("button",{name:"Cancel export"}).count().then(count=>assert.equal(count,0));
 await make.click();
 await page.getByRole("button",{name:"Cancel export"}).click();
 await page.getByText("Export cancelled.",{exact:true}).waitFor();
 assert.equal(await link.count(),0);
 await page.reload({waitUntil:"networkidle"});
 await consent.check();
 await make.click();
 await link.waitFor({timeout:30000});
 const [original]=await Promise.all([page.waitForEvent("download"),link.click()]);
 await original.saveAs(base+"/"+prefix+"animated-"+original.suggestedFilename());
 await page.evaluate(()=>{
  const actual=performance.now.bind(performance), start=actual();
  performance.now=()=>start+(actual()-start)*1.4;
 });
 await make.click();
 await page.getByRole("alert").filter({hasText:"Video and audio lost sync"}).waitFor({timeout:30000});
 assert.equal(await link.count(),0);
 assert.equal(await soundtrack.isVisible(),true);
 console.log(JSON.stringify({browser:mobileWebKit?"WebKit with iPhone viewport":"mobile-sized Chromium",independentCompanionLooks:true,consentGate:true,vocals:mobileWebKit?"uploaded WAV":"captured test microphone",downloadedSoundtrack:true,downloadedVideo:true,decodedDimensions:[640,360],cancelledWithoutArtifact:true,exportedOriginalDancers:true,stalledCaptureRejected:true,soundtrackKept:true,applicationErrors:errors.length}));
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
