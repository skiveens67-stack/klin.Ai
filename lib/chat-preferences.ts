export const LANGUAGES=[{code:"auto",label:"Automatic",instruction:"Match the language of the user's current message."},{code:"en",label:"English",instruction:"Reply in English."},{code:"es",label:"Español",instruction:"Reply in Spanish."},{code:"fr",label:"Français",instruction:"Reply in French."},{code:"ht",label:"Kreyòl ayisyen",instruction:"Reply in Haitian Creole."},{code:"pt",label:"Português",instruction:"Reply in Portuguese."},{code:"de",label:"Deutsch",instruction:"Reply in German."},{code:"ja",label:"日本語",instruction:"Reply in Japanese."}] as const;
export const VOICES=[{id:"aura-2-thalia-en",label:"Thalia · English"},{id:"aura-2-celeste-es",label:"Celeste · Español"},{id:"device",label:"Device voice (selected language)"}] as const;
export function languageInstruction(code:unknown){return LANGUAGES.find(l=>l.code===code)?.instruction||LANGUAGES[0].instruction;}
export function lengthInstruction(mode:unknown){return mode==="detailed"?"Provide detail proportional to the request.":mode==="balanced"?"Be concise and avoid repetition.":"Answer directly in 1–3 short sentences for simple questions; use at most 120 words by default. Only give longer explanations when explicitly requested or necessary for safety or correctness. Do not introduce yourself repeatedly.";}
export function voiceModel(value:unknown){return value==="aura-2-celeste-es"?"aura-2-celeste-es":"aura-2-thalia-en";}
import { KLIN_VOICES } from "./klin-voice-engine-policy.ts";


// Aria remains reserved in the existing voice catalog.
export const ORIGINAL_VOICES = KLIN_VOICES.filter(voice => voice.id !== "aria");
export const VOICE_PREVIEW_TEXT = "Hi, I'm here to help. What would you like to work on today?";
export const ACCOUNT_VOICES = [
  ...ORIGINAL_VOICES.map(voice => ({ id: voice.id, label: voice.name, description: voice.style })),
  ...VOICES.map(voice => ({ ...voice, description: "Existing voice" })),
];
export function accountVoice(value: unknown) {
  return ACCOUNT_VOICES.find(voice => voice.id === value)?.id;
}
export function isOriginalVoice(value: unknown) {
  return ORIGINAL_VOICES.some(voice => voice.id === value);
}
