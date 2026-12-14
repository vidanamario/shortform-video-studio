import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpegStatic from 'ffmpeg-static';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (fs.existsSync(path.join(ROOT, '.env'))) process.loadEnvFile(path.join(ROOT, '.env'));

const env = (k: string, d = '') => (process.env[k] ?? d).trim();

export const config = {
  port: Number(env('PORT', '4321')),
  dataDir: path.resolve(ROOT, env('DATA_DIR', 'data')),
  // FFmpeg comes with `npm install` (ffmpeg-static); FFMPEG_PATH overrides it with your own build.
  ffmpeg: env('FFMPEG_PATH') || (ffmpegStatic as unknown as string | null) || 'ffmpeg',
  renderConcurrency: env('RENDER_CONCURRENCY') ? Number(env('RENDER_CONCURRENCY')) : null,
  env,
};

export const paths = {
  projects: path.join(config.dataDir, 'projects'),
  trash: path.join(config.dataDir, 'trash'),
  sfx: path.join(config.dataDir, 'sfx'),
  bundle: path.join(config.dataDir, '.bundle'),
};
for (const p of Object.values(paths)) fs.mkdirSync(p, { recursive: true });
