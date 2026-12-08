# Walkthrough video generator

The walkthrough video is produced by these scripts, so it is reproducible and always matches the real app:

1. `narration.json`: the script, one entry per scene (written by me).
2. `tts.cjs`: turns each scene into speech with a Microsoft neural voice via [edge-tts](https://github.com/rany2/edge-tts) and records clip durations.
3. `record.cjs`: drives the **live app** in Chromium with Playwright, pacing each scene to its narration. Bob's and Alice's "other user" actions go through their own API sessions. Demo documents are deleted afterwards.
4. `merge.cjs`: places each clip at its scene's start time and encodes an MP4 with ffmpeg.

```bash
cd tools/walkthrough
npm i --no-save playwright ffmpeg-static && npx playwright install chromium
pip install edge-tts
node tts.cjs en-US-AndrewNeural   # any edge-tts voice
node record.cjs                    # BASE_URL=http://localhost:3000 to record locally
node merge.cjs
```
