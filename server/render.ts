import { fork, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { ROOT } from './config.ts';
import { newId } from './store.ts';
import type { Report } from './jobs.ts';

let worker: ChildProcess | null = null;
const pending = new Map<string, { report: Report; resolve: () => void; reject: (e: Error) => void }>();

function getWorker(): ChildProcess {
  if (worker && worker.connected) return worker;
  worker = fork(path.join(ROOT, 'server', 'render-worker.ts'), { stdio: 'inherit' });
  worker.on('message', (m: { id: string; stage?: string; progress?: number; done?: boolean; error?: string }) => {
    const p = pending.get(m.id);
    if (!p) return;
    if (m.error) { pending.delete(m.id); p.reject(new Error(m.error)); }
    else if (m.done) { pending.delete(m.id); p.resolve(); }
    else p.report(m.progress ?? 0, m.stage);
  });
  worker.on('exit', (code) => {
    for (const [id, p] of pending) { p.reject(new Error(`Render process exited (code ${code})`)); pending.delete(id); }
    worker = null;
  });
  return worker;
}

export function renderVideo(inputProps: Record<string, unknown>, out: string, report: Report, crf = 18): Promise<void> {
  const id = newId();
  return new Promise((resolve, reject) => {
    pending.set(id, { report, resolve, reject });
    getWorker().send({ id, inputProps, out, crf });
  });
}
