// Actual signed-in local UI exercise. Login is unrecorded; only synthetic chat is recorded.
import {mkdir,stat} from "node:fs/promises";
export function guardedLocal(env=process.env){return env.KLIN_QA_LOCAL_ONLY==="YES"&&env.KLIN_QA_APP_URL==="http://127.0.0.1:3000"&&env.NEXT_PUBLIC_SUPABASE_URL==="http://127.0.0.1:54321";}
const app="http://127.0.0.1:3000",db="http://127.0.0.1:54321";
async function restrict(context){await context.route("**/*",r=>{const u=r.request().url();return u.startsWith(app+"/")||u.startsWith(db+"/")||/^(blob|data):/.test(u)?r.continue():r.abort()});}
export async function testSyntheticChat(browser,{testerId,email,password,dir},env=process.env){
 if(!guardedLocal(env)||!/^qa-(0[1-9]|[1-5][0-9])$/.test(testerId)||!email.endsWith("@example.invalid"))throw Error("Synthetic local chat only");
 let auth,context,page,video;const result={status:"blocked",recordingComplete:false,actualAssistantReply:false,mode:"deterministic real chat route, not GPT output"};
 const folder=dir+"/"+testerId+"/authenticated-chat";await mkdir(folder,{recursive:true,mode:0o700});
 try{
  auth=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await restrict(auth);
  const login=await auth.newPage();await login.goto(app+"/login",{waitUntil:"domcontentloaded"});
  await login.locator("#email").fill(email);await login.locator("#password").fill(password);
  await login.getByRole("button",{name:"Sign in",exact:true}).click();
  await login.waitForURL(u=>u.origin===app&&u.pathname!=="/login",{timeout:30000});
  const state=await auth.storageState();await auth.close();auth=null;
  context=await browser.newContext({storageState:state,viewport:{width:390,height:844},isMobile:true,hasTouch:true,recordVideo:{dir:folder,size:{width:390,height:844}}});await restrict(context);
  page=await context.newPage();video=page.video();await page.goto(app+"/chat",{waitUntil:"domcontentloaded"});
  const composer=page.getByRole("textbox",{name:/^Message /});const gate=page.getByRole("heading",{name:"Klin user agreement"});
  await Promise.race([composer.waitFor({state:"visible",timeout:15000}),gate.waitFor({state:"visible",timeout:15000})]);
  if(await gate.isVisible()){
   const signature=page.getByPlaceholder("Type your legal name");await signature.fill("Synthetic QA "+testerId);
   for(const label of ["I have read and agree to this version of the Klin preview terms.","I have read the privacy notice.","I am eligible to use Klin and legally authorized to sign this agreement."])await page.getByLabel(label,{exact:true}).check();
   // The remaining checkbox is explicitly the electronic consent on this local synthetic fixture.
   const boxes=page.getByRole("checkbox");if(await boxes.count()!==4)throw Error("Unexpected agreement layout");for(const box of await boxes.all())if(!await box.isChecked())await box.check();
   await page.getByRole("button",{name:"Sign agreement",exact:true}).click();
   await page.getByRole("button",{name:"Continue to Klin",exact:true}).click({timeout:15000});
  }
  await composer.waitFor({state:"visible",timeout:15000});
  await composer.fill("What is the current date?");
  const replyPromise=page.waitForResponse(r=>r.request().method()==="POST"&&/^\/api\/conversations\/[^/]+\/messages$/.test(new URL(r.url()).pathname),{timeout:30000});
  await page.getByRole("button",{name:"Send message",exact:true}).click();
  const reply=await replyPromise;result.httpStatus=reply.status();if(!reply.ok())throw Error("Chat request failed");
  await page.locator("article.klin-clean-message.assistant").filter({hasText:/current UTC time|browser-reported local date and time/i}).last().waitFor({state:"visible",timeout:30000});
  result.actualAssistantReply=true;
  // Repeat an actual request at a compressed mobile viewport. This is a viewport
  // regression check, not an emulation of the native iOS keyboard.
  await page.setViewportSize({width:390,height:420});
  for(let turn=0;turn<2;turn++){
   const before=await page.locator("article.klin-clean-message.assistant").count();
   await composer.fill(turn===0?"What is the current time?":"What is the current date?");
   const next=page.waitForResponse(r=>r.request().method()==="POST"&&new URL(r.url()).pathname.split("/").filter(Boolean).length===4&&new URL(r.url()).pathname.startsWith("/api/conversations/")&&new URL(r.url()).pathname.endsWith("/messages"),{timeout:30000});
   await page.getByRole("button",{name:"Send message",exact:true}).click();
   if(!(await next).ok())throw Error("Follow-up chat failed");
   await page.waitForFunction(n=>document.querySelectorAll("article.klin-clean-message.assistant").length>n,before,{timeout:30000});
   await page.getByRole("button",{name:"Jump to latest reply"}).click();
   await page.waitForFunction(()=>{const el=document.querySelector(".klin-clean-chat-scroll");return el&&el.clientHeight>0&&el.scrollHeight-el.scrollTop-el.clientHeight<40;},{},{timeout:10000});
  }
  result.followupMessagesVisible=true;
  await composer.fill(":klin_shock:");
  await page.getByRole("button",{name:"Remove emoji 1"}).waitFor({state:"visible"});
  if(await composer.inputValue()!=="")throw Error("Raw emoji shortcode visible");
  await page.getByRole("button",{name:"Remove emoji 1"}).click();
  result.emojiComposerPassed=true;
  await page.setViewportSize({width:390,height:844});
  await composer.fill("Wlak ur dog");
  await page.getByRole("button",{name:"Send message",exact:true}).click();
  await page.locator(".klin-companion-dock[data-pose=walkdog]").waitFor({state:"visible",timeout:10000});
  await page.locator(".klin-dock-leash").waitFor({state:"visible",timeout:10000});
  result.companionWalkCommand=true;
  await composer.fill("Dog bark");
  await page.getByRole("button",{name:"Send message",exact:true}).click();
  await page.locator(".klin-companion-dock[data-pose=dogbark]").waitFor({state:"visible",timeout:10000});
  result.dogExpressionCommand=true;result.status="passed";
  await page.screenshot({path:folder+"/chat.png"});
 }catch{result.reason="Local UI login, agreement, credit or actual chat reply did not complete.";}
 finally{if(auth)await auth.close().catch(()=>{});if(context){try{await context.close();if(video){await video.saveAs(folder+"/chat.webm");result.recordingComplete=(await stat(folder+"/chat.webm")).size>0;}}catch{}}
 if(!result.recordingComplete&&result.status==="passed")result.status="blocked";}
 return result;
}
