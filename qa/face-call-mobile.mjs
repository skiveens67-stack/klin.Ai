// Real local synthetic sign-in. Wallet, avatar and terms responses are isolated UI fixtures.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const auth = process.env.NEXT_PUBLIC_SUPABASE_URL;
const app = process.env.KLIN_QA_APP_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const loopback = /^http:\/\/127\.0\.0\.1:\d{4,5}$/;
if (process.env.KLIN_QA_LOCAL_ONLY !== "YES" || !loopback.test(auth ?? "") ||
    !loopback.test(app ?? "") || !key || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("Run only against isolated local auth and a local app.");
}
const origin = app.replace("127.0.0.1", "localhost");
const admin = createClient(auth, process.env.SUPABASE_SERVICE_ROLE_KEY, {auth:{persistSession:false}});
async function account(voice) {
  const jar = new Map();
  const client = createServerClient(auth, key, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({name, value})),
      setAll: changes => { for (const {name, value} of changes) value ? jar.set(name, value) : jar.delete(name); },
    },
  });
  const email = `face-${randomUUID()}@example.invalid`;
  const password = "Fixture-Only-" + randomUUID();
  const signup = await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{klin_voice:voice}});
  assert.equal(signup.error,null,signup.error?.message);
  const result = await client.auth.signInWithPassword({email,password});
  assert.equal(result.error,null,result.error?.message);
  return {client, cookies:[...jar].map(([name,value])=>({name,value,url:origin}))};
}
const a = await account("aura-2-thalia-en");
const b = await account("aura-2-celeste-es");
const browser=await chromium.launch({executablePath:process.env.KLIN_QA_CHROMIUM,headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
try {
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:["camera","microphone"]});
 await context.addCookies(a.cookies);
 await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await context.addInitScript(()=>{
   window.qaMedia = [];
   const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
   navigator.mediaDevices.getUserMedia = async constraints => {
     const stream=await capture(constraints);
     window.qaMedia.push({ constraints, stream });
     return stream;
   };
 });
 const page=await context.newPage();
 await page.route("**/api/preview-terms",route=>route.fulfill({json:{accepted:true}}));
 const noAuth=await fetch(origin+"/api/voice/preferences",{method:"PATCH",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify({voice:"device"})});
 assert.equal(noAuth.status,401);
 await page.goto(origin+"/settings/voice");
 await page.getByRole("heading",{name:"Voice",exact:true}).waitFor({timeout:12000});
 for(const name of ["Kai","Luna","Atlas","Nova","Echo","Orion","Klinie"]) {
   assert.equal(await page.getByRole("radio",{name:new RegExp(name)}).isDisabled(),true);
 }
 await page.getByRole("radio",{name:/Device voice/}).check();
 await page.getByRole("button",{name:"Save voice",exact:true}).click();
 await page.getByText("Voice saved to your account.",{exact:true}).waitFor();
 await page.reload();
 assert.equal(await page.getByRole("radio",{name:/Device voice/}).isChecked(),true);
 assert.equal((await a.client.auth.getUser()).data.user?.user_metadata.klin_voice,"device");
 assert.equal((await b.client.auth.getUser()).data.user?.user_metadata.klin_voice,"aura-2-celeste-es");
 await page.route("**/api/companion-avatar",route=>route.fulfill({json:{avatar:{appearance:{skin:"#ab7659",hair:"#302331",outfit:"#41688a",style:"short"},revision:1},verified:true}}));
 let credit=100;
 await page.route("**/api/wallet",route=>route.fulfill({json:{wallet:{balance_gems:Math.floor(credit/10),chat_credit_tenths:credit%10}}}));
 await page.goto(origin+"/chat");
 await page.getByRole("button",{name:"Start Face Call",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"Klinie Face Call"});
 await dialog.waitFor();
 assert.equal(await page.evaluate(()=>window.qaMedia.length),0);
 await dialog.getByRole("button",{name:"Start microphone"}).click();
 await dialog.getByRole("heading",{name:"Listening…"}).waitFor({timeout:12000});
 assert.equal(await page.evaluate(()=>window.qaMedia[0].stream.getVideoTracks().length),0);
 await dialog.getByRole("button",{name:"Local camera"}).click();
 await page.waitForFunction(()=>document.querySelector(".klin-face-camera")?.srcObject?.getVideoTracks().length===1);
 await dialog.getByRole("button",{name:"Turn camera off"}).click();
 assert.equal(await page.evaluate(()=>window.qaMedia[1].stream.getVideoTracks()[0].readyState),"ended");
 for(const name of ["Walk","Play","Sit"]) {
   const button=dialog.getByRole("button",{name,exact:true});
   await button.click();
   assert.equal(await button.getAttribute("aria-pressed"),"true");
 }
 assert(await page.locator(".klin-robot-shell").count());
 assert(await page.locator(".klin-face-stage canvas").count());
 assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
 await dialog.getByRole("button",{name:"End voice call"}).click();
 assert.equal(await dialog.count(),0);
 assert.equal(await page.evaluate(()=>window.qaMedia.every(({stream})=>stream.getTracks().every(track=>track.readyState==="ended"))),true);
 await page.getByRole("button",{name:"Start Face Call",exact:true}).click();
 await dialog.waitFor();
 await dialog.getByRole("button",{name:"Start microphone"}).click();
 await dialog.getByRole("heading",{name:"Listening…"}).waitFor({timeout:12000});
 credit=6;
 await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
 await dialog.waitFor({state:"detached",timeout:10000});
 assert.equal(await page.evaluate(()=>window.qaMedia.every(({stream})=>stream.getTracks().every(track=>track.readyState==="ended"))),true);
 assert.equal(await page.getByRole("button",{name:"Start Face Call",exact:true}).isDisabled(),true);
 console.log(JSON.stringify({mobileWidth:390,auth:"real local GoTrue",syntheticTracks:true,accountPreferencePersisted:true,isolatedSecondAccount:true,unavailableVoices:7,optionalCamera:true,micListening:true,dogActions:3,tracksStopped:true,noHorizontalOverflow:true,balanceFixtureEndedCall:true}));
} finally {
 await browser.close();
 for (const account of [a,b]) {
   const {data:{user}}=await account.client.auth.getUser();
   if(user)await admin.auth.admin.deleteUser(user.id);
 }
}
