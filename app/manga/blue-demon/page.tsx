import AppShell from "@/components/layout/AppShell";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
import {qaOwner} from "@/lib/klin-qa-owner";
import {notFound} from "next/navigation";
import {createHash} from "node:crypto";
import {BLUE_DEMON_CHAPTER_PLAN} from "@/lib/blue-demon-pages";
import BlueDemonProduction from "@/components/workspace/BlueDemonProduction";
export const dynamic="force-dynamic";
function pageId(owner:string,chapter:number,page:number){
 const h=createHash("sha256").update("blue-demon-v1:"+owner+":"+chapter+":"+page).digest("hex");
 return h.slice(0,8)+"-"+h.slice(8,12)+"-4"+h.slice(13,16)+"-a"+h.slice(17,20)+"-"+h.slice(20,32);
}
export default async function Page(){
 if(process.env.VERCEL_ENV==="production"||process.env.KLIN_LIFE_PREVIEW_ENABLED!=="true")notFound();
 const user=await requireAuthenticatedUser("/manga/blue-demon");
 const owner=await qaOwner(true);
 const jobIds=owner&&owner.id===user.id?BLUE_DEMON_CHAPTER_PLAN.map((c,i)=>c.pages.map((_,j)=>pageId(user.id,i+1,j+1))):null;
 return <AppShell userEmail={user.email??""}><BlueDemonProduction jobIds={jobIds} profileKey={createHash("sha256").update("blue-demon-reader:"+user.id).digest("hex").slice(0,32)} artProductionEnabled={process.env.BLUE_DEMON_ART_PRODUCTION_ENABLED==="true"}/></AppShell>;
}
