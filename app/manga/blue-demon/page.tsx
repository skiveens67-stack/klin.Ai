import AppShell from "@/components/layout/AppShell";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
import {notFound} from "next/navigation";
import {BLUE_DEMON_CHAPTERS} from "@/lib/blue-demon-manuscript";
import {canPreviewManga} from "@/lib/blue-demon-policy";
import BlueDemonReader from "@/components/workspace/BlueDemonReader";
export const dynamic="force-dynamic";
export default async function BlueDemonPage(){
 if(process.env.VERCEL_ENV==="production"||process.env.KLIN_LIFE_PREVIEW_ENABLED!=="true")notFound();
 const user=await requireAuthenticatedUser();
 // No age-verification provider yet. Never serialize adult panel scripts to the client.
 const chapters=BLUE_DEMON_CHAPTERS.map(c=>({number:c.number,title:c.title,rating:c.rating,summary:c.summary,panels:canPreviewManga(c.rating,false)?c.panels:[]}));
 return <AppShell userEmail={user.email??""}><BlueDemonReader chapters={chapters}/></AppShell>;
}
