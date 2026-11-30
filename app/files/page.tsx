import AppShell from "@/components/layout/AppShell";
import ChatFileLibrary from "@/components/workspace/ChatFileLibrary";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function FilesPage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><ChatFileLibrary/></AppShell>}
