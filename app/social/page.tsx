import AppShell from "@/components/layout/AppShell";
import KlinSocialTesting from "@/components/testing/KlinSocialTesting";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function SocialPage(){
 const user=await requireAuthenticatedUser();
 return <AppShell userEmail={user.email??""}><KlinSocialTesting/></AppShell>;
}
