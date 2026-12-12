import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {createServerClient} from "@supabase/ssr";
import {PREVIEW_TERMS_VERSION} from "../lib/klin-preview-terms.ts";

const {KLIN_QA_LOCAL_ONLY, KLIN_QA_APP_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY} = process.env;
const appLoopback = /^http:\/\/localhost:\d{4,5}$/;
const authLoopback = /^http:\/\/(127\.0\.0\.1|localhost):\d{4,5}$/;
assert(KLIN_QA_LOCAL_ONLY === "YES" && appLoopback.test(KLIN_QA_APP_URL ?? "") && authLoopback.test(NEXT_PUBLIC_SUPABASE_URL ?? ""));
assert(NEXT_PUBLIC_SUPABASE_ANON_KEY&&SUPABASE_SERVICE_ROLE_KEY);
const accounts=[];
const admin=createClient(NEXT_PUBLIC_SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const voiceUrl=KLIN_QA_APP_URL+"/api/account/voice";

async function register(){
 const email="klinie-voice-qa-"+randomUUID()+"@example.invalid",password="Synthetic!"+randomUUID();
 const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,role:"authenticated"});
 assert.equal(error,null);
 const account={id:data.user.id,email,password};
 accounts.push(account);
 return account;
}

async function login(account){
 const jar=new Map();
 const auth=createServerClient(NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,{cookies:{
  getAll:()=>[...jar].map(([name,value])=>({name,value})),
  setAll:cookies=>{for(const {name,value} of cookies)if(value)jar.set(name,value);else jar.delete(name);},
 }});
 const {data,error}=await auth.auth.signInWithPassword({email:account.email,password:account.password});
 assert.equal(error,null);
 assert.equal(data.user.id,account.id);
 return {auth,account,jar,cookie:()=>[...jar].map(([name,value])=>name+"="+encodeURIComponent(value)).join("; ")};
}

async function setVoice(session,accountId,voice,origin=KLIN_QA_APP_URL){
 const response=await fetch(voiceUrl,{method:"POST",headers:{origin,"content-type":"application/json",...(session?{cookie:session.cookie()}:{})},
  body:JSON.stringify({accountId,voice}),signal:AbortSignal.timeout(20000)});
 return response.status;
}

async function verifyMusicRoute(first, second){
 const {data,error}=await admin.from("conversations").insert({user_id:first.account.id,title:"Synthetic music test",assistant_key:"klinie"}).select("id").single();
 assert.equal(error,null);
 const url=KLIN_QA_APP_URL+"/api/conversations/"+data.id+"/messages";
 const post=session=>fetch(url,{method:"POST",headers:{origin:KLIN_QA_APP_URL,cookie:session.cookie(),"content-type":"application/json"},body:JSON.stringify({content:"Make a video of me dancing to an original song in space.",attachment_ids:[]}),signal:AbortSignal.timeout(20000)});
 assert.equal((await post(second)).status,404);
 const response=await post(first);
 assert.equal(response.status,422);
 assert.equal((await response.json()).studio,"/music-video");
 const messages=await admin.from("messages").insert([
  {conversation_id:data.id,user_id:first.account.id,role:"user",content:"Make a video of me dancing in an alien arcade with a song.",created_at:"2026-12-12T12:00:00.000Z"},
  {conversation_id:data.id,user_id:first.account.id,role:"assistant",content:"Scene 1: An astronaut enters the arcade.",created_at:"2026-12-12T12:00:01.000Z"},
 ]);
 assert.equal(messages.error,null);
}

