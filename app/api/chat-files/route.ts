import {NextResponse} from "next/server";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {hasTrustedOrigin,readLimitedJson} from "@/lib/request-security";
import {CHAT_FILE_BUCKET,CHAT_FILE_MAX,cleanFileName,fileMime,validFileId} from "@/lib/chat-files";
export const dynamic="force-dynamic";
const reply=(body:Record<string,unknown>,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(){
 try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const db=createSupabaseAdminClient();const {data,error:readError}=await db.from("klin_chat_files").select("id,name,mime,size_bytes,status,created_at").eq("user_id",user.id).neq("status","deleted").order("created_at",{ascending:false}).limit(10);
 if(readError)return reply({error:"Could not load files."},503);return reply({files:data??[]});
 }catch{return reply({error:"File service unavailable."},503);}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted request origin."},403);
 try{
 const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in to upload files."},401);
 const parsed=await readLimitedJson(request,4096);if(!parsed.ok)return reply({error:parsed.error},parsed.status);
 const b=parsed.value as Record<string,unknown>|null;if(!b||typeof b!=="object"||Array.isArray(b))return reply({error:"Invalid request."},400);
 const db=createSupabaseAdminClient();const storage=db.storage.from(CHAT_FILE_BUCKET);
 if(b.action==="reserve"){
 const name=typeof b.name==="string"?cleanFileName(b.name):"";const mime=fileMime(name);const size=b.size_bytes;
 if(!name||!mime||typeof size!=="number"||!Number.isSafeInteger(size)||size<1||size>CHAT_FILE_MAX)return reply({error:"Choose a supported file up to 25 MB."},400);
 const {data,error:reserveError}=await db.rpc("reserve_klin_chat_file",{p_user:user.id,p_name:name,p_mime:mime,p_size:size});
 if(reserveError||!data)return reply({error:"Upload limit reached or storage unavailable."},429);
 const f=data as {id:string;name:string;mime:string;size_bytes:number;path:string};
 const {data:signed,error:signError}=await storage.createSignedUploadUrl(f.path,{upsert:false});
 if(signError||!signed){await db.from("klin_chat_files").update({status:"deleted"}).eq("id",f.id).eq("user_id",user.id);return reply({error:"Could not prepare upload."},503);}
 return reply({file:{id:f.id,name:f.name,mime:f.mime,size_bytes:f.size_bytes},upload:{path:f.path,token:signed.token}},201);
 }
 if(!validFileId(b.id))return reply({error:"Choose a file."},400);
 const {data:f,error:readError}=await db.from("klin_chat_files").select("id,name,mime,size_bytes,path,status,created_at").eq("id",b.id).eq("user_id",user.id).maybeSingle();
 if(readError||!f||f.status==="deleted")return reply({error:"File not found."},404);
 if(b.action==="confirm"){
 const {data:info,error:infoError}=await storage.info(f.path);
 if(infoError||!info||Number(info.size)!==f.size_bytes||info.contentType!==f.mime)return reply({error:"Stored file does not match its registered size and type."},409);
 const {error:write}=await db.from("klin_chat_files").update({status:"ready"}).eq("id",f.id).eq("user_id",user.id).neq("status","deleted");
 if(write)return reply({error:"Could not confirm upload."},503);
 return reply({file:{id:f.id,name:f.name,mime:f.mime,size_bytes:f.size_bytes}});
 }
 if(b.action==="preview"){
 if(f.status!=="ready"||!["image/jpeg","image/png","image/webp","image/gif"].includes(f.mime))return reply({error:"Preview unavailable."},409);
 const {data:signed,error:signError}=await storage.createSignedUrl(f.path,300);
 if(signError||!signed)return reply({error:"Preview unavailable."},503);
 return reply({url:signed.signedUrl});
 }
 if(b.action==="download"){
 if(f.status!=="ready")return reply({error:"Upload not complete."},409);
 const {data:signed,error:signError}=await storage.createSignedUrl(f.path,60,{download:f.name});
 if(signError||!signed)return reply({error:"File is unavailable."},503);
 return reply({url:signed.signedUrl});
 }
 if(b.action==="delete"){
 // Keep pending reservations for the lifetime of any outstanding upload token.
 if(Date.now()-new Date(f.created_at).getTime()<7200000)return reply({error:"Files can be permanently deleted after their upload link expires (up to two hours)."},409);
 const {error:removeError}=await storage.remove([f.path]);if(removeError)return reply({error:"Could not remove file."},503);
 const {error:write}=await db.from("klin_chat_files").update({status:"deleted"}).eq("id",f.id).eq("user_id",user.id);
 if(write)return reply({error:"Could not update file status."},503);
 return reply({message:"File removed."});
 }
 return reply({error:"Unknown action."},400);
 }catch{return reply({error:"File service unavailable."},503);}
}
