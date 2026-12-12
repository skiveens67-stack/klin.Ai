import AppShell from "@/components/layout/AppShell";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
import {qaOwner} from "@/lib/klin-qa-owner";
import {notFound} from "next/navigation";
import {createHash} from "node:crypto";
import {MANGA_ORIGINALS,ORIGINAL_PAGES_PER_TITLE} from "@/lib/manga-originals";
import MangaOriginalReader from "@/components/workspace/MangaOriginalReader";
export const dynamic="force-dynamic";
function pageId(owner:string,slug:string,page:number){
 const h=createHash("sha256").update("klin-original-v1:"+owner+":"+slug+":"+page).digest("hex");
 return h.slice(0,8)+"-"+h.slice(8,12)+"-4"+h.slice(13,16)+"-a"+h.slice(17,20)+"-"+h.slice(20,32);
}
export default async function Page({params}:{params:Promise<{slug:string}>}){
 if(process.env.VERCEL_ENV==="production"||process.env.KLIN_LIFE_PREVIEW_ENABLED!=="true")notFound();
 const {slug}=await params,story=MANGA_ORIGINALS.find(s=>s.slug===slug);if(!story)notFound();
 const user=await requireAuthenticatedUser("/manga/originals/"+slug);const owner=await qaOwner(true);
 const jobIds=owner&&owner.id===user.id?Array.from({length:ORIGINAL_PAGES_PER_TITLE},(_,i)=>pageId(user.id,slug,i+1)):null;
 return <AppShell userEmail={user.email??""}><MangaOriginalReader story={story} jobIds={jobIds}/></AppShell>;
}
