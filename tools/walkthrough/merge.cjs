// Places each narration clip at its scene's start offset and muxes it with the screen recording.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const ffmpeg = require("ffmpeg-static");

const { videoPath, marks } = JSON.parse(fs.readFileSync(path.join(__dirname, "marks.json"), "utf8"));
const out = path.resolve(__dirname, process.argv[2] || "ajaia-docs-walkthrough.mp4");

const args = ["-y", "-i", videoPath];
marks.forEach((m) => args.push("-i", path.join(__dirname, "audio", `${m.id}.mp3`)));

// Narration starts ~250 ms into each scene so it doesn't step on the cut.
const delays = marks.map((m, i) => `[${i + 1}:a]adelay=${m.startMs + 250}|${m.startMs + 250}[a${i}]`);
const mix = `${marks.map((_, i) => `[a${i}]`).join("")}amix=inputs=${marks.length}:normalize=0:dropout_transition=0,volume=1.0[aout]`;

args.push(
  "-filter_complex", [...delays, mix].join(";"),
  "-map", "0:v", "-map", "[aout]",
  "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30",
  "-c:a", "aac", "-b:a", "160k",
  "-movflags", "+faststart",
  out,
);
execFileSync(ffmpeg, args, { stdio: ["ignore", "ignore", "inherit"] });
console.log("wrote", out);
