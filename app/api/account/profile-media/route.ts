import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasTrustedOrigin } from "@/lib/request-security";
export const dynamic="force-dynamic";
const bucket="klin-user-assets",max=3*1024*1024;
const types:Record<string,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","video/mp4":"mp4","video/webm":"webm"};
function signature(bytes:Uint8Array,mime:string){
 const str=(a:number,b:number)=>String.fromCharCode(...bytes.slice(a,b));
 if(mime==="image/jpeg")return bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(mime==="image/png")return [137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x);
 if(mime==="image/webp")return str(0,4)==="RIFF"&&str(8,12)==="WEBP";
 if(mime==="video/mp4")return str(4,8)==="ftyp";
 return mime==="video/webm"&&[26,69,223,163].every((x,i)=>bytes[i]===x);
}
const reply=(body:Record<string,unknown>,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){
 try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const db=createSupabaseAdminClient();
 const {data,error:read}=await db.from("klin_profile_media").select("id,status,mime_type,reason,created_at,storage_path").eq("user_id",user.id).order("created_at",{ascending:false}).limit(1).maybeSingle();if(read)throw read;
 let url:string|null=null;
 if(data?.status==="approved"){const signed=await db.storage.from(bucket).createSignedUrl(data.storage_path,300);url=signed.data?.signedUrl??null;}
 return reply({media:data?{id:data.id,status:data.status,mime_type:data.mime_type,reason:data.reason,created_at:data.created_at,url}:null});
 }catch{return reply({error:"Profile media is unavailable."},503);}
}
export async function POST(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const mime=(request.headers.get("content-type")??"").split(";")[0];if(!Object.prototype.hasOwnProperty.call(types,mime))return reply({error:"Choose a JPG, PNG, WebP, MP4 or WebM file."},415);
 const length=Number(request.headers.get("content-length"));if(length>max)return reply({error:"Profile media must be 3 MB or smaller."},413);
 if(!request.body)return reply({error:"Select a file."},400);
 const reader=request.body.getReader();const chunks:Uint8Array[]=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();return reply({error:"Profile media must be 3 MB or smaller."},413);}chunks.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 if(size<16||!signature(bytes,mime))return reply({error:"File format could not be verified."},415);
 const db=createSupabaseAdminClient();
 const {count,error:countError}=await db.from("klin_profile_media").select("id",{count:"exact",head:true}).eq("user_id",user.id).gte("created_at",new Date(Date.now()-86400000).toISOString());
 if(countError)throw countError;if((count??0)>=5)return reply({error:"You can submit up to five profile uploads per day."},429);
 const id=crypto.randomUUID();const path="klin-moderated/profile/"+id+"."+types[mime];
 const {error:uploaded}=await db.storage.from(bucket).upload(path,bytes,{contentType:mime,upsert:false});if(uploaded)throw uploaded;
 const {error:insert}=await db.from("klin_profile_media").insert({id,user_id:user.id,storage_path:path,mime_type:mime});
 if(insert){await db.storage.from(bucket).remove([path]);throw insert;}
 return reply({message:"Uploaded privately. Your new profile media is awaiting moderator approval."},201);
 }catch{return reply({error:"Upload failed. Please try again."},503);}
}
export async function DELETE(request:Request){
 if(!hasTrustedOrigin(request))return reply({error:"Untrusted origin."},403);
 try{const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return reply({error:"Sign in required."},401);
 const db=createSupabaseAdminClient();const {error:write}=await db.from("klin_profile_media").update({status:"withdrawn"}).eq("user_id",user.id).in("status",["approved","pending"]);
 if(write)throw write;return reply({message:"Profile media removed from display."});
 }catch{return reply({error:"Could not remove profile media."},503);}
}
