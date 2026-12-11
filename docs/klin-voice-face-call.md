# Face Call and voice setup

Open Voice from Settings or Chat settings. Available selections are saved to authenticated account metadata. Face Call and chat read-aloud use that account preference. The original voices stay unavailable until an approved ID and synthesis budget are configured. Device, Thalia, and Celeste remain separate options.

Face Call opens with the camera and microphone off. The camera is an optional local preview. Starting the microphone explicitly unlocks playback and records only through the existing transcription flow. Online speech reaches the browser as MP3. Browsers that support MP3 Media Source playback can start before the response finishes. Other browsers reuse the audio element unlocked by the tap and play the complete MP3. Online mouth motion follows decoded audio amplitude. Device speech uses word-boundary events where the browser supplies them.

The project activity panel reads owned website, app, and game records and their saved versions. The project worker and live build visualization remain pending. Face Call stops recording when the existing wallet check or chat spending response confirms fewer than 0.7 Gems. The call exits after the warning, with a playback timeout.

## Original voices

The seven original descriptions are recorded in `scripts/klin-voice-design.mjs`. Use it only with approved ElevenLabs capacity and a quota that cannot generate overage charges. It takes no recordings, reference audio or identities. Review the private MP3 files before using the separate `create` operation. Keep the provider key and output files out of Git.

1. Run `node scripts/klin-voice-design.mjs preview kai /path/to/new/private-kai-directory` with the approved run flag and key.
2. Listen to the saved samples. Use `node scripts/klin-voice-design.mjs create kai /path/to/private-kai-directory 1` to save reviewed sample 1 in ElevenLabs.
3. Configure `KLIN_ELEVENLABS_VOICE_KAI` and the equivalent keys for Luna, Atlas, Nova, Echo, Orion, and Klinie. Set `ELEVENLABS_API_KEY`, `KLIN_ELEVENLABS_DAILY_CHAR_LIMIT`, `KLIN_ELEVENLABS_ENABLED=YES`, and the existing Upstash REST credentials on the authorized preview.
4. Verify each voice audibly in settings and Face Call before opening it up to testers. Test physical iOS and Safari with the microphone both on and off.

## Verification

Run `node qa/face-call-mobile.mjs` with the same local-only app and disposable Supabase variables as the isolated QA suite. The script signs in two synthetic accounts, exercises the saved voice and phone viewport, and uses synthetic browser camera and microphone devices. Wallet, avatar and accepted-terms responses are UI fixtures. Use physical devices and configured providers for release acceptance.
