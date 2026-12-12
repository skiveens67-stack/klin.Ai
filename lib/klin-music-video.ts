export const MUSIC_VIDEO_SECONDS = [8, 12, 20] as const;
export type MusicVideoStyle = "pop" | "electronic";
export type MusicVideoVisual = HTMLImageElement | HTMLVideoElement;

export function musicVideoRequest(text: string) {
  const command = text.trim().replace(/^(?:(?:hey\s+)?(?:klin(?:ie)?|clint)[,\s]+|please[,\s]+)+/i, "");
  return /^(?:(?:can|could|would)\s+you\s+|(?:can\s+i|i\s+want\s+to)\s+)?(?:make|create|produce|generate)\s+(?:me\s+)?(?:(?:a|an|my|the)\s+)?music[ -]+video\b/i.test(command);
}

export function musicTimeline(seconds: number, bpm: number, count: number) {
  const beats = Math.max(0, seconds) * bpm / 60;
  return { beat: beats % 1, scene: count ? Math.floor(beats / 4) % count : 0 };
}

export function recordingMime(types: readonly string[]) {
  return types.find(type => MediaRecorder.isTypeSupported(type)) ?? "";
}

function tone(context: AudioContext, target: AudioNode, frequency: number, start: number, duration: number, level: number, wave: OscillatorType) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = wave;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(level, start + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(target);
  oscillator.start(start);
  oscillator.stop(start + duration);
}

function soundtrack(context: AudioContext, target: AudioNode, start: number, duration: number, bpm: number, style: MusicVideoStyle) {
  const chords = [[48, 55, 60, 63], [44, 51, 56, 60], [51, 58, 63, 67], [46, 53, 58, 62]];
  const notes = (note: number) => 440 * 2 ** ((note - 69) / 12);
  const step = 30 / bpm;
  for (let i = 0; i * step < duration; i++) {
    const time = start + i * step;
    const chord = chords[Math.floor(i / 8) % chords.length];
    if (i % 2 === 0) tone(context, target, i % 4 === 0 ? 52 : 97, time, 0.20, 0.17, "sine");
    if (i % 4 === 0) tone(context, target, notes(chord[0] - 12), time, 0.34, 0.12, "triangle");
    tone(context, target, notes(chord[(i + 1) % chord.length] + 12), time, 0.27, 0.065, style === "pop" ? "triangle" : "square");
  }
}

