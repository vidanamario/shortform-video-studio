// Pure timing helpers shared by the composition (captions) and the server (SRT export, durations).
import type { Scene, Word } from './types.ts';
import { FPS, sceneFrames, transitionFrames } from './types.ts';

// Group words into short caption phrases: break at punctuation or after `max` words.
export function phrases(words: Word[], max = 5): Word[][] {
  const out: Word[][] = [];
  let cur: Word[] = [];
  for (const w of words) {
    cur.push(w);
    if (cur.length >= max || /[.,;:!?…]$/.test(w.text)) { out.push(cur); cur = []; }
  }
  // A one- or two-word tail reads badly on screen ("afecta"): fold it into the phrase before it.
  if (cur.length && cur.length <= 2 && out.length && !/[.!?…]$/.test(out[out.length - 1].at(-1)!.text)) out[out.length - 1].push(...cur);
  else if (cur.length) out.push(cur);
  return out;
}

// Estimate word timings when a voice provider gives none: spread words over the audio by character count.
export function estimateWords(text: string, duration: number, lead = 0.05): Word[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  const total = tokens.reduce((n, t) => n + t.length + 1, 0) || 1;
  const span = Math.max(0.1, duration - lead);
  let t = lead;
  return tokens.map((tok) => {
    const d = ((tok.length + 1) / total) * span;
    const w = { text: tok, start: t, end: t + d };
    t += d;
    return w;
  });
}

// Overlap between scene i and i+1, clamped so a transition never exceeds either scene.
export function overlapFrames(scenes: Scene[], i: number): number {
  if (i >= scenes.length - 1) return 0;
  return Math.max(0, Math.min(transitionFrames(scenes[i]), sceneFrames(scenes[i]) - 1, sceneFrames(scenes[i + 1]) - 1));
}

export function totalFrames(scenes: Scene[]): number {
  return Math.max(1, scenes.reduce((t, s, i) => t + sceneFrames(s) - overlapFrames(scenes, i), 0));
}

// Global start frame of each scene on the final timeline.
export function sceneStarts(scenes: Scene[]): number[] {
  const starts: number[] = [];
  let t = 0;
  scenes.forEach((s, i) => { starts.push(t); t += sceneFrames(s) - overlapFrames(scenes, i); });
  return starts;
}

function srtTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
  const pad = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms % 1000, 3)}`;
}

// SubRip subtitles for the whole video, built from the per-scene word timings.
export function toSrt(scenes: Scene[]): string {
  const starts = sceneStarts(scenes);
  const lines: string[] = [];
  let n = 1;
  scenes.forEach((s, i) => {
    const words = s.words?.length ? s.words : s.narration ? estimateWords(s.narration, s.audioDuration ?? s.duration) : [];
    const offset = starts[i] / FPS;
    // Cues end where the next scene begins (transitions overlap scenes), so cues never overlap.
    const sceneEnd = i < scenes.length - 1 ? starts[i + 1] / FPS : offset + s.duration;
    const groups = phrases(words, 7);
    groups.forEach((p, k) => {
      const start = offset + p[0].start;
      const next = groups[k + 1] ? offset + groups[k + 1][0].start : sceneEnd;
      const end = Math.min(next, sceneEnd, offset + p[p.length - 1].end + 0.15);
      lines.push(`${n++}\n${srtTime(start)} --> ${srtTime(end)}\n${p.map((w) => w.text).join(' ')}\n`);
    });
  });
  return lines.join('\n');
}
