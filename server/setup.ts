// First-run checks shown on the Setup page: each free tool is tried with a tiny real call, so the user
// learns what works before writing a brief. Also downloads the Ollama model on request.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { config } from './config.ts';
import type { Report } from './jobs.ts';
import { geminiLLM, pollinationsKeyed, pollinationsKeyless } from './providers/llm.ts';
import { pollinationsImage } from './providers/media.ts';
import { edgeTTS } from './providers/tts.ts';

const e = config.env;
const ollamaBase = () => e('OLLAMA_BASE_URL', 'http://localhost:11434/v1').replace(/\/v1\/?$/, '');
export const ollamaModel = () => e('OLLAMA_MODEL', 'llama3.1:8b');

const tryIt = (fn: () => Promise<unknown>) => fn().then(() => null, (err: Error) => err.message);

async function ollamaStatus() {
  try {
    const res = await fetch(`${ollamaBase()}/api/tags`, { signal: AbortSignal.timeout(2000) });
    const { models = [] } = await res.json() as { models?: { name: string }[] };
    const want = ollamaModel().includes(':') ? ollamaModel() : `${ollamaModel()}:latest`;
    return { running: true, model: ollamaModel(), hasModel: models.some((m) => m.name === want) };
  } catch {
    return { running: false, model: ollamaModel(), hasModel: false };
  }
}

export async function checkSetup() {
  const tmp = path.join(os.tmpdir(), `shortform-check-${process.pid}.jpg`);
  // Storyboard-sized on purpose: Pollinations has answered short requests while refusing long ones. Without a key
  // this spends the free reply of the next 45 seconds; the writer waits that out by itself.
  const longCheck = `${'This is a check that long requests work. '.repeat(60)}Reply with the single word OK.`;
  const [writer, gemini, voices, images, ollama] = await Promise.all([
    tryIt(() => (e('POLLINATIONS_API_KEY') ? pollinationsKeyed : pollinationsKeyless).complete(longCheck, 'Say OK.')),
    e('GEMINI_API_KEY') ? tryIt(() => geminiLLM.complete(longCheck, 'Say OK.')) : false as const,
    tryIt(async () => { if (!(await edgeTTS.voices('en')).length) throw new Error('No voices came back.'); }),
    tryIt(() => pollinationsImage.generate({ prompt: 'a red apple', width: 64, height: 64, seed: 1, outFile: tmp })),
    ollamaStatus(),
  ]);
  fs.rmSync(tmp, { force: true });
  return { writer, gemini, voices, images, ollama };
}

// Streams Ollama's own download progress (newline-separated JSON) into the job.
export async function pullOllamaModel(report: Report) {
  const res = await fetch(`${ollamaBase()}/api/pull`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: ollamaModel() }),
  }).catch(() => { throw new Error('Ollama is not running. Install it, open it once, then try again.'); });
  if (!res.ok || !res.body) throw new Error(`Ollama returned ${res.status}: ${(await res.text()).slice(0, 200)}`);
  let buf = '';
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
    buf += chunk;
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const line of lines.filter(Boolean)) {
      const m = JSON.parse(line) as { status?: string; completed?: number; total?: number; error?: string };
      if (m.error) throw new Error(`Ollama: ${m.error}`);
      const gb = (n = 0) => (n / 1e9).toFixed(1);
      report(m.total ? (m.completed ?? 0) / m.total : 0, m.total ? `${m.status}: ${gb(m.completed)} of ${gb(m.total)} GB` : m.status);
    }
  }
  return { model: ollamaModel() };
}
