// Orchestration: which steps need AI (script, voice, images, clips, music) and which are plain code
// (timing, captions, assembly, export). Each AI step goes through the provider the project selected.
import fs from 'node:fs';
import path from 'node:path';
import type { Project, Scene } from '../remotion/types.ts';
import { IMAGE_STYLES, dimensions } from '../remotion/types.ts';
import { toSrt, totalFrames, estimateWords } from '../remotion/timing.ts';
import { FPS } from '../remotion/types.ts';
import { config } from './config.ts';
import { ffmpeg, mediaDuration } from './audio.ts';
import type { Report } from './jobs.ts';
import { findIcon } from './providers/media.ts';
import { getProvider } from './providers/registry.ts';
import { renderVideo } from './render.ts';
import { buildPrompt, normalizeScenes, parseJson, scenesFromScript } from './storyboard.ts';
import { mediaDir, mutate, read, updateScene } from './store.ts';

export async function generateStoryboard(projectId: string, llmId: string, report: Report) {
  const p = read(projectId);
  let result: { title?: string; scenes: Scene[] };
  if (llmId === 'none') {
    result = { scenes: scenesFromScript(p.brief.script ?? '', p.settings.format) };
  } else {
    const llm = await getProvider('llm', llmId);
    const { system, user } = buildPrompt(p);
    report(0.1, `Writing the storyboard with ${llm.name}`);
    try {
      result = normalizeScenes(parseJson(await llm.complete(system, user)), p.settings.format, user);
    } catch (err) {
      // Small local models sometimes drop fields or break the JSON: ask once more before giving up.
      report(0.5, 'The reply was incomplete: asking once more');
      const retry = `${user}\n\nYour previous reply could not be used (${(err as Error).message}) Reply with the complete JSON object, and give every scene a narration.`;
      try {
        result = normalizeScenes(parseJson(await llm.complete(system, retry)), p.settings.format, user);
      } catch (err2) {
        throw new Error(`${llm.name} did not return a usable storyboard: ${(err2 as Error).message} Try again, or pick another writer.`);
      }
    }
  }
  await mutate(projectId, (proj) => {
    proj.scenes = result.scenes;
    if (result.title && /^Untitled/.test(proj.title)) proj.title = result.title;
    proj.settings.providers.llm = llmId;
  });
  return { scenes: result.scenes.length };
}

const replaceFile = (dir: string, old: string | undefined, keep: string) => {
  if (old && old !== keep && /^(voice|icon|image|clip)-/.test(old)) fs.rmSync(path.join(dir, old), { force: true });
};

export async function generateVoice(p: Project, scene: Scene) {
  const tts = await getProvider('tts', p.settings.providers.tts);
  const dir = mediaDir(p.id);
  const file = `voice-${scene.id}-${Date.now()}.mp3`;
  const { words } = await tts.synthesize(scene.narration, p.settings.voice, path.join(dir, file));
  const audioDuration = await mediaDuration(path.join(dir, file));
  await updateScene(p.id, scene.id, (s) => {
    replaceFile(dir, s.audio, file);
    s.audio = file;
    s.audioDuration = audioDuration;
    s.words = words ?? estimateWords(s.narration, audioDuration);
    if (!s.durationLocked) s.duration = Math.round(Math.max(2, audioDuration + 0.45) * 10) / 10;
  });
}

export async function generateVisual(p: Project, scene: Scene) {
  const dir = mediaDir(p.id);
  const stamp = Date.now();
  if (scene.layout === 'image' || scene.layout === 'video') {
    let image = scene.image;
    if (!image || scene.layout === 'image') {
      const provider = await getProvider('image', p.settings.providers.image);
      const style = IMAGE_STYLES[p.settings.imageStyle]?.prompt ?? '';
      const prompt = [scene.visualPrompt || scene.description || scene.narration, scene.subject, style].filter(Boolean).join('. ');
      const { width, height } = dimensions(p.settings.aspect, 1920);
      image = `image-${scene.id}-${stamp}.jpg`;
      await provider.generate({ prompt, width, height, seed: p.settings.seed, outFile: path.join(dir, image) });
      await updateScene(p.id, scene.id, (s) => { replaceFile(dir, s.image, image!); s.image = image; });
    }
    if (scene.layout === 'video') {
      const vp = await getProvider('video', p.settings.providers.video);
      const clip = `clip-${scene.id}-${stamp}.mp4`;
      await vp.animate({ imageFile: path.join(dir, image), prompt: scene.visualPrompt ?? scene.description, seconds: scene.duration, outFile: path.join(dir, clip) });
      await updateScene(p.id, scene.id, (s) => { replaceFile(dir, s.video, clip); s.video = clip; });
    }
    return;
  }
  if (scene.icon) {
    const file = `icon-${scene.id}-${stamp}.svg`;
    const found = await findIcon(scene.icon, path.join(dir, file));
    if (!found) throw new Error(`No illustration found for "${scene.icon}". Try a simpler English noun.`);
    await updateScene(p.id, scene.id, (s) => { replaceFile(dir, s.iconFile, file); s.iconFile = file; });
  }
}

