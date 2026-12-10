import AppShell from "@/components/layout/AppShell";
import KlinChatPlugins from "@/components/workspace/KlinChatPlugins";
import {requireAuthenticatedUser} from "@/lib/supabase/require-user";
export const dynamic="force-dynamic";
export default async function ChatPluginsPage(){const user=await requireAuthenticatedUser();return <AppShell userEmail={user.email??""}><KlinChatPlugins/></AppShell>}
