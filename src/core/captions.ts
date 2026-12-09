// Captions as subtitle files, for YouTube uploads and video editors.
import type { Scene } from "./scene.ts";

const stamp = (s: number, sep: "," | ".") => {
  const ms = Math.round(s * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const sec = Math.floor((ms % 60_000) / 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(sec)}${sep}${pad(ms % 1000, 3)}`;
};

/** Captions shifted to a recorded range: only those that show between `from` and `to`. */
function inRange(scene: Scene, from = 0, to = scene.duration) {
  return (scene.captions ?? [])
    .filter((c) => c.until > from && c.at < to)
    .map((c) => ({ at: Math.max(c.at, from) - from, until: Math.min(c.until, to) - from, text: cueText(c.text) }));
}

// A blank line ends a cue and "-->" starts a timing line, so caption text keeps neither.
const cueText = (text: string) => text.replace(/\r\n?/g, "\n").replace(/\n\s*\n+/g, "\n").replace(/-->/g, "->").trim();

export function toSrt(scene: Scene, from?: number, to?: number): string {
  return inRange(scene, from, to)
    .map((c, i) => `${i + 1}\n${stamp(c.at, ",")} --> ${stamp(c.until, ",")}\n${c.text}\n`)
    .join("\n");
}

export function toVtt(scene: Scene, from?: number, to?: number): string {
  return "WEBVTT\n\n" + inRange(scene, from, to).map((c) => `${stamp(c.at, ".")} --> ${stamp(c.until, ".")}\n${c.text}\n`).join("\n");
}
