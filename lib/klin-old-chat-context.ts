import "server-only";
import type {createSupabaseServerClient} from "@/lib/supabase/server";
type Client=Awaited<ReturnType<typeof createSupabaseServerClient>>;
const common=new Set("what where when which who how why can could would should does did have has had was were are the and for with from about into this that these those your you my mine our tell show please make create remember recall previous earlier old past chat chats conversation conversations history check view access retrieve review search look said asked know want need like".split(" "));
function words(s:string){return [...new Set((s.toLowerCase().match(/[a-z0-9\u00c0-\uffff]{3,}/gu)||[]).filter(w=>!common.has(w)))].slice(0,40)}
const privateContent=/\b(?:password|passcode|secret key|api key|access token|bearer token|credit card|social security|bank account|private key|recovery phrase|seed phrase|verification code)\b|\b(?:sk-[a-z0-9_-]{12,}|klin_sk_[a-f0-9]+)\b/i;
export async function relevantOldChats(db:Client,userId:string,currentId:string,query:string){
 if(privateContent.test(query))return "";
 const terms=words(query);
 const explicit=/\b(?:remember|recall|earlier|previous|past chats?|old chats?|chat history|last chat|last time|other conversation|what did i|what have i|we discussed)\b/i.test(query);
 if(!terms.length&&!explicit)return "";
 // Read only the signed-in user's own unarchived conversations; never use an admin client.
 const {data:chats,error}=await db.from("conversations").select("id,title,updated_at").eq("user_id",userId).eq("assistant_key","klinie").neq("id",currentId).is("archived_at",null).order("updated_at",{ascending:false}).limit(explicit?30:12);
 if(error||!chats?.length)return "";
 const {data:rows,error:readError}=await db.from("messages").select("conversation_id,content,created_at,metadata").eq("user_id",userId).in("conversation_id",chats.map(c=>c.id)).eq("role","user").order("created_at",{ascending:false}).limit(explicit?150:48);
 if(readError||!rows?.length)return "";
 const titles=new Map(chats.map(c=>[c.id,c.title]));
 const ranked=rows.filter(r=>typeof r.content==="string"&&!r.metadata?.account_lookup&&!r.metadata?.attachments?.length&&!privateContent.test(r.content))
 .map((r,i)=>{const w=new Set(words(r.content+" "+(titles.get(r.conversation_id)||"")));return {r,i,score:terms.filter(t=>w.has(t)).length}})
 .filter(x=>x.score>0||(explicit&&terms.length===0)).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,8);
 return ranked.map(({r})=>JSON.stringify({date:r.created_at,chat:privateContent.test(String(titles.get(r.conversation_id)||""))?"Past chat":String(titles.get(r.conversation_id)||"Past chat").slice(0,100),user_message:r.content.slice(0,700)})).join("\n").slice(0,6500);
}
