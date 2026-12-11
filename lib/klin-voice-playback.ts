type SpeechRequest = { text: string; voice: string; preview?: true };

export function browserAudioContext() {
  return window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

// WebKit grants autoplay per element. Prime the exact element we'll reuse
// from the initiating tap, before awaiting network or microphone permission.
export function unlockVoicePlayer(player: HTMLAudioElement) {
  const wav = new Uint8Array(1644);
  wav.set([82,73,70,70,100,6,0,0,87,65,86,69,102,109,116,32,16,0,0,0,1,0,1,0,64,31,0,0,128,62,0,0,2,0,16,0,100,97,116,97,64,6,0,0]);
  const url = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
  player.src = url;
  void player.play().catch(() => {}).finally(() => URL.revokeObjectURL(url));
}

function audioEvent(target: EventTarget, done: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    function cleanup() {
      target.removeEventListener(done, success);
      target.removeEventListener("error", failure);
      signal.removeEventListener("abort", abort);
    }
    function success() { cleanup(); resolve(); }
    function failure() { cleanup(); reject(new Error("Audio playback failed.")); }
    function abort() { cleanup(); reject(signal.reason); }
    if (signal.aborted) return abort();
    target.addEventListener(done, success, { once: true });
    target.addEventListener("error", failure, { once: true });
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function playOnlineVoice(player: HTMLAudioElement, request: SpeechRequest, signal: AbortSignal) {
  const controller = new AbortController();
  const bounded = AbortSignal.any([signal, controller.signal, AbortSignal.timeout(65000)]);
  const response = await fetch("/api/voice/speak", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal: bounded,
    cache: "no-store",
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(result.error || "Speech is temporarily unavailable.");
  }
  let url: string | undefined;
  try {
    // MP3 MediaSource is available on some desktop browsers. Safari can use
    // the same gesture-primed player with the completed audio file.
    const source = response.body && typeof MediaSource !== "undefined" &&
      MediaSource.isTypeSupported("audio/mpeg") ? new MediaSource() : null;
    if (!source || !response.body) {
      const audio = await response.blob();
      if (!audio.size) throw new Error("The voice service returned empty audio.");
      player.src = url = URL.createObjectURL(audio);
      await Promise.all([audioEvent(player, "ended", bounded), player.play()]);
      return;
    }
    const opened = audioEvent(source, "sourceopen", bounded);
    player.src = url = URL.createObjectURL(source);
    await opened;
    const buffer = source.addSourceBuffer("audio/mpeg");
    const reader = response.body.getReader();
    async function appendAudio() {
      try {
        for (;;) {
          const next = await reader.read();
          if (next.done) break;
          buffer.appendBuffer(next.value);
          await audioEvent(buffer, "updateend", bounded);
        }
        if (!buffer.buffered.length) throw new Error("The voice service returned empty audio.");
        source?.endOfStream();
      } finally {
        reader.releaseLock();
      }
    }
    await Promise.all([audioEvent(player, "ended", bounded), appendAudio(), player.play()]);
  } finally {
    controller.abort();
    if (url) {
      if (player.src === url) {
        player.pause();
        player.removeAttribute("src");
        player.load();
      }
      URL.revokeObjectURL(url);
    }
  }
}
