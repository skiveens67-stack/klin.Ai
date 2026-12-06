// Record only disposable, synthetic mailbox UI. Never record passwords or export session state.
import {mkdir,stat,copyFile} from "node:fs/promises";
import {join} from "node:path";
const origin="http://localhost:3000",app="http://127.0.0.1:3000",db="http://127.0.0.1:54321";
export async function recordMailbox(browser,{worker,cookie,body,answer,root},env=process.env){
 if(env.KLIN_QA_LOCAL_ONLY!=="YES"||env.KLIN_QA_APP_URL!==app||env.NEXT_PUBLIC_SUPABASE_URL!==db||!/^qa-(0[1-9]|[1-5][0-9])$/.test(worker)||!root)throw Error("Synthetic local mailbox recording only");
 const folder=join(root,worker);await mkdir(folder,{recursive:true,mode:0o700});
 const result={worker,visible:false,acknowledged:false,replied:false,recordingComplete:false,screenshotComplete:false};
 let context,page,video;
 try{
  context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block",recordVideo:{dir:folder,size:{width:390,height:844}}});
  await context.route("**/*",route=>{const u=new URL(route.request().url());return [origin,app,db].includes(u.origin)||["blob:","data:"].includes(u.protocol)?route.continue():route.abort()});
  await context.addCookies(cookie.split("; ").filter(Boolean).map(c=>{const i=c.indexOf("=");return {name:c.slice(0,i),value:decodeURIComponent(c.slice(i+1)),url:origin,httpOnly:true,sameSite:"Lax"}}));
  page=await context.newPage();video=page.video();
  const nav=await page.goto(origin+"/qa/mailbox",{waitUntil:"domcontentloaded",timeout:20000});if(!nav?.ok())throw Error("Mailbox UI unavailable");
  await page.getByRole("heading",{name:"QA worker mailbox "+worker,exact:true}).waitFor({timeout:15000});
  const section=page.locator("section").filter({hasText:body});await section.waitFor({timeout:15000});result.visible=true;
  await section.getByRole("button",{name:"Acknowledge",exact:true}).click();
  const editor=section.getByRole("textbox",{name:"Reply"});await editor.waitFor({timeout:15000});result.acknowledged=true;
  await editor.fill(answer);await section.getByRole("button",{name:"Send reply",exact:true}).click();
  await section.getByText(answer,{exact:true}).waitFor({timeout:15000});result.replied=true;
  await page.screenshot({path:join(folder,"mailbox.png"),timeout:10000});result.screenshotComplete=(await stat(join(folder,"mailbox.png"))).size>0;
 }catch{result.reason="Synthetic mailbox browser interaction incomplete";}
 finally{if(context){try{const original=video?await video.path():null;await context.close();if(original){const p=join(folder,"mailbox.webm");await copyFile(original,p);result.recordingComplete=(await stat(p)).size>1024;}}catch{}}}
 return result;
}
