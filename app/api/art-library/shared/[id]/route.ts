import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
export const dynamic="force-dynamic";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return new Response("Sign in required",{status:401});
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return new Response("Not found",{status:404});
 const db=createSupabaseAdminClient();const {data,error:lookup}=await db.from("klin_shared_art").select("source_user_id,source_image_id").eq("id",id).is("revoked_at",null).maybeSingle();if(lookup||!data)return new Response("Not found",{status:404});
 const media=await db.from("klin_media_generations").select("mime").eq("id",data.source_image_id).eq("user_id",data.source_user_id).eq("state","ready").eq("kind","image").maybeSingle();if(media.error||!media.data||!["image/png","image/jpeg"].includes(media.data.mime))return new Response("Not found",{status:404});
 const blob=await db.storage.from("klin-generated-media").download(data.source_user_id+"/"+data.source_image_id);if(blob.error||!blob.data||blob.data.size>25000000)return new Response("Not found",{status:404});
 return new Response(blob.data,{headers:{"Content-Type":media.data.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}});
 }catch{return new Response("Unavailable",{status:503});}
}
