// End-to-end check against a running server (npm run dev): brief -> storyboard -> assets -> music -> MP4.
// Uses only free providers by default. Usage: node scripts/smoke.ts [format] [llm]
// Set ARTICLE_URL to build the video from a web article instead of a topic.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { ROOT, config } from '../server/config.ts';

const BASE = process.env.STUDIO_URL ?? 'http://localhost:4321';
const format = process.argv[2] ?? 'explainer';
const llm = process.argv[3] ?? 'pollinations';

async function api(method: string, url: string, body?: unknown) {
  const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json();
  if (!res.ok) throw new Error(`${method} ${url}: ${data.error}`);
  return data;
}

async function waitJob(job: { id: string; label: string }) {
  for (;;) {
    const j = await api('GET', `/api/jobs/${job.id}`);
    process.stdout.write(`\r  ${j.label}: ${Math.round(j.progress * 100)}% ${j.message}`.padEnd(70));
    if (j.status === 'done') { console.log(); return j; }
    if (j.status === 'error') { console.log(); throw new Error(`${j.label} failed: ${j.error}`); }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

const t0 = Date.now();
const p = await api('POST', '/api/projects', {
  title: `Smoke test ${format}`,
  settings: { format, targetDuration: 20, language: 'es-MX', voice: 'es-MX-JorgeNeural', style: 'pulse', imageStyle: 'storybook', brand: 'Studio', badge: 'DEMO' },
});
if (process.env.ARTICLE_URL) await api('POST', `/api/projects/${p.id}/source`, { url: process.env.ARTICLE_URL });
else await api('PATCH', `/api/projects/${p.id}`, { brief: { topic: 'Por qué el cielo es azul: la dispersión de Rayleigh explicada en corto' } });
await waitJob(await api('POST', `/api/projects/${p.id}/storyboard`, { provider: llm }));
const withScenes = await api('GET', `/api/projects/${p.id}`);
console.log(`  ${withScenes.scenes.length} scenes:`, withScenes.scenes.map((s: { layout: string }) => s.layout).join(', '));
await waitJob(await api('POST', `/api/projects/${p.id}/assets`, {}));
await waitJob(await api('POST', `/api/projects/${p.id}/music`, { provider: 'ambient' }));
const ready = await api('GET', `/api/projects/${p.id}`);
const failed = ready.scenes.filter((s: { status?: { error?: string } }) => s.status?.error);
for (const s of failed) console.log('  scene warning:', s.status.error);
const job = await waitJob(await api('POST', `/api/projects/${p.id}/render`, { quality: '720p' }));
const file = path.join(ROOT, 'data', 'projects', p.id, 'media', job.result.file);
const probe = spawnSync(config.ffmpeg, ['-hide_banner', '-i', file]).stderr.toString();
console.log(probe.split('\n').filter((l) => /Duration|Stream/.test(l)).join('\n').trim());
console.log(`OK in ${Math.round((Date.now() - t0) / 1000)} s → ${file}`);
