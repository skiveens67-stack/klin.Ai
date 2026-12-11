import {isPreviewOwner} from "@/lib/klin-preview-owner";
import { redirect } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import KlinieChat from "@/components/chat/KlinieChat";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { accountVoice } from "@/lib/chat-preferences";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  let email = "";let privateTest=false;
  let savedVoice: string | undefined;
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) redirect("/login");
    email = user.email ?? "";
    privateTest=isPreviewOwner(user);
    savedVoice=accountVoice(user.user_metadata.klin_voice);
  } catch {
    redirect("/login?error=configuration");
  }
  return <AppShell userEmail={email}><KlinieChat privateTest={privateTest} savedVoice={savedVoice} /></AppShell>;
}
