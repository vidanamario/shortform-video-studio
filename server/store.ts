// Projects are plain folders: data/projects/<id>/project.json plus a media/ folder of assets.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Project, ProjectSettings, Scene } from '../remotion/types.ts';
import { paths } from './config.ts';

export const newId = () => crypto.randomBytes(6).toString('hex');
const SAFE_ID = /^[a-f0-9]{12}$/;

export function projectDir(id: string): string {
  if (!SAFE_ID.test(id)) throw new HttpError(400, 'Invalid project id');
  return path.join(paths.projects, id);
}
export const mediaDir = (id: string) => path.join(projectDir(id), 'media');

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export function defaultSettings(): ProjectSettings {
  return {
    format: 'explainer', aspect: '9:16', targetDuration: 45, style: 'pulse', imageStyle: 'flat-vector',
    language: 'es-MX', voice: 'es-MX-JorgeNeural', captions: 'karaoke', music: { volume: 0.18 },
    seed: Math.floor(Math.random() * 1e6),
    providers: { llm: 'pollinations', tts: 'edge', image: 'pollinations', video: 'fal' },
  };
}

export function createProject(title: string, settings: Partial<ProjectSettings>): Project {
  const now = new Date().toISOString();
  const p: Project = {
    id: newId(), title: title.trim() || 'Untitled video', createdAt: now, updatedAt: now,
    settings: { ...defaultSettings(), ...settings }, brief: {}, scenes: [], renders: [],
  };
  fs.mkdirSync(mediaDir(p.id), { recursive: true });
  write(p);
  return p;
}

export function listProjects(): Project[] {
  return fs.readdirSync(paths.projects)
    .filter((d) => SAFE_ID.test(d) && fs.existsSync(path.join(paths.projects, d, 'project.json')))
    .map((d) => read(d))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function read(id: string): Project {
  const file = path.join(projectDir(id), 'project.json');
  if (!fs.existsSync(file)) throw new HttpError(404, 'Project not found');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function write(p: Project) {
  p.updatedAt = new Date().toISOString();
  const file = path.join(projectDir(p.id), 'project.json');
  fs.writeFileSync(file + '.tmp', JSON.stringify(p, null, 2));
  fs.renameSync(file + '.tmp', file); // atomic replace so a crash never leaves half a file
}

// Serialize every change to a project so concurrent jobs never overwrite each other's results.
const queues = new Map<string, Promise<unknown>>();
export function mutate(id: string, fn: (p: Project) => void): Promise<Project> {
  const run = (queues.get(id) ?? Promise.resolve()).then(() => { const p = read(id); fn(p); write(p); return p; });
  queues.set(id, run.catch(() => undefined));
  return run;
}

export function updateScene(id: string, sceneId: string, fn: (s: Scene) => void): Promise<Project> {
  return mutate(id, (p) => { const s = p.scenes.find((x) => x.id === sceneId); if (s) fn(s); });
}

// Fields written only by generation jobs and uploads. The browser's copy may be stale (a job can finish
// while the user types), so saves never change them; a save that edits the narration drops the old voice-over.
const ASSET_KEYS = ['audio', 'audioDuration', 'words', 'iconFile', 'image', 'video', 'status'] as const;

export function mergeScenes(server: Scene[], client: Scene[]): Scene[] {
  const byId = new Map(server.map((s) => [s.id, s]));
  return client.map((c) => {
    // Scene ids end up in file names: accept only plain ids from the browser.
    const out: Scene = { ...c, id: /^[\w-]{1,40}$/.test(c.id ?? '') ? c.id : newId() };
    const s = byId.get(out.id);
    for (const k of ASSET_KEYS) delete out[k];
    if (!s) return { ...out, status: { voice: 'idle', visual: 'idle' } };
    for (const k of ASSET_KEYS) if (s[k] !== undefined) (out as unknown as Record<string, unknown>)[k] = s[k];
    if (s.audio && c.narration !== s.narration) {
      delete out.audio; delete out.audioDuration; delete out.words;
      out.status = { ...out.status, voice: 'idle' };
    }
    return out;
  });
}

export function trashProject(id: string) {
  const dir = projectDir(id);
  if (!fs.existsSync(dir)) throw new HttpError(404, 'Project not found');
  fs.renameSync(dir, path.join(paths.trash, `${id}-${Date.now()}`)); // recoverable, not deleted
}
