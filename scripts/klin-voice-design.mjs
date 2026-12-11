import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";

const descriptions = {
  kai: "An original adult voice with clear, calm diction, a relaxed middle register and steady pacing. Warm and quietly confident.",
  luna: "An original adult voice with a warm, bright middle register, expressive intonation and gently measured pacing.",
  atlas: "An original adult voice with a resonant low register, articulate consonants and a slow, reassuring delivery.",
  nova: "An original adult voice with a lively, upbeat cadence, crisp diction and a bright register, with room for quieter sentences.",
  echo: "An original adult voice with soft intensity, neutral pronunciation and a balanced pace, suitable for long listening.",
  orion: "An original adult voice with a relaxed lower-middle register, conversational phrasing and a subtle dry warmth.",
  klinie: "An original playful adult voice for a friendly robot. Clear and naturally conversational, with lightly bouncy rhythm and a curious tone.",
};
const previewText = "Hi, I'm glad you're here. We can work through a new idea together, take a moment to check the details, and decide what to do next.";
const [action, name, directory, sampleNumber] = process.argv.slice(2);
const description = Object.hasOwn(descriptions, name) ? descriptions[name] : undefined;
if (!description || !["preview", "create"].includes(action) || !directory) {
  throw new Error("Usage: node scripts/klin-voice-design.mjs preview|create <voice> <private-directory> [reviewed-sample-number]");
}

const key = process.env.ELEVENLABS_API_KEY?.trim();
if (!key || process.env.KLIN_VOICE_DESIGN_APPROVED !== "YES") {
  throw new Error("Voice Design requires approved ElevenLabs capacity and the explicit run flag.");
}

async function eleven(path, body) {
  const response = await fetch("https://api.elevenlabs.io" + path, {
    method: body ? "POST" : "GET",
    headers: { "xi-api-key": key, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error("ElevenLabs returned HTTP " + response.status);
  return response.json();
}

const destination = resolve(directory);
if (action === "preview") {
  // A new directory is required so one approved request cannot accidentally
  // overwrite evidence or incur another generation on rerun.
  await mkdir(destination, { mode: 0o700 });
  const quota = await eleven("/v1/user/subscription");
  if (!Number.isSafeInteger(quota.character_limit) || !Number.isSafeInteger(quota.character_count) ||
      quota.character_limit - quota.character_count < previewText.length * 3 ||
      quota.can_extend_character_limit !== false) {
    throw new Error("Cannot verify included capacity with usage-based extension disabled.");
  }
  const data = await eleven("/v1/text-to-voice/design?output_format=mp3_44100_128", {
    voice_description: description,
    text: previewText,
    model_id: "eleven_ttv_v3",
  });
  if (!Array.isArray(data.previews) || !data.previews.length || data.previews.length > 3) throw new Error("Invalid Voice Design response.");
  const samples = [];
  for (const [index, sample] of data.previews.entries()) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(sample.generated_voice_id) || typeof sample.audio_base_64 !== "string" ||
        sample.audio_base_64.length < 32 || sample.audio_base_64.length > 8_000_000 ||
        !Number.isFinite(sample.duration_secs) || sample.duration_secs <= 0) throw new Error("Invalid voice sample.");
    const file = `sample-${index + 1}.mp3`;
    await writeFile(join(destination, file), Buffer.from(sample.audio_base_64, "base64"), { flag: "wx", mode: 0o600 });
    samples.push({ file, id: sample.generated_voice_id, duration: sample.duration_secs });
  }
  await writeFile(join(destination, "samples.json"), JSON.stringify({ name, samples }, null, 2), { flag: "wx", mode: 0o600 });
  console.log(`Saved ${samples.length} samples for ${name}. Review the audio before creating a voice.`);
} else {
  const reviewed = JSON.parse(await readFile(join(destination, "samples.json"), "utf8"));
  const sample = /^[1-3]$/.test(sampleNumber ?? "") ? reviewed.samples?.[Number(sampleNumber) - 1] : null;
  if (reviewed.name !== name || !sample || !/^[a-zA-Z0-9_-]{1,128}$/.test(sample.id)) throw new Error("Choose a reviewed sample for this voice.");
  // Reserve the operation before dispatch. If the request outcome is
  // uncertain, check the provider dashboard before taking further action.
  await writeFile(join(destination, "create.requested"), sampleNumber, { flag: "wx", mode: 0o600 });
  const result = await eleven("/v1/text-to-voice", {
    voice_name: name.charAt(0).toUpperCase() + name.slice(1),
    voice_description: description,
    generated_voice_id: sample.id,
  });
  if (!/^[a-zA-Z0-9]{20}$/.test(result.voice_id)) throw new Error("Provider did not return a valid saved voice ID.");
  await writeFile(join(destination, "approved-voice-id"), result.voice_id + "\n", { flag: "wx", mode: 0o600 });
  console.log(`Saved the provider voice ID for ${name} to the private directory.`);
}
