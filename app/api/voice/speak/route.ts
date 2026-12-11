import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {voicePlainText} from "@/lib/klin-voice-text";
import {accountVoice, isOriginalVoice, voiceModel, VOICE_PREVIEW_TEXT} from "@/lib/chat-preferences";
import {originalVoiceId, reserveVoiceCharacters} from "@/lib/klin-elevenlabs";
import { hasTrustedOrigin, readLimitedJson } from "@/lib/request-security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) {
    return NextResponse.json({ error: "Untrusted request origin." }, { status: 403 });
  }

  const parsed = await readLimitedJson(request, 24 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Invalid speech request." }, { status: 400 });
  }

  const input = parsed.value as Record<string, unknown>;
  if (Object.keys(input).some((key) => key !== "text" && key !== "voice" && key !== "preview")) {
    return NextResponse.json({ error: "Unexpected speech request field." }, { status: 400 });
  }
  if (typeof input.text !== "string" || input.text.trim().length < 1 || input.text.length > 5000) {
    return NextResponse.json({ error: "Text must be 1–5,000 characters." }, { status: 400 });
  }
  if (input.preview !== undefined && (input.preview !== true || input.text !== VOICE_PREVIEW_TEXT)) {
    return NextResponse.json({ error: "Invalid voice preview." }, { status: 400 });
  }
  const requestedVoice = accountVoice(input.voice);
  if (input.voice !== undefined && !requestedVoice || requestedVoice === "device") {
    return NextResponse.json({ error: "Select a supported online voice." }, { status: 400 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Sign in to use voice playback." }, { status: 401 });
    }

    const speech = voicePlainText(input.text);
    if (!speech) return NextResponse.json({error:"No speakable text."},{status:400});
    const selected = input.preview ? requestedVoice : accountVoice(user.user_metadata.klin_voice) ?? requestedVoice;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25000)]);
    if (isOriginalVoice(selected)) {
      const providerId = originalVoiceId(selected);
      if (!providerId || !process.env.ELEVENLABS_API_KEY) {
        return NextResponse.json({ error: "This voice is currently unavailable." }, { status: 503 });
      }
      if (selected !== requestedVoice) {
        return NextResponse.json({ error: "Your voice settings changed. Refresh and try again." }, { status: 409 });
      }
      const reservation = await reserveVoiceCharacters(speech, signal);
      if (reservation !== "reserved") {
        return NextResponse.json({ error: reservation === "limited" ? "Voice capacity is used up for today." : "Voice capacity is unavailable." }, { status: reservation === "limited" ? 429 : 503 });
      }
      const upstream = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${providerId}/stream?output_format=mp3_44100_128`, {
        method: "POST",
        headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY.trim(), "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({ text: speech, model_id: "eleven_flash_v2_5" }),
        redirect: "error",
        signal,
        cache: "no-store",
      });
      if (!upstream.ok) {
        await upstream.body?.cancel();
        return NextResponse.json({ error: "The selected voice is temporarily unavailable." }, { status: upstream.status === 429 ? 429 : 502 });
      }
      return audioResponse(upstream, "elevenlabs");
    }
    if (selected === "device" || isOriginalVoice(requestedVoice)) {
      return NextResponse.json({ error: "Your voice settings changed. Refresh and try again." }, { status: 409 });
    }
    const apiKey = process.env.DEEPGRAM_API_KEY || process.env.deepgram_api_key;
    if (!apiKey) {
      return NextResponse.json({ error: "Deepgram is not configured on this deployment." }, { status: 503 });
    }

    const model = voiceModel(selected);
    const upstream = await fetch("https://api.deepgram.com/v1/speak?encoding=mp3&model="+model, {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: speech }),
      signal,
      redirect: "error",
      cache: "no-store",
    });

    if (!upstream.ok) {
      await upstream.body?.cancel();
      return NextResponse.json({
        error: upstream.status === 401 || upstream.status === 403
          ? "Deepgram rejected the configured API key."
          : upstream.status === 429
            ? "Deepgram is rate-limiting requests. Wait a moment and try again."
            : "Deepgram could not generate speech for this response.",
      }, { status: upstream.status === 429 ? 429 : 502 });
    }

    return audioResponse(upstream, "deepgram");
  } catch {
    return NextResponse.json({ error: "Speech generation timed out or the service could not be reached." }, { status: 503 });
  }
}

async function audioResponse(upstream: Response, provider: string) {
  const mediaType = upstream.headers.get("content-type")?.split(";")[0]?.trim();
  if (!upstream.body || mediaType !== "audio/mpeg" || upstream.headers.get("content-length") === "0") {
    await upstream.body?.cancel();
    return NextResponse.json({ error: "The voice service returned invalid audio." }, { status: 502 });
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Klin-Voice-Provider": provider,
    },
  });
}
