import Link from "next/link";
import AppShell from "@/components/layout/AppShell";
import MemoryManager from "@/components/settings/MemoryManager";
import {brainMemoryQaOnly} from "@/lib/klin-lab-memory";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function MemoryPage(){
 const user=await requireAuthenticatedUser();
 if(brainMemoryQaOnly())return <div style={{maxWidth:760,margin:"2rem auto",padding:"1rem"}}><Link href="/testing/brain">Back to the brain lab</Link><MemoryManager/></div>;
 return <AppShell userEmail={user.email??""}><MemoryManager/></AppShell>;
}
