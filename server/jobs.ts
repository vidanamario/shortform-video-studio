// In-memory job tracker. Work runs async (I/O-bound AI calls) or in the render worker process.
import { newId } from './store.ts';

export interface Job {
  id: string;
  projectId: string;
  kind: string;
  label: string;
  status: 'running' | 'done' | 'error';
  progress: number; // 0..1
  message: string;
  error?: string;
  result?: unknown;
  startedAt: number;
  finishedAt?: number;
}

const jobs = new Map<string, Job>();
export type Report = (progress: number, message?: string) => void;

export function startJob(projectId: string, kind: string, label: string, work: (report: Report) => Promise<unknown>): Job {
  const job: Job = { id: newId(), projectId, kind, label, status: 'running', progress: 0, message: 'Starting', startedAt: Date.now() };
  jobs.set(job.id, job);
  const report: Report = (p, m) => { job.progress = Math.max(0, Math.min(1, p)); if (m) job.message = m; };
  work(report)
    .then((result) => { job.status = 'done'; job.progress = 1; job.message = 'Done'; job.result = result; })
    .catch((e: Error) => { job.status = 'error'; job.error = e.message; job.message = 'Failed'; console.error(`[job ${kind}]`, e); })
    .finally(() => { job.finishedAt = Date.now(); });
  return job;
}

export const getJob = (id: string) => jobs.get(id);

export function projectJobs(projectId: string): Job[] {
  const cutoff = Date.now() - 10 * 60_000;
  return [...jobs.values()].filter((j) => j.projectId === projectId && (j.status === 'running' || (j.finishedAt ?? 0) > cutoff));
}
