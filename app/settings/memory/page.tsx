import AppShell from "@/components/layout/AppShell";
import MemoryManager from "@/components/settings/MemoryManager";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function MemoryPage(){
 const user=await requireAuthenticatedUser();
 return <AppShell userEmail={user.email??""}><MemoryManager/></AppShell>;
}
