import AppShell from "@/components/layout/AppShell";
import VoiceSettings from "@/components/settings/VoiceSettings";
import { ACCOUNT_VOICES, accountVoice, isOriginalVoice } from "@/lib/chat-preferences";
import { originalVoiceId, voiceBudgetConfigured } from "@/lib/klin-elevenlabs";
import { requireAuthenticatedUser } from "@/lib/supabase/require-user";

export const dynamic = "force-dynamic";

export default async function VoicePage() {
  const user = await requireAuthenticatedUser();
  const available = ACCOUNT_VOICES.filter(({ id }) => {
    if (id === "device") return true;
    if (isOriginalVoice(id)) return originalVoiceId(id) && voiceBudgetConfigured();
    return Boolean(process.env.DEEPGRAM_API_KEY || process.env.deepgram_api_key);
  }).map(voice => voice.id);
  return <AppShell userEmail={user.email ?? ""}>
    <main className="klin-voice-settings">
      <VoiceSettings current={accountVoice(user.user_metadata.klin_voice) ?? "device"} available={available} />
    </main>
  </AppShell>;
}
