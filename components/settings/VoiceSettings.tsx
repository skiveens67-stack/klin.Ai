"use client";
import { useEffect, useRef, useState } from "react";
import { ACCOUNT_VOICES, VOICE_PREVIEW_TEXT } from "@/lib/chat-preferences";
import { playOnlineVoice, unlockVoicePlayer } from "@/lib/klin-voice-playback";

export default function VoiceSettings({ current, available }: { current: string; available: string[] }) {
  const [selected, select] = useState(current);
  const [saved, setSaved] = useState(current);
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [status, setStatus] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => { abort.current?.abort(); }, []);

  async function preview() {
    if (previewing) { abort.current?.abort(); return; }
    const player = audio.current;
    if (!player) return;
    setStatus("");
    setPreviewing(true);
    const controller = new AbortController();
    abort.current = controller;
    try {
      if (selected === "device") {
        const speech = window.speechSynthesis;
        if (!speech) throw new Error("This browser has no device voice.");
        await new Promise<void>((resolve, reject) => {
          const sample = new SpeechSynthesisUtterance(VOICE_PREVIEW_TEXT);
          sample.onend = () => resolve();
          sample.onerror = () => reject(new Error("Device voice could not play."));
          controller.signal.addEventListener("abort", () => { speech.cancel(); resolve(); }, { once: true });
          speech.speak(sample);
        });
      } else {
        unlockVoicePlayer(player);
        await playOnlineVoice(player, { text: VOICE_PREVIEW_TEXT, voice: selected, preview: true }, controller.signal);
      }
    } catch (error) {
      if (!controller.signal.aborted) setStatus(error instanceof Error ? error.message : "Voice preview failed.");
    } finally {
      setPreviewing(false);
    }
  }

  async function save() {
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/voice/preferences", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voice: selected }),
      });
      const result = await response.json() as { voice?: string; error?: string };
      if (!response.ok || result.voice !== selected) throw new Error(result.error || "Unable to save your voice.");
      setSaved(selected);
      setStatus("Voice saved to your account.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to save your voice.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="profile-card" aria-labelledby="voice-heading">
    <h1 id="voice-heading">Voice</h1>
    <fieldset disabled={busy || previewing} className="klin-voice-options">
      <legend>Choose your voice</legend>
      {ACCOUNT_VOICES.map(voice => <label key={voice.id}>
        <input type="radio" name="voice" value={voice.id} checked={selected === voice.id}
          disabled={!available.includes(voice.id)} onChange={() => { select(voice.id); setStatus(""); }} />
        <span>{voice.label}<small>{available.includes(voice.id) ? voice.description : "Unavailable"}</small></span>
      </label>)}
    </fieldset>
    <div className="klin-voice-actions">
      <button type="button" disabled={!available.includes(selected)} onClick={() => void preview()}>{previewing ? "Stop preview" : "Play preview"}</button>
      <button type="button" disabled={busy || previewing || !available.includes(selected) || selected === saved} onClick={() => void save()}>{busy ? "Saving…" : "Save voice"}</button>
    </div>
    <p role="status">{status}</p>
    <audio ref={audio} preload="none" />
  </section>;
}