async function verifyMobileChat(first, second) {
 for (const session of [first, second]) {
  const response = await fetch(KLIN_QA_APP_URL+"/api/preview-terms", {
   method:"POST",
   headers:{ origin:KLIN_QA_APP_URL, cookie:session.cookie(), "content-type":"application/json" },
   body:JSON.stringify({ version:PREVIEW_TERMS_VERSION, agree:true, privacy:true, electronic:true, eligible:true, signature:"Synthetic Voice QA" }),
   signal:AbortSignal.timeout(20000),
  });
  assert.equal(response.status,200);
  assert.equal((await response.json()).accepted,true);
 }
 const { chromium } = await import(process.env.KLIN_QA_PLAYWRIGHT_MODULE);
 const browser = await chromium.launch({ executablePath:process.env.KLIN_QA_CHROMIUM_PATH || undefined,args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"] });
 try {
  const context = await browser.newContext({ viewport:{ width:390, height:844 }, reducedMotion:"reduce",permissions:["microphone"],acceptDownloads:true });
  await context.route("**/*", route => route.request().url().startsWith(KLIN_QA_APP_URL+"/") ? route.continue() : route.abort());
  const page = await context.newPage();
  const open = async (session) => {
   await context.clearCookies();
   await context.addCookies([...session.jar].map(([name,value]) => ({ name, value:encodeURIComponent(value), url:KLIN_QA_APP_URL })));
   await page.goto(KLIN_QA_APP_URL+"/chat",{waitUntil:"domcontentloaded"});
   assert.equal(new URL(page.url()).pathname,"/chat");
   await page.addStyleTag({ content:"nextjs-portal{display:none}" });
   await page.getByRole("button",{ name:"Voice and language settings" }).click();
  };
  await open(first);
  const voice = page.getByRole("combobox",{ name:"Voice", exact:true });
  assert.equal(await voice.inputValue(),"aura-2-arcas-en");
  const saved = page.waitForResponse(response => response.url().endsWith("/api/account/voice") && response.request().method()==="POST");
  await voice.selectOption("aura-2-luna-en");
  assert.equal((await saved).status(),200);
  await page.getByLabel("Klinie appearance").selectOption("copper");
  await page.getByLabel("Dog appearance").selectOption("ivory");
  await page.getByRole("button",{ name:"Close settings" }).click();
  let modelRequests=0;
  page.on("request", r=>{if(r.method()==="POST"&&new URL(r.url()).pathname.startsWith("/api/conversations")) modelRequests++;});
  const composer=page.getByRole("textbox",{name:"Message Klinie"});
  const studio=page.getByRole("dialog",{name:"Music video studio"});
  await composer.fill("Can you make me a music video Klin?");
  await page.getByRole("button", { name:"Open music video studio" }).click();
  await studio.waitFor();
  await studio.getByRole("button",{name:"Close studio"}).click();
  const request="Can u make a video of me dancing in an alien arcade and make a song for it?";
  await composer.fill(request);
  await page.getByRole("button", { name:"Send message" }).click();
  await studio.waitFor();
  assert.equal(new URL(page.url()).pathname,"/chat");
  assert.equal(await studio.getByLabel("Style").inputValue(),"electronic");
  for(const field of ["Front photo","Back photo","Left side photo","Right side photo","Your dance video"]){await studio.getByLabel(field).waitFor();}
  await studio.getByRole("button",{name:"Record my voice"}).waitFor();
  await studio.getByRole("button",{name:"Make soundtrack"}).waitFor();
  assert.equal(modelRequests,0);
  const output=process.env.KLIN_QA_VISUAL_OUTPUT;
  if(output){
   assert(output.startsWith("/"));
   await page.screenshot({path:output+"/signed-in-studio.png"});
   await studio.getByRole("checkbox",{name:/I have permission/}).check();
   await studio.getByLabel("Front photo").setInputFiles(output+"/fixture.png");
   await studio.getByLabel("Your dance video").setInputFiles(output+"/fixture.mov");
   await studio.getByLabel("Video title (optional)").fill("Alien arcade");
   await studio.getByRole("button",{name:"Make soundtrack"}).click();
   const song=studio.getByRole("link",{name:"Download soundtrack"});
   await song.waitFor();
   await studio.getByRole("button",{name:"Create music video"}).click();
   const downloadLink=studio.getByRole("link",{name:"Download music video"});
   await downloadLink.waitFor({timeout:35000});
   for(const link of [song,downloadLink]){
    const [download]=await Promise.all([page.waitForEvent("download"),link.click()]);
    await download.saveAs(output+"/authenticated-"+download.suggestedFilename());
   }
   assert.deepEqual(await studio.getByLabel("Your music video").evaluate(v=>[v.videoWidth,v.videoHeight]),[640,360]);
   assert.equal(await studio.locator("progress").evaluate(el=>el.value),100);
  }
  assert.equal(modelRequests,0);
  await studio.getByRole("button",{name:"Close studio"}).click();
  assert.equal(await composer.inputValue(),request);
 if(process.env.KLIN_QA_VERIFY_MUSIC_API==="YES"){
  await page.getByRole("button",{name:"Continue a recent chat"}).click();
  await page.getByRole("button",{name:"Synthetic music test",exact:true}).click();
  await page.getByText("Scene 1: An astronaut enters the arcade.",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Create music video from this request"}).click();
  await studio.getByLabel("Your dance video").waitFor();
  await studio.getByRole("button",{name:"Close studio"}).click();
  assert.equal(modelRequests,0);
 }
  await open(second);
  assert.equal(await voice.inputValue(),"device");
  assert.equal(await page.getByLabel("Klinie appearance").inputValue(),"classic");
  assert.equal(await page.getByLabel("Dog appearance").inputValue(),"classic");
  await open(first);
  assert.equal(await voice.inputValue(),"aura-2-luna-en");
  assert.equal(await page.getByLabel("Klinie appearance").inputValue(),"copper");
  assert.equal(await page.getByLabel("Dog appearance").inputValue(),"ivory");
 } finally { await browser.close(); }
}

try{
 const a=await register(),b=await register();
 const first=await login(a),second=await login(b);
 assert.equal(await setVoice(null,a.id,"aura-2-arcas-en"),401);
 assert.equal(await setVoice(first,a.id,"aura-2-arcas-en","https://fixture.invalid"),403);
 assert.equal(await setVoice(second,a.id,"aura-2-luna-en"),403);
 assert.equal(await setVoice(first,a.id,"unauthorized-voice"),400);
 assert.equal(await setVoice(first,a.id,"aura-2-arcas-en"),200);
 assert.equal(await setVoice(second,b.id,"device"),200);
 assert.equal((await first.auth.auth.signOut({scope:"local"})).error,null);
 const reconnected=await login(a);
 const firstProfile=await reconnected.auth.auth.getUser(),secondProfile=await second.auth.auth.getUser();
 assert.equal(firstProfile.data.user.user_metadata.klin_voice,"aura-2-arcas-en");
 assert.equal(secondProfile.data.user.user_metadata.klin_voice,"device");
 const musicRouteVerified=process.env.KLIN_QA_VERIFY_MUSIC_API==="YES";
 if(musicRouteVerified)await verifyMusicRoute(reconnected,second);
 const mobileChatVerified = Boolean(process.env.KLIN_QA_PLAYWRIGHT_MODULE);
 if (mobileChatVerified) await verifyMobileChat(reconnected, second);
 await reconnected.auth.auth.signOut({scope:"local"});
 await second.auth.auth.signOut({scope:"local"});
 console.log(JSON.stringify({syntheticAccounts:2,realAuth:true,savedAcrossSignIn:true,accountSwitchDenied:true,foreignOriginDenied:true,anonymousDenied:true,mobileChatVerified,musicRouteVerified}));
}finally{ for(const account of accounts)await admin.auth.admin.deleteUser(account.id); }
