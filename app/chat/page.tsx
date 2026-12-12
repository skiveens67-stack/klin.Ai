import {isPreviewOwner} from "@/lib/klin-preview-owner";
import AppShell from "@/components/layout/AppShell";
import KlinieChat from "@/components/chat/KlinieChat";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";
import {validVoice} from "@/lib/chat-preferences";
import {CompanionAppearance} from "@/components/companion/CompanionAppearance";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const user=await requireAuthenticatedUser();
  const voice=user.user_metadata.klin_voice;
  return <CompanionAppearance key={user.id} accountId={user.id}><AppShell userEmail={user.email??""}><KlinieChat privateTest={isPreviewOwner(user)} accountId={user.id} initialVoice={validVoice(voice)?voice:undefined} /></AppShell></CompanionAppearance>;
}
