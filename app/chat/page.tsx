import {isPreviewOwner} from "@/lib/klin-preview-owner";
import AppShell from "@/components/layout/AppShell";
import KlinieChat from "@/components/chat/KlinieChat";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const user=await requireAuthenticatedUser();
  return <AppShell userEmail={user.email??""}><KlinieChat key={user.id} privateTest={isPreviewOwner(user)} accountId={user.id} /></AppShell>;
}
