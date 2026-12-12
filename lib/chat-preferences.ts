export const LANGUAGES=[{code:"auto",label:"Automatic",instruction:"Match the language of the user's current message."},{code:"en",label:"English",instruction:"Reply in English."},{code:"es",label:"Español",instruction:"Reply in Spanish."},{code:"fr",label:"Français",instruction:"Reply in French."},{code:"ht",label:"Kreyòl ayisyen",instruction:"Reply in Haitian Creole."},{code:"pt",label:"Português",instruction:"Reply in Portuguese."},{code:"de",label:"Deutsch",instruction:"Reply in German."},{code:"ja",label:"日本語",instruction:"Reply in Japanese."}] as const;
export const PROVIDER_VOICES=[
 {id:"aura-2-thalia-en",label:"Thalia · English"},{id:"aura-2-celeste-es",label:"Celeste · Español"},
 {id:"aura-2-apollo-en",label:"Apollo · English"},{id:"aura-2-asteria-en",label:"Asteria · English"},
 {id:"aura-2-luna-en",label:"Luna · English"},{id:"aura-2-orion-en",label:"Orion · English"},
 {id:"aura-2-athena-en",label:"Athena · English"},{id:"aura-2-arcas-en",label:"Arcas · English"},
] as const;
export const VOICES=[...PROVIDER_VOICES,{id:"device",label:"Device voice (selected language)"}] as const;
export function validVoice(value:unknown):value is typeof VOICES[number]["id"]{return VOICES.some(voice=>voice.id===value);}
export function languageInstruction(code:unknown){return LANGUAGES.find(l=>l.code===code)?.instruction||LANGUAGES[0].instruction;}
export function lengthInstruction(mode:unknown){return mode==="detailed"?"Provide detail proportional to the request.":mode==="balanced"?"Be concise and avoid repetition.":"Answer directly in 1–3 short sentences for simple questions; use at most 120 words by default. Only give longer explanations when explicitly requested or necessary for safety or correctness. Do not introduce yourself repeatedly.";}
export function voiceModel(value:unknown){return PROVIDER_VOICES.find(voice=>voice.id===value)?.id??PROVIDER_VOICES[0].id;}
