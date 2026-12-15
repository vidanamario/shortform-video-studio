import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import AdmZip from 'adm-zip';
import type { Project } from '../remotion/types.ts';
import { toSrt } from '../remotion/timing.ts';
import { ROOT, config, paths } from './config.ts';
import { analyzeReference, ensureSfx } from './audio.ts';
import { readArticle } from './article.ts';
import { describeSettings, saveSetting } from './settings.ts';
import { checkSetup, pullOllamaModel } from './setup.ts';
import { getJob, projectJobs, startJob } from './jobs.ts';
import { generateAssets, generateMusic, generateStoryboard, renderProject } from './pipeline.ts';
import { describeProviders, getProvider } from './providers/registry.ts';
import { HttpError, createProject, listProjects, mediaDir, mergeScenes, mutate, projectDir, read, trashProject } from './store.ts';

const app = express();
// The studio holds API keys, so only this computer (or your own Codespace) may talk to it: this blocks other
// websites from calling it through your browser, including by DNS rebinding.
const localHost = (h: string) => ['localhost', '127.0.0.1', '[::1]'].includes(h) || h.endsWith('.app.github.dev');
app.use((req, res, next) => {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '');
  let origin = '';
  try { origin = req.headers.origin ? new URL(req.headers.origin).hostname : ''; } catch { origin = 'invalid'; }
  if (!localHost(host) || (req.headers.origin && !localHost(origin))) { res.status(403).json({ error: 'Requests from other sites are not allowed.' }); return; }
  next();
});
app.use(express.json({ limit: '5mb' }));

type Handler = (req: Request, res: Response) => unknown;
const h = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => Promise.resolve(fn(req, res)).catch(next);
const pid = (req: Request) => String(req.params.id);

app.get('/api/health', (_req, res) => { res.json({ ok: true }); });
app.get('/api/providers', h(async (_req, res) => res.json(await describeProviders())));
app.get('/api/voices', h(async (req, res) => {
  const tts = await getProvider('tts', String(req.query.provider ?? 'edge'));
  res.json(await tts.voices(req.query.lang ? String(req.query.lang) : undefined));
}));

app.get('/api/setup', h(async (_req, res) => res.json(await checkSetup())));
app.post('/api/setup/ollama-model', h((_req, res) => res.json(startJob('setup', 'ollama', 'Download Ollama model', pullOllamaModel))));
app.get('/api/settings', (_req, res) => { res.json(describeSettings()); });
app.put('/api/settings/:name', h((req, res) => res.json(saveSetting(String(req.params.name), req.body?.value))));

app.get('/api/projects', h((_req, res) => res.json(listProjects())));
app.post('/api/projects', h((req, res) => res.status(201).json(createProject(String(req.body.title ?? ''), req.body.settings ?? {}))));
app.get('/api/projects/:id', h((req, res) => res.json(read(pid(req)))));
app.delete('/api/projects/:id', h((req, res) => { trashProject(pid(req)); res.status(204).end(); }));

// Partial update from the editor. Scenes are merged so a save never erases assets a job just produced.
app.patch('/api/projects/:id', h(async (req, res) => {
  const body = req.body as Partial<Project>;
  const music = body.settings?.music?.file;
  if (music && (path.basename(music) !== music || music.startsWith('.'))) throw new HttpError(400, 'Invalid music file name.');
  const p = await mutate(pid(req), (proj) => {
    if (typeof body.title === 'string') proj.title = body.title.slice(0, 120);
    if (body.settings) proj.settings = { ...proj.settings, ...body.settings, music: { ...proj.settings.music, ...body.settings.music }, providers: { ...proj.settings.providers, ...body.settings.providers } };
    if (body.brief) proj.brief = { ...proj.brief, ...body.brief };
    if (Array.isArray(body.scenes)) proj.scenes = mergeScenes(proj.scenes, body.scenes);
  });
  res.json(p);
}));

const UPLOAD_TYPES: Record<string, string[]> = {
  'scene-image': ['.png', '.jpg', '.jpeg', '.webp'],
  'scene-video': ['.mp4', '.mov', '.webm'],
  'reference-image': ['.png', '.jpg', '.jpeg', '.webp'],
  'reference-video': ['.mp4', '.mov', '.webm'],
  music: ['.mp3', '.wav', '.m4a', '.ogg'],
};

app.post('/api/projects/:id/upload', express.raw({ type: () => true, limit: '1gb' }), h(async (req, res) => {
  const id = pid(req);
  const purpose = String(req.query.purpose ?? '');
  const ext = path.extname(String(req.query.name ?? '')).toLowerCase();
  if (!UPLOAD_TYPES[purpose]) throw new HttpError(400, 'Unknown upload purpose.');
  if (!UPLOAD_TYPES[purpose].includes(ext)) throw new HttpError(400, `Use one of: ${UPLOAD_TYPES[purpose].join(', ')}`);
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'The file is empty.');
  read(id);
  const file = `upload-${purpose}-${Date.now()}${ext}`;
  fs.writeFileSync(path.join(mediaDir(id), file), req.body);
  const sceneId = String(req.query.scene ?? '');
  let notes: string | undefined, frames: string[] = [];
  if (purpose === 'reference-video') ({ notes, frames } = await analyzeReference(path.join(mediaDir(id), file), mediaDir(id)));
  const p = await mutate(id, (proj) => {
    const scene = proj.scenes.find((s) => s.id === sceneId);
    if (purpose === 'scene-image' && scene) { scene.image = file; if (scene.layout !== 'image') scene.layout = 'image'; scene.status = { ...scene.status, visual: 'done', error: undefined }; }
    if (purpose === 'scene-video' && scene) { scene.video = file; scene.layout = 'video'; scene.status = { ...scene.status, visual: 'done', error: undefined }; }
    if (purpose === 'music') proj.settings.music = { ...proj.settings.music, file, label: String(req.query.name).slice(0, 80) };
    if (purpose === 'reference-image') proj.brief.referenceImages = [...(proj.brief.referenceImages ?? []), file];
    if (purpose === 'reference-video') {
      proj.brief.referenceVideo = file;
      proj.brief.referenceNotes = notes;
      proj.brief.referenceImages = [...(proj.brief.referenceImages ?? []), ...frames];
    }
  });
  res.json(p);
}));

