import AppShell from "@/components/layout/AppShell";
import AdsStudio from "@/components/ads/AdsStudio";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function AdsPage(){
 const user=await requireAuthenticatedUser();
 return <AppShell userEmail={user.email??""}><AdsStudio verified={Boolean(user.email_confirmed_at)}/></AppShell>;
}
