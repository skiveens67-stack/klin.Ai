import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
export const dynamic="force-dynamic";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return new Response("Sign in required",{status:401});
  const {id}=await params;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return new Response("Not found",{status:404});
  const db=createSupabaseAdminClient();const {data,error:lookup}=await db.from("klin_media_generations").select("mime,size_bytes").eq("id",id).eq("user_id",user.id).eq("kind","image").eq("state","ready").maybeSingle();
  if(lookup||!data||!["image/png","image/jpeg"].includes(data.mime)||!data.size_bytes||data.size_bytes>25000000)return new Response("Not found",{status:404});
  const blob=await db.storage.from("klin-generated-media").download(user.id+"/"+id);
  if(blob.error||!blob.data||blob.data.size!==data.size_bytes)return new Response("Not found",{status:404});
  return new Response(blob.data,{headers:{"Content-Type":data.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}});
 }catch{return new Response("Unavailable",{status:503});}
}
