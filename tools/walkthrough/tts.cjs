// Generates one narration clip per scene with edge-tts and records each clip's duration.
// Usage: node tts.cjs [voice]
const { execFileSync, spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const ffmpeg = require("ffmpeg-static");

const voice = process.argv[2] || "en-US-AndrewNeural";
const scenes = JSON.parse(fs.readFileSync(path.join(__dirname, "narration.json"), "utf8"));
const outDir = path.join(__dirname, "audio");
fs.mkdirSync(outDir, { recursive: true });

function durationMs(file) {
  const r = spawnSync(ffmpeg, ["-i", file], { encoding: "utf8" });
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(r.stderr);
  return Math.round((+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000);
}

const durations = {};
for (const s of scenes) {
  const file = path.join(outDir, `${s.id}.mp3`);
  execFileSync("python", ["-m", "edge_tts", "--voice", voice, "--rate=+3%", "--text", s.text, "--write-media", file], { stdio: "inherit" });
  durations[s.id] = durationMs(file);
  console.log(s.id, durations[s.id], "ms");
}
fs.writeFileSync(path.join(__dirname, "durations.json"), JSON.stringify(durations, null, 2));
const total = Object.values(durations).reduce((a, b) => a + b, 0);
console.log("TOTAL narration:", (total / 1000).toFixed(1), "s");
