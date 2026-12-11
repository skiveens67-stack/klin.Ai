import { NextResponse } from "next/server";
import { accountVoice, isOriginalVoice } from "@/lib/chat-preferences";
import { originalVoiceId, voiceBudgetConfigured } from "@/lib/klin-elevenlabs";
import { hasTrustedOrigin, readLimitedJson } from "@/lib/request-security";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function PATCH(request: Request) {
  if (!hasTrustedOrigin(request)) return NextResponse.json({ error: "Untrusted origin." }, { status: 403 });
  const body = await readLimitedJson(request, 256);
  if (!body.ok) return NextResponse.json({ error: body.error }, { status: body.status });
  const input = body.value as { voice?: unknown } | null;
  const voice = accountVoice(input?.voice);
  if (!voice || !input || Object.keys(input).length !== 1) {
    return NextResponse.json({ error: "Select a listed voice." }, { status: 400 });
  }
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return NextResponse.json({ error: "Sign in to change your voice." }, { status: 401 });
    if (isOriginalVoice(voice) && (!originalVoiceId(voice) || !voiceBudgetConfigured())) {
      return NextResponse.json({ error: "This voice is currently unavailable." }, { status: 503 });
    }
    const updated = await supabase.auth.updateUser({ data: { klin_voice: voice } });
    if (updated.error) return NextResponse.json({ error: "Unable to save your voice." }, { status: 503 });
    return NextResponse.json({ voice });
  } catch {
    return NextResponse.json({ error: "Unable to save your voice." }, { status: 503 });
  }
}
