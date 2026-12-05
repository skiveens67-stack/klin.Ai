import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {isPreviewOwner} from "@/lib/klin-preview-owner";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){
 try{const auth=await createSupabaseServerClient();const {data:{user}}=await auth.auth.getUser();if(!user)return reply({error:"Sign in required"},401);
 const db=createSupabaseAdminClient(),since=new Date(Date.now()-86400000).toISOString();
 const result=await Promise.all((["image","video"] as const).map(async kind=>{
 const cap=kind==="image"?(isPreviewOwner(user)?25:20):5;
 const {data,error,count}=await db.from("klin_media_generations").select("created_at",{count:"exact"}).eq("kind",kind).eq("own_key",false).in("state",["ready","reserved"]).gt("created_at",since).order("created_at",{ascending:true}).limit(60);
 if(error||count===null)throw Error("Allowance unavailable");
 return {kind,remaining:Math.max(0,cap-count),limit:cap,nextSlot:count>=cap&&data?.[count-cap]?new Date(Date.parse(data[count-cap].created_at)+86400000).toISOString():null};
 }));
 return reply({media:result,freeMessages:isPreviewOwner(user),providerStatus:"not_checked"});
 }catch{return reply({error:"Availability check unavailable"},503)}
}
