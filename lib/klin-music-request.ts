const greeting = /^(?:(?:hey\s+)?(?:klin(?:ie)?|clint|clean|okay|ok|please)[\s,:!.]+)+/i;
const request = /^(?:(?:can|could|would|will)\s+(?:you|u|i)\s+|(?:i want|i would like|i'd like)\s+(?:you\s+)?(?:to\s+)?)?(?:please\s+)?(?:(?:help|let)\s+me\s+(?:to\s+)?)?(?:make|create|generate|produce|give|film|build|put together|turn|record|edit|animate)\s+(.+)$/i;

export const MUSIC_VIDEO_ROUTE = "/music-video";
export const MUSIC_VIDEO_INPUTS = "Choose your photos or a video of you dancing, then record your voice or use an original instrumental.";

function isMusicCreation(command: string) {
  const subject = command.match(request)?.[1] ?? command.match(/^(?:i want|i would like|i'd like)\s+((?:a|my|an)\s+.+)$/i)?.[1];
  if (!subject || /^(?:(?:me|us)\s+)?(?:(?:a|an|the|some)\s+)?(?:storyboard|script|outline|plan|ideas?|list|guide|tutorial|lyrics|concept|prompt|description|poster|thumbnail|cover image)\b/i.test(subject) || /^(?:(?:me|us)\s+)?(?:a|an|the)\s+(?:photo|picture|image|drawing)\s+(?:of|for)\b/i.test(subject)) return false;
  if (/\b(?:music[\s-]+video|song[\s-]+video)\b/i.test(subject)) return true;
  const sound = /\b(?:music|song|soundtrack|beats?|instrumental|vocals?|singing)\b/i.test(subject);
  const video = /\b(?:video|reel|movie|dance clip)\b/i.test(subject);
  const dance = /\b(?:dancing|dance)\b/i.test(subject);
  const media = video || /\b(?:photo|photos|picture|pictures|footage|image|images|clip|clips)\b/i.test(subject);
  return (video && (sound || dance)) || (sound && dance && media);
}

export function musicVideoRequest(text: string) {
  const command = text.normalize("NFKC").replace(/[‘’]/g, "'").trim().replace(/\s+/g, " ").replace(greeting, "");
  if (isMusicCreation(command)) return true;
  if (!/^(?:i have|i've got|here are|here's)\b/i.test(command)) return false;
  return command.split(/(?<=[.!?])\s+/, 4).slice(1).some(part=>isMusicCreation(part.replace(greeting,"")));
}

export function musicVideoPreset(prompt: string) {
  if (/\b(?:astronaut|arcade|space|electronic|neon|synth(?:wave)?)\b/i.test(prompt)) return "electronic";
  if (/\b(?:lo[ -]?fi|chill|relax(?:ed|ing)?)\b/i.test(prompt)) return "lofi";
  return "pop";
}
