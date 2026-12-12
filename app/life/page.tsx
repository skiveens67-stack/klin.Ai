import AppShell from "@/components/layout/AppShell";
import KlinLife from "@/components/workspace/KlinLife";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
import {notFound} from "next/navigation";
export const dynamic="force-dynamic";
export default async function LifePage(){
 if(process.env.VERCEL_ENV==="production"||process.env.KLIN_LIFE_PREVIEW_ENABLED!=="true")notFound();
 const user=await requireAuthenticatedUser();
 return <AppShell userEmail={user.email??""}><KlinLife/></AppShell>;
}
