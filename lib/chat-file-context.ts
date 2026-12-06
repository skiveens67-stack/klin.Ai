import "server-only";
import {createSupabaseAdminClient} from "@/lib/supabase/admin";
import {CHAT_FILE_BUCKET,CHAT_FILE_COUNT,isTextFile,validFileId,type ChatAttachment} from "@/lib/chat-files";
type FileRow=ChatAttachment&{path:string;status:string};
export async function loadChatAttachments(userId:string,ids:string[]):Promise<FileRow[]>{
 if(!ids.length)return [];
 const db=createSupabaseAdminClient();
 const {data,error}=await db.from("klin_chat_files").select("id,name,mime,size_bytes,path,status").eq("user_id",userId).eq("status","ready").in("id",ids);
 if(error)throw Error("Unable to read attachments.");
 return (data??[]) as FileRow[];
}
export function attachmentMetadata(rows:FileRow[]):ChatAttachment[]{return rows.map(({id,name,mime,size_bytes})=>({id,name,mime,size_bytes}));}
export function priorAttachmentIds(messages:{metadata?:unknown}[]):string[]{
 const ids=new Set<string>();
 for(const m of messages){const metadata=m.metadata;if(!metadata||typeof metadata!=="object")continue;const a=(metadata as {attachments?:unknown}).attachments;if(!Array.isArray(a))continue;for(const f of a){if(f&&validFileId(f.id))ids.add(f.id);if(ids.size>=CHAT_FILE_COUNT)return [...ids];}}
 return [...ids];
}
export async function fileContext(rows:FileRow[]):Promise<string>{
 if(!rows.length)return "[]";
 const db=createSupabaseAdminClient();let remaining=24000;const context=[];
 for(const f of rows){
 const item={name:f.name,mime:f.mime,size_bytes:f.size_bytes};
 if(!isTextFile(f.mime)||f.size_bytes>131072||remaining<=0){context.push({...item,status:"stored_only",reason:isTextFile(f.mime)?"Text analysis size or context limit exceeded.":"This format is not currently readable by the chat model."});continue;}
 try{const {data,error}=await db.storage.from(CHAT_FILE_BUCKET).download(f.path);if(error||!data||data.size!==f.size_bytes)throw Error("Read failed");const bytes=await data.arrayBuffer();const decoded=new TextDecoder("utf-8",{fatal:true}).decode(bytes);if(decoded.includes("\u0000"))throw Error("Binary data");const excerpt=decoded.slice(0,Math.min(12000,remaining));remaining-=excerpt.length;context.push({...item,status:"text_available",truncated:excerpt.length<decoded.length,text:excerpt});}catch{context.push({...item,status:"unreadable",reason:"Could not decode this file as UTF-8 text."});}
 }
 return JSON.stringify(context);
}

export async function imageContext(rows:FileRow[]){
 if(!rows.length)return {parts:[],included:[]};
 const db=createSupabaseAdminClient();const parts:Array<{type:"image_url";image_url:{url:string}}>=[];const included:string[]=[];let remaining=4*1024*1024;
 for(const f of rows){if(parts.length>=2||f.size_bytes>remaining||!["image/jpeg","image/png","image/webp"].includes(f.mime))continue;
 try{const {data,error}=await db.storage.from(CHAT_FILE_BUCKET).download(f.path);if(error||!data||data.size!==f.size_bytes)continue;const b=Buffer.from(await data.arrayBuffer());const valid=f.mime==="image/jpeg"?b[0]===255&&b[1]===216&&b[2]===255:f.mime==="image/png"?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WEBP";if(!valid)continue;parts.push({type:"image_url",image_url:{url:"data:"+f.mime+";base64,"+b.toString("base64")}});included.push(f.name);remaining-=b.length;}catch{/* unavailable image */}}
 return {parts,included};
}
