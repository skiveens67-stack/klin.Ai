import { redirect } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import KlinieChat from "@/components/chat/KlinieChat";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  let email = "";let privateTest=false;
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) redirect("/login");
    email = user.email ?? "";
    privateTest=process.env.VERCEL_ENV==="preview"&&user.id==="7b81bdb2-9003-41f7-9066-165fccc3ea38"&&Boolean(user.email_confirmed_at);
  } catch {
    redirect("/login?error=configuration");
  }
  return <AppShell userEmail={email}><KlinieChat privateTest={privateTest} /></AppShell>;
}
