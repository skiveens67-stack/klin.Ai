import {librarySvg} from "@/lib/klin-art-library";
import {photoById} from "@/lib/klin-photo-library";
import sharp from "sharp";
import {createSupabaseServerClient} from "@/lib/supabase/server";
export const dynamic="force-dynamic";
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;const photo=photoById(id);
 if(photo){
  try{
   const auth=await createSupabaseServerClient();const {data:{user},error}=await auth.auth.getUser();if(error||!user)return new Response("Sign in required",{status:401,headers:{"Cache-Control":"private, no-store"}});
   if(new URL(request.url).searchParams.get("credit")==="1")return Response.json({description:photo.description,author:photo.author,license:photo.license,licenseUrl:photo.licenseUrl,source:photo.source},{headers:{"Cache-Control":"private, no-store"}});
   // Fixed catalog only, no user URL or redirects. Limit upstream bytes and decoded dimensions.
   if(photo.localPath){const {readFile}=await import("node:fs/promises");const {join}=await import("node:path");const bytes=await readFile(join(process.cwd(),"data","klin-stock",photo.localPath));return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"image/jpeg","Cache-Control":"private, max-age=300","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}})}
   const r=await fetch(photo.url,{redirect:"error",signal:AbortSignal.timeout(12000),headers:{"User-Agent":"KlinPhotoLibrary/1.0 (support@klin.help)"},next:{revalidate:86400}});
   if(!r.ok||!r.body||!(r.headers.get("content-type")??"").startsWith("image/jpeg"))throw Error();
   const reader=r.body.getReader();const chunks:Uint8Array[]=[];let size=0;
   for(;;){const next=await reader.read();if(next.done)break;size+=next.value.length;if(size>12000000){await reader.cancel();throw Error()}chunks.push(next.value)}
   const bytes=Buffer.concat(chunks);if(bytes[0]!==255||bytes[1]!==216)throw Error();
   // Fit to a bounded size, strip metadata, and retain the entire photograph.
   const image=await sharp(bytes,{failOn:"warning",limitInputPixels:25000000}).rotate().resize({width:1200,height:1200,fit:"inside",withoutEnlargement:true}).jpeg({quality:88}).toBuffer();
   return new Response(new Uint8Array(image),{headers:{"Content-Type":"image/jpeg","Cache-Control":"private, max-age=300","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}});
  }catch{return new Response("Photo temporarily unavailable. See the credited original source.",{status:503,headers:{"Cache-Control":"no-store"}})}
 }
 // Historical messages retain their original images; never offer legacy drawings for new matches.
 const art=librarySvg(id);if(!art)return new Response("Not found",{status:404});
 return new Response(art,{headers:{"Content-Type":"image/svg+xml; charset=utf-8","Cache-Control":"public, max-age=86400","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'","X-Content-Type-Options":"nosniff"}});
}
