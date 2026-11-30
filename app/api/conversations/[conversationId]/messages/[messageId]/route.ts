import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {validFileId} from "@/lib/chat-files";
export const dynamic="force-dynamic";
export async function POST(request:Request,context:{params:Promise<{conversationId:string;messageId:string}>}){
 if(!hasTrustedOrigin(request))return NextResponse.json({error:"Untrusted origin."},{status:403});
 try{
 const {conversationId,messageId}=await context.params;if(!validFileId(conversationId)||!validFileId(messageId))return NextResponse.json({error:"Invalid message."},{status:400});
 const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return NextResponse.json({error:"Sign in required."},{status:401});
 const p=await readLimitedJson(request,4096);if(!p.ok)return NextResponse.json({error:p.error},{status:p.status});const body=p.value as {action?:string;rating?:string|null};
 const db=createSupabaseAdminClient();const {data:m,error:readError}=await db.from("messages").select("id,role,metadata").eq("id",messageId).eq("conversation_id",conversationId).eq("user_id",user.id).maybeSingle();
 if(readError||!m)return NextResponse.json({error:"Message not found."},{status:404});
 if(body.action==="delete"){
 const {error:e}=await db.from("messages").delete().eq("id",messageId).eq("conversation_id",conversationId).eq("user_id",user.id);if(e)return NextResponse.json({error:"Could not delete message."},{status:503});
 return NextResponse.json({ok:true});
 }
 if(body.action==="feedback"&&m.role==="assistant"&&(body.rating==="like"||body.rating==="dislike"||body.rating===null)){
 const metadata={...(m.metadata||{}),feedback:body.rating};
 const {error:e}=await db.from("messages").update({metadata}).eq("id",messageId).eq("conversation_id",conversationId).eq("user_id",user.id);if(e)return NextResponse.json({error:"Could not save feedback."},{status:503});
 return NextResponse.json({ok:true,feedback:body.rating});
 }
 return NextResponse.json({error:"Unsupported action."},{status:400});
 }catch{return NextResponse.json({error:"Message action unavailable."},{status:503});}
}
