export const MUSIC_VIDEO_SECONDS = [8, 12, 20] as const;
export const MUSIC_STYLES = {pop:{label:"Pop",bpm:116},electronic:{label:"Electronic",bpm:128},lofi:{label:"Lo-fi",bpm:80}} as const;
export type MusicVideoStyle = keyof typeof MUSIC_STYLES;
export type MusicVideoVisual = HTMLCanvasElement | HTMLVideoElement;

export function musicTimeline(seconds: number, bpm: number, count: number, duration?: number) {
  const beats = Math.max(0, seconds) * bpm / 60;
  if (!count) return {beat:beats % 1,scene:0};
  const interval = duration ? Math.max(.5, Math.min(4, Math.floor(duration * bpm / 30 / count) / 2)) : 4;
  const index = Math.floor(beats / interval);
  return { beat: beats % 1, scene: duration ? Math.min(count - 1, index) : index % count };
}

export function recordingMime(types: readonly string[]) {
  return types.find(type => MediaRecorder.isTypeSupported(type)) ?? "";
}

export function musicVideoMime() {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return "";
  return recordingMime(["video/mp4;codecs=avc1.42001E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a", "video/webm;codecs=vp8,opus", "video/mp4", "video/webm"]);
}

export function musicVideoTimingValid(duration: number, captureSeconds: number) {
  return Math.abs(captureSeconds-duration) <= Math.max(.75,duration*.07);
}

function tone(context: BaseAudioContext, target: AudioNode, frequency: number, start: number, duration: number, level: number, wave: OscillatorType, glide?: number) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(frequency,start);
  if(glide)oscillator.frequency.exponentialRampToValueAtTime(glide,start+duration*.7);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(level, start + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(target);
  oscillator.start(start);
  oscillator.stop(start + duration);
}

const chords = {
  pop: [[48,52,55,59],[43,47,50,55],[45,48,52,55],[41,45,48,52]],
  electronic: [[45,48,52,55],[41,45,48,52],[48,52,55,60],[43,47,50,55]],
  lofi: [[50,53,57,60],[43,47,50,53],[48,52,55,59],[45,48,52,55]],
};

function drum(context: BaseAudioContext, target: AudioNode, noise: AudioBuffer, start: number, hat: boolean) {
  const source = context.createBufferSource(), filter = context.createBiquadFilter(), envelope = context.createGain();
  source.buffer = noise;
  filter.type = "highpass";
  filter.frequency.value = hat ? 6500 : 1050;
  const duration = hat ? .065 : .14;
  envelope.gain.setValueAtTime(hat ? .055 : .15,start);
  envelope.gain.exponentialRampToValueAtTime(.0001,start+duration);
  source.connect(filter).connect(envelope).connect(target);
  source.start(start,0,duration);
}

export async function makeSoundtrack(context: AudioContext, duration: number, style: MusicVideoStyle, voice: Blob | null, signal: AbortSignal): Promise<AudioBuffer> {
  const vocal = voice ? await context.decodeAudioData(await voice.arrayBuffer()).catch(() => {throw Error("The vocal file could not be read. Record again or choose a supported file.");}) : null;
  signal.throwIfAborted();
  const mix = new OfflineAudioContext(2,Math.round(44100*duration),44100);
  const master = mix.createGain(), instrumental = mix.createGain();
  master.connect(mix.destination);
  master.gain.setValueAtTime(.86,0);
  master.gain.setValueAtTime(.86,duration-.27);
  master.gain.linearRampToValueAtTime(0,duration);
  instrumental.gain.value = vocal ? .49 : 1;
  instrumental.connect(master);
  if (vocal) {
    const track = mix.createBufferSource(), level = mix.createGain();
    track.buffer = vocal;
    level.gain.value = .85;
    track.connect(level).connect(master);
    track.start(0,0,Math.min(duration,vocal.duration));
  }
  const noise = mix.createBuffer(1,8192,mix.sampleRate);
  const samples = noise.getChannelData(0);
  let seed = 173;
  for(let i=0;i<samples.length;i++) {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    samples[i] = seed / 2147483648 - 1;
  }
  const step = 30 / MUSIC_STYLES[style].bpm;
  const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
  const melody = style === "electronic" ? [2,0,3,1,2,0,1,3] : [2,-1,3,2,1,-1,0,1];
  for (let i = 0; i*step < duration; i++) {
    const slot = i % 8, start = i*step + (style === "lofi" && i%2 ? .035 : 0);
    const chord = chords[style][Math.floor(i/8) % 4];
    if (slot === 0 || slot === 4 || (style === "electronic" && slot % 2 === 0)) tone(mix,instrumental,135,start,.21,.27,"sine",43);
    if (slot === 2 || slot === 6) drum(mix,instrumental,noise,start,false);
    if (slot % 2 === 1) drum(mix,instrumental,noise,start,true);
    if (slot === 0 || slot === 3 || slot === 4) tone(mix,instrumental,hz(chord[slot===3?2:0]-12),start,step*1.43,.19,"triangle");
    if (slot === 0) for(const note of chord) tone(mix,instrumental,hz(note),start,step*6.9,.04,"sine");
    if (melody[slot] !== -1) tone(mix,instrumental,hz(chord[melody[slot]]+12),start,step*.91,.097,style === "electronic" ? "sawtooth" : "triangle");
  }
  const result = await mix.startRendering();
  signal.throwIfAborted();
  return result;
}