// Generate voice and/or visuals for some scenes. Failures are recorded per scene; other scenes continue.
export async function generateAssets(projectId: string, opts: { sceneIds?: string[]; voice: boolean; visual: boolean }, report: Report) {
  const p = read(projectId);
  const scenes = p.scenes.filter((s) => !opts.sceneIds || opts.sceneIds.includes(s.id));
  let done = 0, failed = 0;
  for (const scene of scenes) {
    report(done / scenes.length, `Scene ${done + 1} of ${scenes.length}`);
    await updateScene(projectId, scene.id, (s) => {
      s.status = { ...s.status, error: undefined, ...(opts.voice ? { voice: 'running' } : {}), ...(opts.visual ? { visual: 'running' } : {}) };
    });
    const tasks: [string, Promise<void>][] = [];
    if (opts.voice && scene.narration.trim()) tasks.push(['voice', generateVoice(p, scene)]);
    if (opts.visual) tasks.push(['visual', generateVisual(p, scene)]);
    const results = await Promise.allSettled(tasks.map((t) => t[1]));
    const errors: string[] = [];
    await updateScene(projectId, scene.id, (s) => {
      const status = { ...s.status };
      results.forEach((r, i) => {
        const key = tasks[i][0] as 'voice' | 'visual';
        status[key] = r.status === 'fulfilled' ? 'done' : 'error';
        if (r.status === 'rejected') errors.push(`${key}: ${(r.reason as Error).message}`);
      });
      if (opts.voice && !scene.narration.trim()) status.voice = 'idle';
      status.error = errors.join(' · ') || undefined;
      s.status = status;
    });
    if (errors.length) failed++;
    done++;
  }
  report(1, failed ? `${failed} scene(s) need attention` : 'All assets ready');
  return { scenes: scenes.length, failed };
}

export async function generateMusic(projectId: string, providerId: string, prompt: string) {
  const p = read(projectId);
  const music = await getProvider('music', providerId);
  const seconds = totalFrames(p.scenes) / FPS;
  const file = `music-${Date.now()}.mp3`;
  await music.compose(prompt || 'calm modern background music for a news explainer', seconds, path.join(mediaDir(projectId), file));
  await mutate(projectId, (proj) => {
    const old = proj.settings.music.file;
    if (old?.startsWith('music-')) fs.rmSync(path.join(mediaDir(projectId), old), { force: true });
    proj.settings.music = { ...proj.settings.music, file, label: music.name };
  });
}

export function videoProps(p: Project, base: string, width: number, height: number) {
  return { project: p, assetBase: `${base}/media/${p.id}`, sfxBase: `${base}/sfx`, width, height };
}

export async function renderProject(projectId: string, opts: { aspect?: Project['settings']['aspect']; height?: number }, report: Report) {
  const p = read(projectId);
  if (!p.scenes.length) throw new Error('Add at least one scene before exporting.');
  const missing = p.scenes.filter((s) => s.narration.trim() && !s.audio).length;
  if (missing) throw new Error(`${missing} scene(s) have narration but no voice-over yet. Generate assets first.`);
  const aspect = opts.aspect ?? p.settings.aspect;
  const { width, height } = dimensions(aspect, opts.height ?? 1920);
  const base = `http://127.0.0.1:${config.port}`;
  const name = `render-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}-${aspect.replace(':', 'x')}-${Math.min(width, height)}p`;
  const out = path.join(mediaDir(projectId), `${name}.mp4`);
  const raw = path.join(mediaDir(projectId), `${name}.raw.mp4`);
  try {
    await renderVideo(videoProps({ ...p, settings: { ...p.settings, aspect } }, base, width, height), raw, report);
    // Social platforms play around -14 LUFS; normalise loudness and keep the video stream untouched.
    report(0.99, 'Balancing loudness');
    await ffmpeg(['-i', raw, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]);
  } finally { fs.rmSync(raw, { force: true }); }
  fs.writeFileSync(path.join(mediaDir(projectId), `${name}.srt`), toSrt(p.scenes));
  await mutate(projectId, (proj) => {
    proj.renders.unshift({ id: name, file: `${name}.mp4`, srt: `${name}.srt`, createdAt: new Date().toISOString(), width, height });
  });
  return { file: `${name}.mp4` };
}

