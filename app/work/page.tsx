import AppShell from "@/components/layout/AppShell";
import CleanWork from "@/components/home/CleanWork";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function WorkPage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><CleanWork/></AppShell>;}
