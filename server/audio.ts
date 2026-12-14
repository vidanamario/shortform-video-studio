// Plain FFmpeg work: durations, built-in sound effects and a code-generated ambient music bed. No AI involved.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { config, paths } from './config.ts';

const run = promisify(execFile);

const notFound = 'FFmpeg was not found. Run "npm install" again, or set FFMPEG_PATH in .env to your own FFmpeg.';

export async function ffmpeg(args: string[]) {
  try { await run(config.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 1 << 24 }); }
  catch (e) {
    const err = e as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === 'ENOENT') throw new Error(notFound);
    throw new Error(`FFmpeg failed: ${err.stderr?.trim() || err.message}`);
  }
}

// `ffmpeg -i` with no output exits with an error but prints the container duration, so no ffprobe is needed.
export async function mediaDuration(file: string): Promise<number> {
  const stderr = await run(config.ffmpeg, ['-hide_banner', '-i', file], { maxBuffer: 1 << 22 }).then((r) => r.stderr, (e) => {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(notFound);
    return String((e as { stderr?: string }).stderr ?? '');
  });
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
}

const SFX: Record<string, string[]> = {
  whoosh: ['-f', 'lavfi', '-i', 'anoisesrc=d=0.7:c=pink:a=0.5', '-af', 'highpass=f=250,lowpass=f=3500,afade=t=in:d=0.3:curve=exp,afade=t=out:st=0.3:d=0.4,volume=1.6'],
  pop: ['-f', 'lavfi', '-i', "aevalsrc='0.8*sin(2*PI*(420+900*exp(-t*35))*t)*exp(-t*28)':d=0.25"],
  tick: ['-f', 'lavfi', '-i', "aevalsrc='0.6*sin(2*PI*2100*t)*exp(-t*80)':d=0.08"],
};

export async function ensureSfx() {
  for (const [name, args] of Object.entries(SFX)) {
    const out = path.join(paths.sfx, `${name}.mp3`);
    if (!fs.existsSync(out)) await ffmpeg([...args, '-ar', '44100', '-ac', '2', out]);
  }
}

// A soft two-chord pad that crossfades every 8 seconds. Royalty-free because it is synthesized here.
export async function ambientBed(seconds: number, out: string) {
  const chord = (f: number[]) => f.map((hz, i) => `${i === 3 ? 0.5 : 1}*sin(2*PI*${hz}*t)`).join('+');
  const a = chord([220, 261.63, 329.63, 493.88]);  // A minor add9 voicing
  const b = chord([174.61, 220, 261.63, 392]);     // F major add9 voicing
  const expr = `0.06*((0.5+0.5*cos(2*PI*t/16))*(${a})+(0.5-0.5*cos(2*PI*t/16))*(${b}))*(0.8+0.2*sin(2*PI*0.13*t))`;
  const d = Math.max(5, Math.ceil(seconds) + 1);
  await ffmpeg(['-f', 'lavfi', '-i', `aevalsrc='${expr}':d=${d}:s=44100`, '-af',
    `lowpass=f=1400,aecho=0.8:0.6:180|360:0.25|0.15,afade=t=in:d=2,afade=t=out:st=${d - 2}:d=2`, '-ac', '2', '-b:a', '160k', out]);
}

// Reference video analysis: duration, cut count and a few frames, all with FFmpeg scene detection.
export async function analyzeReference(file: string, outDir: string): Promise<{ notes: string; frames: string[] }> {
  const duration = await mediaDuration(file);
  let cuts = 0;
  try {
    const { stderr } = await run(config.ffmpeg, ['-hide_banner', '-i', file, '-vf', "select='gt(scene,0.3)',showinfo", '-an', '-f', 'null', '-'], { maxBuffer: 1 << 26 });
    cuts = (stderr.match(/pts_time:/g) ?? []).length;
  } catch { /* analysis is best effort */ }
  const frames: string[] = [];
  for (const [i, t] of [0.15, 0.5, 0.85].entries()) {
    const name = `ref-frame-${i + 1}.jpg`;
    try { await ffmpeg(['-ss', String(duration * t), '-i', file, '-frames:v', '1', '-vf', 'scale=540:-2', path.join(outDir, name)]); frames.push(name); } catch { /* skip */ }
  }
  const shots = cuts + 1;
  const notes = `Reference video: ${duration.toFixed(1)} s, about ${shots} shots, average shot ${(duration / shots).toFixed(1)} s.`;
  return { notes, frames };
}
