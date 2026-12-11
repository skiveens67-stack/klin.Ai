import assert from "node:assert/strict";
import {join} from "node:path";

const output=process.env.KLIN_QA_VISUAL_OUTPUT;
if(!output?.startsWith("/"))throw Error("Supply an absolute KLIN_QA_VISUAL_OUTPUT directory.");
const origin=process.env.KLIN_QA_APP_URL;
if(process.env.KLIN_QA_LOCAL_ONLY!=="YES"||!/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(origin??""))throw Error("Run this test against the disposable local visual fixture.");
const {chromium}=await import(process.env.KLIN_QA_PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({executablePath:process.env.KLIN_QA_CHROMIUM_PATH||undefined,headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:"UTC"});
await context.route("**/*",route=>route.request().url().startsWith(origin+"/")||route.request().url().startsWith("data:")?route.continue():route.abort());
const page=await context.newPage();
page.setDefaultTimeout(20000);
const errors=[];
page.on("pageerror",error=>errors.push(error.message));

const pixelSample=canvas=>{
 const pixels=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
 let alpha=0,hash=2166136261,top=canvas.height,bottom=0;
 for(let i=3;i<pixels.length;i+=4){
  if(pixels[i]<128)continue;
  alpha++;
  hash=Math.imul(hash^pixels[i-1]^Math.imul(i,31),16777619);
  const row=Math.floor((i>>2)/canvas.width);
  top=Math.min(top,row);
  bottom=Math.max(bottom,row);
 }
 return {alpha,hash,top:top/canvas.height,bottom:bottom/canvas.height};
};
async function pixels(locator){
 for(let i=0;i<35;i++){
  const result=await locator.evaluate(pixelSample);
  if(result.alpha>1500)return result;
  await page.waitForTimeout(110);
 }
 throw Error("Expected visible character pixels");
}

try{
 await page.goto(origin+"/visual-fixture-local",{waitUntil:"networkidle"});
 await page.addStyleTag({content:"nextjs-portal { display:none }"});
 const dock=page.locator(".klin-companion-dock"),dockRobot=dock.locator(".klin-dock-robot canvas"),dockDog=dock.locator(".klin-dock-dog canvas");
 const silhouette=await pixels(dockRobot),dogSilhouette=await pixels(dockDog);
 const robotBox=await dockRobot.boundingBox(),dogBox=await dockDog.boundingBox(),dockBox=await page.locator(".klin-companion-dock-fit").boundingBox();
 const robotTop=robotBox.y+robotBox.height*silhouette.top,robotBottom=robotBox.y+robotBox.height*silhouette.bottom;
 assert(robotTop>=dockBox.y&&robotBottom<=dockBox.y+dockBox.height,"Klinie antennas and feet must fit inside the dock");
 assert(robotBottom-robotTop>dogBox.height*(dogSilhouette.bottom-dogSilhouette.top)*1.4,"Klinie must be taller than the dog");
 await page.locator(".klin-companion-header").screenshot({path:join(output,"01-chat-companion.png")});

 const gallery=page.getByRole("region",{name:"Klinie animation gallery"}),pose=gallery.locator(".klin-call-robot canvas");
 await page.getByRole("button",{name:"Pause animation"}).click();
 const hashes=new Set();
 for(const id of [0,5,37,151,623,1458,2879]){
  await page.getByLabel("Expression ID").fill(String(id));
  hashes.add((await pixels(pose)).hash);
 }
 assert.equal(hashes.size,7,"Selected expression IDs must change rendered pixels");
 await pose.screenshot({path:join(output,"02-expression-2879.png")});
 await page.getByLabel("Library").selectOption("movement");
 await page.getByLabel("Movement family").selectOption("walk");
 const still=await pixels(pose);
 await page.getByRole("button",{name:"Resume animation"}).click();
 await page.waitForTimeout(400);
 assert.notEqual((await pixels(pose)).hash,still.hash,"The selected walk cycle must animate");

 await page.getByText("Creation animations",{exact:true}).click();
 const grips=page.locator('[data-tool-anchor$="-grip"][data-ready="true"]');
 await grips.first().waitFor({state:"attached"});
 const pole=page.getByText("Klin",{exact:true}).locator("xpath=..");
 const bannerStage=pole.locator("xpath=..");
 const raised=await pole.boundingBox();
 const raisedOffset=raised.y-(await bannerStage.boundingBox()).y;
 const a=await grips.nth(0).boundingBox(),b=await grips.nth(1).boundingBox();
 assert(Math.abs(raised.x-Math.min(a.x,b.x))<3&&Math.abs(raised.y-(a.y+b.y)/2)<3,"Banner pole follows the projected wrists");
 await pole.locator("xpath=..").screenshot({path:join(output,"03-banner-grip.png")});
 await page.getByRole("button",{name:"Lower banner"}).click();
 await page.waitForTimeout(250);
 assert((await pole.boundingBox()).y-(await bannerStage.boundingBox()).y>raisedOffset+4,"Lowering the wrists lowers the banner");

 await page.getByRole("button",{name:"Test painting animation (free sample)"}).click();
 const brush=page.locator('[data-tool-anchor="brush-tip"][data-ready="true"]');
 const drawing=page.getByLabel("Klinie painting animation").locator("xpath=..");
 await drawing.scrollIntoViewIfNeeded();
 await brush.waitFor({state:"attached",timeout:20000});
 await drawing.screenshot({path:join(output,"04-shared-mesh-painting.png")});
 assert.equal(await drawing.locator(".klin-robot-body").count(),0);

 await page.getByRole("button",{name:"Show Face Call stage"}).click();
 const stage=page.locator(".klin-face-stage"),robot=stage.locator('[aria-label="Klinie robot"] canvas');
 const dog=stage.locator(".klin-face-dog canvas");
 await pixels(robot);
 await pixels(dog);
 assert((await robot.boundingBox()).height>(await dog.boundingBox()).height*1.4,"Face Call keeps Klinie larger than the dog");
 assert.equal(await stage.locator("video").count(),0,"The user camera starts off");
 assert.equal(await stage.locator("[data-resident] small").count(),0,"NPCs have no visible floating names");
 await stage.screenshot({path:join(output,"05-face-call-home.png")});
 const virtualRobot=stage.locator('[aria-label="Klinie robot"]');
 assert.equal(await virtualRobot.getAttribute("data-phone"),"true");
 const selfie=await robot.boundingBox();
 await page.getByRole("button",{name:"Show surroundings",exact:true}).click();
 await page.waitForFunction(({left})=>{
  const figure=document.querySelector('.klin-face-stage [aria-label="Klinie robot"] canvas');
  return figure&&Math.abs(figure.getBoundingClientRect().left-left)>18;
 },{left:selfie.x});
 await stage.screenshot({path:join(output,"08-handheld-surroundings.png")});
 await page.getByRole("button",{name:"Selfie",exact:true}).click();
 await page.getByRole("button",{name:"Set down virtual camera",exact:true}).click();
 const placedOrigin=await stage.getAttribute("data-lens-position");
 assert.equal(await virtualRobot.getAttribute("data-phone"),"false");
 await page.getByText("Explore Klin City & move around",{exact:true}).click();
 await page.getByRole("button",{name:"Open front door",exact:true}).click();
 await page.getByText(/Walking to destination/).waitFor();
 await page.getByText("At Home",{exact:true}).waitFor();
 assert.equal(await stage.getAttribute("data-lens-position"),placedOrigin,"The placed camera must not follow the actor");
 assert.equal(await stage.locator("video").count(),0,"Virtual camera controls must not open the user camera");
 await stage.screenshot({path:join(output,"09-stationary-camera.png")});
 await page.getByRole("button",{name:"Pick up virtual camera",exact:true}).click();
 await page.waitForFunction(()=>Math.abs(Number(document.querySelector(".klin-face-stage")?.dataset.lensPosition)-6)<.02);
 await page.getByRole("button",{name:"Go outside",exact:true}).click();
 const positions=[];
 for(let i=0;i<14;i++){
  positions.push(await stage.locator(".klin-face-room-label").innerText());
  await stage.screenshot({path:join(output,`city-${String(i).padStart(2,"0")}.png`)});
  await page.waitForTimeout(210);
 }
 assert(positions.some(value=>value.includes("walking"))&&positions.some(value=>value.includes("Residential street")),"The route walks out to the residential street");
 await page.getByText("At Residential street",{exact:true}).waitFor();
 await stage.screenshot({path:join(output,"06-face-call-street.png")});
 const accountA="klin-face-world-v1:11111111-1111-4111-8111-111111111111";
 await page.getByText(/Klinie’s wardrobe/).click();
 await page.getByRole("button",{name:"formal",exact:true}).click();
 await page.getByRole("button",{name:"Switch to account B"}).click();
 assert.notEqual(await stage.locator('[aria-label="Klinie robot"]').getAttribute("data-outfit"),"formal");
 await page.getByRole("button",{name:"Switch to account A"}).click();
 await page.waitForFunction(()=>document.querySelector('[aria-label="Klinie robot"]')?.getAttribute("data-outfit")==="formal");
 const restored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),accountA);
 assert.equal(restored.position,12);
 assert.equal(restored.outfit,"formal");
 assert((await stage.locator(".klin-face-room-label").innerText()).includes("Residential street"));
 await page.getByText("Explore Klin City & move around",{exact:true}).click();
 await page.getByRole("button",{name:"Visit neighbor",exact:true}).click();
 const rex=stage.locator('[data-resident="neighbor"]');
 await rex.waitFor();
 assert.equal((await rex.innerText()).trim(),"");
 await stage.screenshot({path:join(output,"07-distinct-neighbor.png")});
 assert.deepEqual(errors,[]);

 const guarded=await context.request.get(origin+"/testing/animations",{maxRedirects:0});
 assert.equal(guarded.status(),404,"An anonymous user cannot load the animation gallery");
 console.log(JSON.stringify({physicalDevice:false,viewport:[390,844],distinctSampledExpressions:hashes.size,renderedWalkCycle:true,fullDockSilhouette:true,bannerWristTracking:true,sharedPaintingMesh:true,virtualCityTravel:true,separateLocalWardrobesAndCityResume:true,handheldFraming:true,placedCameraStaysInWorldSpace:true,cameraOffByDefault:true,anonymousGalleryBlocked:true,applicationErrors:errors.length}));
}finally{
 await browser.close();
}