// Reads an article from a link into the brief; the user sees and can edit the text before the writer uses it.
app.post('/api/projects/:id/source', h(async (req, res) => {
  const id = pid(req); read(id);
  const url = String(req.body.url ?? '');
  const article = await readArticle(url);
  res.json(await mutate(id, (proj) => { proj.brief = { ...proj.brief, source: article.text, sourceName: article.name, sourceUrl: url.trim() }; }));
}));

app.post('/api/projects/:id/storyboard', h((req, res) => {
  const id = pid(req); read(id);
  const llm = String(req.body.provider ?? 'pollinations');
  res.json(startJob(id, 'storyboard', 'Storyboard', (r) => generateStoryboard(id, llm, r)));
}));

app.post('/api/projects/:id/assets', h((req, res) => {
  const id = pid(req); read(id);
  const opts = { sceneIds: Array.isArray(req.body.sceneIds) ? req.body.sceneIds.map(String) : undefined, voice: req.body.voice !== false, visual: req.body.visual !== false };
  const label = opts.sceneIds?.length === 1 ? 'Regenerate scene' : 'Generate assets';
  res.json(startJob(id, 'assets', label, (r) => generateAssets(id, opts, r)));
}));

app.post('/api/projects/:id/music', h((req, res) => {
  const id = pid(req); read(id);
  res.json(startJob(id, 'music', 'Music', () => generateMusic(id, String(req.body.provider ?? 'ambient'), String(req.body.prompt ?? ''))));
}));

app.post('/api/projects/:id/render', h((req, res) => {
  const id = pid(req); read(id);
  const aspect = ['9:16', '16:9', '1:1'].includes(req.body.aspect) ? req.body.aspect : undefined;
  const height = req.body.quality === '720p' ? 1280 : 1920;
  res.json(startJob(id, 'render', 'Export video', (r) => renderProject(id, { aspect, height }, r)));
}));

app.get('/api/projects/:id/jobs', h((req, res) => res.json(projectJobs(pid(req)))));
app.get('/api/jobs/:id', h((req, res) => {
  const job = getJob(String(req.params.id));
  if (!job) throw new HttpError(404, 'Job not found (the server may have restarted).');
  res.json(job);
}));

app.get('/api/projects/:id/subtitles.srt', h((req, res) => {
  const p = read(pid(req));
  res.type('application/x-subrip').attachment(`${p.title}.srt`).send(toSrt(p.scenes));
}));

// Everything needed to reopen or remix the project elsewhere: project.json, media, renders, subtitles.
app.get('/api/projects/:id/export.zip', h((req, res) => {
  const p = read(pid(req));
  const zip = new AdmZip();
  zip.addLocalFolder(projectDir(p.id), '', (f) => !f.endsWith('.tmp'));
  zip.addFile('subtitles.srt', Buffer.from(toSrt(p.scenes)));
  res.type('application/zip').attachment(`${p.title.replace(/[^\w\- ]+/g, '').trim() || 'project'}.zip`).send(zip.toBuffer());
}));

app.use('/media/:id', (req, res, next) => {
  try { express.static(mediaDir(String(req.params.id)), { fallthrough: false })(req, res, next); }
  catch (e) { next(e); }
});
app.use('/sfx', express.static(paths.sfx));

app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found' }); });
app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const status = err instanceof HttpError ? err.status : err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message });
});

async function main() {
  await ensureSfx().catch((e) => console.warn(`Sound effects unavailable: ${(e as Error).message}`));
  if (process.argv.includes('--prod')) {
    const dist = path.join(ROOT, 'web', 'dist');
    if (!fs.existsSync(dist)) throw new Error('Run "npm run build" first, or use "npm run dev".');
    app.use(express.static(dist));
    app.use((_req, res) => res.sendFile(path.join(dist, 'index.html')));
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ configFile: path.join(ROOT, 'vite.config.ts'), server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }
  app.listen(config.port, '127.0.0.1', async (err?: NodeJS.ErrnoException) => {
    const url = `http://localhost:${config.port}`;
    if (err) {
      // A second double-click finds the studio already running: open that one instead of failing.
      const running = err.code === 'EADDRINUSE' && await fetch(`${url}/api/health`).then((r) => r.ok, () => false);
      if (!running) { console.error(err.code === 'EADDRINUSE' ? `Port ${config.port} is used by another program. Put PORT=4322 in the .env file and start again.` : err); process.exit(1); }
      console.log(`Shortform Video Studio is already running → ${url}`);
    } else console.log(`Shortform Video Studio → ${url}`);
    // The start scripts pass --open so people who double-click them land in the app.
    if (process.argv.includes('--open')) {
      const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
      spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true }).on('error', () => undefined).unref();
    }
  });
}

main().catch((e) => { console.error(e); process.exit(1); });
