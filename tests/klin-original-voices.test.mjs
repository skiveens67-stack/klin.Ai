import test from "node:test";
import assert from "node:assert/strict";
import { originalVoiceId, reserveVoiceCharacters, voiceBudgetConfigured } from "../lib/klin-elevenlabs.ts";
import { accountVoice, ORIGINAL_VOICES } from "../lib/chat-preferences.ts";

const mappedId = "SyntheticVoice000001";
const enabled = {
  KLIN_ELEVENLABS_ENABLED: "YES",
  ELEVENLABS_API_KEY: "fixture-key",
  KLIN_ELEVENLABS_VOICE_KAI: mappedId,
  KLIN_ELEVENLABS_DAILY_CHAR_LIMIT: "100",
  UPSTASH_REDIS_REST_URL: "https://isolated-test.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "synthetic-fixture-token",
};

test("the seven original choices use allowlisted names and distinct server-side voice IDs", () => {
  assert.deepEqual(ORIGINAL_VOICES.map(voice => voice.name), ["Kai","Luna","Atlas","Nova","Echo","Orion","Klinie"]);
  assert.equal(accountVoice("device"), "device");
  assert.equal(accountVoice(mappedId), undefined);
  assert.equal(originalVoiceId("kai", enabled), mappedId);
  assert.equal(originalVoiceId("luna", enabled), null);
  assert.equal(originalVoiceId("kai", { ...enabled, KLIN_ELEVENLABS_VOICE_LUNA: mappedId }), null);
  assert.equal(originalVoiceId("kai", { ...enabled, KLIN_ELEVENLABS_ENABLED: "false" }), null);
  assert.equal(originalVoiceId("kai", { ...enabled, KLIN_ELEVENLABS_VOICE_KAI: "../voice" }), null);
});

test("speech reservation requires configured budget and keeps speech out of Redis", async () => {
  const env = { ...enabled, KLIN_ELEVENLABS_DAILY_CHAR_LIMIT: "" };
  const signal = new AbortController().signal;
  assert.equal(voiceBudgetConfigured(env), false);
  assert.equal(await reserveVoiceCharacters("Hello", signal, env, () => assert.fail("No Redis request expected")), "unavailable");
  for (const [result, expected] of [[1,"reserved"],[0,"limited"],[2,"unavailable"]]) {
    const observed = await reserveVoiceCharacters("Fictional private words", signal, enabled, async (url, options) => {
      assert.equal(url.origin, enabled.UPSTASH_REDIS_REST_URL);
      assert.equal(options.redirect, "error");
      assert.equal(options.body.includes("Fictional private words"), false);
      const [command, script, keys, , characters, limit] = JSON.parse(options.body);
      assert.equal(command, "EVAL");
      assert.match(script, /used \+ amount > tonumber/);
      assert.equal(keys, 1);
      assert.equal(characters, 23);
      assert.equal(limit, 100);
      return Response.json({ result });
    });
    assert.equal(observed, expected);
  }
  const failure = await reserveVoiceCharacters("Hello", signal, enabled, async () => new Response(null, { status: 503 }));
  assert.equal(failure, "unavailable");
});
