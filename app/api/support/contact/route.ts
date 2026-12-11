import { NextResponse } from "next/server";
import { hasTrustedOrigin, readLimitedJson } from "@/lib/request-security";
import { parseSupportMessage, sendSupportMessage } from "@/lib/klin-contact-form";
export const dynamic = "force-dynamic";
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted request origin."},403);
 const parsed=await readLimitedJson(request,32*1024);
 if(!parsed.ok)return reply({error:parsed.error},parsed.status);
 const result=parseSupportMessage(parsed.value);
 if(result.kind==="invalid")return reply({error:result.error},400);
 if(result.kind==="bot")return reply({sent:true});
 const sent=await sendSupportMessage(result.message,process.env);
 return reply(sent.body,sent.status);
}