export function soundtrackWav(track: AudioBuffer) {
  const channels = track.numberOfChannels, sampleCount = track.length, bytes = channels*sampleCount*2;
  const buffer = new ArrayBuffer(44+bytes), header = new DataView(buffer);
  const write = (offset: number, value: string) => { for(let i=0;i<value.length;i++) header.setUint8(offset+i,value.charCodeAt(i)); };
  write(0,"RIFF"); header.setUint32(4,bytes+36,true); write(8,"WAVE"); write(12,"fmt ");
  header.setUint32(16,16,true); header.setUint16(20,1,true); header.setUint16(22,channels,true);
  header.setUint32(24,track.sampleRate,true); header.setUint32(28,track.sampleRate*channels*2,true);
  header.setUint16(32,channels*2,true); header.setUint16(34,16,true); write(36,"data"); header.setUint32(40,bytes,true);
  const samples = Array.from({length:channels},(_,channel)=>track.getChannelData(channel));
  for(let index=0;index<sampleCount;index++)for(let channel=0;channel<channels;channel++){
    const sample = Math.min(1,Math.max(-1,samples[channel][index]));
    header.setInt16(44+2*(index*channels+channel),Math.round(sample*(sample<0?32768:32767)),true);
  }
  return new Blob([buffer],{type:"audio/wav"});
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
  visuals: MusicVideoVisual[]; soundtrack: AudioBuffer; duration: number; style: MusicVideoStyle; title: string;
  context: AudioContext; signal: AbortSignal; onProgress: (progress: number) => void;
}) {
  const { visuals, soundtrack, duration, style, title, context, signal, onProgress } = options;
  const {bpm} = MUSIC_STYLES[style];
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  canvas.width = 640; canvas.height = 360;
  const g = canvas.getContext("2d");
  const mimeType = musicVideoMime();
  if (!g || !mimeType || !canvas.captureStream) throw Error("Video export is unavailable in this browser.");
  const frameRate=24;
  const videoStream = canvas.captureStream(frameRate);
  let destination: MediaStreamAudioDestinationNode | undefined;
  let frame = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let recorder: MediaRecorder | undefined;
  let activeVideo: HTMLVideoElement | undefined;
  let playbackFailure = false;
  let abort: (() => void) | undefined;
  try {
    signal.throwIfAborted();
    destination = context.createMediaStreamDestination();
    recorder = new MediaRecorder(new MediaStream([...videoStream.getVideoTracks(), ...destination.stream.getAudioTracks()]), { mimeType, videoBitsPerSecond: 1500000 });
    const chunks: Blob[] = [];
    const start = context.currentTime + 0.06;
    let lastPaintedFrame = 0;
    const paint = (elapsed: number) => {
      const { beat, scene } = musicTimeline(elapsed, bpm, visuals.length,duration);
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
        const w = currentVideo ? currentVideo.videoWidth : media.width;
        const h = currentVideo ? currentVideo.videoHeight : media.height;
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
      if(title&&elapsed<2.5){
        g.save();g.globalAlpha=Math.min(1,(2.5-elapsed)*2);g.fillStyle="#101124b8";g.fillRect(16,16,440,38);
        g.font="bold 20px sans-serif";g.fillStyle="#fff";g.fillText(title,30,42,410);g.restore();
      }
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
      const captureStart = performance.now();
      encoder.start(250);
      const source = context.createBufferSource();
      source.buffer = soundtrack;
      source.connect(destination!);
      source.start(start);
      const draw = () => {
        if (playbackFailure) { reject(Error("A dance clip could not play during export.")); return; }
        const elapsed = Math.max(0, context.currentTime - start);
        const captureSeconds = (performance.now()-captureStart)/1000;
        if (elapsed >= duration) {
          if (musicVideoTimingValid(duration,captureSeconds)) encoder.stop();
          else reject(Error("Video and audio lost sync while the device was busy. The soundtrack is ready. Keep this tab visible and try exporting the video again."));
          return;
        }
        const currentFrame = Math.floor(elapsed*frameRate);
        if (currentFrame > lastPaintedFrame) {
          try { paint(elapsed); } catch { reject(Error("The video frame could not be rendered.")); return; }
          lastPaintedFrame=currentFrame;
          onProgress(Math.min(99, Math.floor(elapsed / duration * 100)));
        }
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
