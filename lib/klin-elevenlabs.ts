import { isOriginalVoice, ORIGINAL_VOICES } from "./chat-preferences.ts";
import { redisRestEndpoint, redisRestToken } from "./klin-lab-relay.ts";

type Env = Record<string, string | undefined>;

export function originalVoiceId(voice: unknown, env: Env = process.env) {
  if (env.KLIN_ELEVENLABS_ENABLED !== "YES" || !env.ELEVENLABS_API_KEY?.trim() || !isOriginalVoice(voice)) return null;
  const approved = ORIGINAL_VOICES.map(({ id }) => ({
    id,
    providerId: env[`KLIN_ELEVENLABS_VOICE_${id.toUpperCase()}`]?.trim(),
  }));
  const providerId = approved.find(item => item.id === voice)?.providerId;
  if (!providerId || !/^[A-Za-z0-9]{20}$/.test(providerId)) return null;
  return approved.filter(item => item.providerId === providerId).length === 1 ? providerId : null;
}

// Reserve characters atomically across previews sharing these provider credentials.
// Redis time sets the UTC day. A failed synthesis keeps its reservation because
// the provider may have processed the request before returning an error.
const RESERVE = `
local day = math.floor(tonumber(redis.call('TIME')[1]) / 86400)
local stored = tonumber(redis.call('HGET', KEYS[1], 'day'))
if stored ~= day then redis.call('DEL', KEYS[1]) end
local used = tonumber(redis.call('HGET', KEYS[1], 'chars')) or 0
local amount = tonumber(ARGV[1])
if used + amount > tonumber(ARGV[2]) then return 0 end
redis.call('HSET', KEYS[1], 'day', day, 'chars', used + amount)
redis.call('EXPIRE', KEYS[1], 172800)
return 1
`;

export function voiceBudgetConfigured(env: Env = process.env) {
  const limit = Number(env.KLIN_ELEVENLABS_DAILY_CHAR_LIMIT);
  return Number.isSafeInteger(limit) && limit > 0 && Boolean(
    redisRestEndpoint(env.UPSTASH_REDIS_REST_URL ?? "") && redisRestToken(env.UPSTASH_REDIS_REST_TOKEN ?? ""),
  );
}

export async function reserveVoiceCharacters(speech: string, signal: AbortSignal, env: Env = process.env, fetcher = fetch) {
  if (!voiceBudgetConfigured(env)) return "unavailable";
  const url = redisRestEndpoint(env.UPSTASH_REDIS_REST_URL ?? "")!;
  const token = redisRestToken(env.UPSTASH_REDIS_REST_TOKEN ?? "")!;
  try {
    const response = await fetcher(url, {
      method: "POST",
      headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify(["EVAL", RESERVE, 1, "klin:elevenlabs:daily:v1", speech.length, Number(env.KLIN_ELEVENLABS_DAILY_CHAR_LIMIT)]),
      signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]),
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) return "unavailable";
    const data = await response.json();
    return data.result === 1 ? "reserved" : data.result === 0 ? "limited" : "unavailable";
  } catch {
    return "unavailable";
  }
}