function performer(g: CanvasRenderingContext2D, x: number, progress: number, color: string) {
  const sway = Math.sin(progress);
  const y = 155 + Math.abs(Math.cos(progress)) * 13;
  g.save();
  g.translate(x + sway * 24, y);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 13;
  g.lineCap = "round";
  g.beginPath();
  g.arc(0, -29, 14, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(0, -4); g.lineTo(0, 50);
  g.moveTo(-23, 12 - sway * 27); g.lineTo(0, 6); g.lineTo(23, 12 + sway * 27);
  g.moveTo(-20 - sway * 9, 92); g.lineTo(0, 50); g.lineTo(23 - sway * 9, 92);
  g.stroke();
  g.restore();
}

export async function exportMusicVideo(options: {
  visuals: MusicVideoVisual[]; voice: Blob | null; duration: number; bpm: number; style: MusicVideoStyle;
  context: AudioContext; signal: AbortSignal; onProgress: (progress: number) => void;
}) {
  const { visuals, voice, duration, bpm, style, context, signal, onProgress } = options;
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  canvas.width = 640; canvas.height = 360;
  const g = canvas.getContext("2d");
  const mimeType = typeof MediaRecorder !== "undefined" && recordingMime(["video/webm;codecs=vp8,opus", "video/mp4", "video/webm"]);
  if (!g || !mimeType || !canvas.captureStream) throw Error("Video export is unavailable in this browser.");
  const videoStream = canvas.captureStream(24);
  let destination: MediaStreamAudioDestinationNode | undefined;
  let frame = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let recorder: MediaRecorder | undefined;
  let activeVideo: HTMLVideoElement | undefined;
  let playbackFailure = false;
  let abort: (() => void) | undefined;
  try {
    const vocal = voice ? await context.decodeAudioData(await voice.arrayBuffer()) : null;
    signal.throwIfAborted();
    destination = context.createMediaStreamDestination();
    const backing = context.createGain();
    backing.gain.value = vocal ? 0.42 : 0.85;
    backing.connect(destination);
    recorder = new MediaRecorder(new MediaStream([...videoStream.getVideoTracks(), ...destination.stream.getAudioTracks()]), { mimeType, videoBitsPerSecond: 1500000 });
    const chunks: Blob[] = [];
    const start = context.currentTime + 0.06;
    const paint = (elapsed: number) => {
      const { beat, scene } = musicTimeline(elapsed, bpm, visuals.length);
      const grad = g.createLinearGradient(0, 0, 640, 360);
      grad.addColorStop(0, style === "pop" ? "#211c4c" : "#062735");
      grad.addColorStop(1, style === "pop" ? "#9d397b" : "#314eb4");
      g.fillStyle = grad;
      g.fillRect(0, 0, 640, 360);
      const media = visuals[scene];
      const currentVideo = media instanceof HTMLVideoElement ? media : undefined;
      if (activeVideo !== currentVideo) {
        activeVideo?.pause();
        activeVideo = currentVideo;
        if (activeVideo) void activeVideo.play().catch(() => { playbackFailure = true; });
      }
      if (media) {
        const w = currentVideo ? currentVideo.videoWidth : (media as HTMLImageElement).naturalWidth;
        const h = currentVideo ? currentVideo.videoHeight : (media as HTMLImageElement).naturalHeight;
        if (w && h && (!currentVideo || currentVideo.readyState >= 2)) {
          const scale = Math.min(640 / w, 360 / h) * (1 + 0.035 * (1 - beat));
          g.drawImage(media, (640 - w * scale) / 2, (360 - h * scale) / 2, w * scale, h * scale);
        }
      } else {
        const swing = elapsed * bpm / 60 * Math.PI;
        performer(g, 171, swing, "#ffc0b6");
        performer(g, 321, swing + 1.1, "#d9f9ff");
        performer(g, 469, swing + 2.2, "#facbff");
      }
      g.fillStyle = "#ffffff25";
      g.fillRect(0, 344, 640 * (1 - beat), 4);
    };
    paint(0);
    return await new Promise<Blob>((resolve, reject) => {
      abort = () => reject(new DOMException("Export cancelled", "AbortError"));
      signal.addEventListener("abort", abort, { once: true });
      const encoder = recorder!;
      encoder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      encoder.onerror = () => reject(Error("The browser could not encode the video."));
      encoder.onstop = () => {
        const file = new Blob(chunks, { type: encoder.mimeType || mimeType });
        if (!file.size) reject(Error("The browser returned an empty video."));
        else resolve(file);
      };
      encoder.start(250);
      soundtrack(context, backing, start, duration, bpm, style);
      if (vocal) {
        const source = context.createBufferSource();
        const vocalLevel = context.createGain();
        vocalLevel.gain.value = 0.82;
        source.buffer = vocal;
        source.connect(vocalLevel).connect(destination!);
        source.start(start, 0, Math.min(duration, vocal.duration));
      }
      const draw = () => {
        if (playbackFailure) { reject(Error("A dance clip could not play during export.")); return; }
        const elapsed = Math.max(0, context.currentTime - start);
        if (elapsed >= duration) { encoder.stop(); return; }
        try { paint(elapsed); } catch { reject(Error("The video frame could not be rendered.")); return; }
        onProgress(Math.min(99, Math.floor(elapsed / duration * 100)));
        frame = requestAnimationFrame(draw);
      };
      timeout = setTimeout(() => reject(Error("Export paused. Keep the studio visible and retry.")), (duration + 10) * 1000);
      frame = requestAnimationFrame(draw);
    });
  } finally {
    if (abort) signal.removeEventListener("abort", abort);
    if (timeout) clearTimeout(timeout);
    cancelAnimationFrame(frame);
    activeVideo?.pause();
    if (recorder?.state === "recording") recorder.stop();
    videoStream.getTracks().forEach(track => track.stop());
    destination?.stream.getTracks().forEach(track => track.stop());
  }
}
