import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Project, Scene } from '../../remotion/types.ts';
import { api, type Job, type ProviderInfo } from './api.ts';
import { BriefTab } from './BriefTab.tsx';
import { StoryboardTab } from './StoryboardTab.tsx';
import { EditTab } from './EditTab.tsx';
import { ExportTab } from './ExportTab.tsx';

export type Tab = 'brief' | 'storyboard' | 'edit' | 'export';
const TABS: [Tab, string][] = [['brief', 'Brief'], ['storyboard', 'Storyboard'], ['edit', 'Edit'], ['export', 'Export']];

export interface StudioCtx {
  project: Project;
  providers: ProviderInfo[];
  jobs: Job[];
  edit: (changes: Partial<Pick<Project, 'title' | 'settings' | 'brief' | 'scenes'>>) => void;
  editScene: (id: string, changes: Partial<Scene>) => void;
  run: (start: () => Promise<Job>) => Promise<void>;
  replace: (p: Project) => void;
  save: () => Promise<void>;
  busy: (kind?: string) => boolean;
  go: (tab: Tab) => void;
  error: (msg: string) => void;
}

export function Studio({ id, tab, go, home }: { id: string; tab: Tab; go: (t: Tab) => void; home: () => void }) {
  const [project, setProject] = useState<Project | null>(null);
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState('');
  const latest = useRef<Project | null>(null);
  const dirty = useRef(new Set<string>());
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    api.project(id).then((p) => { latest.current = p; setProject(p); }).catch((e) => setError(e.message));
    api.providers().then(setProviders).catch(() => undefined);
    api.jobs(id).then(setJobs).catch(() => undefined);
  }, [id]);

  // Autosave: local state is the source of truth for what the user types; the server owns generated assets.
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (!dirty.current.size || !latest.current) return;
    const keys = [...dirty.current];
    dirty.current.clear();
    const body = Object.fromEntries(keys.map((k) => [k, latest.current![k as keyof Project]]));
    try {
      const saved = await api.patch(id, body);
      if (!dirty.current.size) { latest.current = saved; setProject(saved); }
    } catch (e) { setError(`Not saved: ${(e as Error).message}`); keys.forEach((k) => dirty.current.add(k)); }
  }, [id]);

  const refresh = useCallback(async () => {
    await flush();
    const p = await api.project(id);
    if (!dirty.current.size) { latest.current = p; setProject(p); }
  }, [flush, id]);

  const edit: StudioCtx['edit'] = (changes) => {
    if (!latest.current) return;
    latest.current = { ...latest.current, ...changes };
    setProject(latest.current);
    Object.keys(changes).forEach((k) => dirty.current.add(k));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 700);
  };
  const editScene: StudioCtx['editScene'] = (sid, changes) =>
    edit({ scenes: latest.current!.scenes.map((s) => (s.id === sid ? { ...s, ...changes } : s)) });

  // Poll jobs while any runs; refresh the project as scenes finish so status dots update live.
  const running = jobs.some((j) => j.status === 'running');
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(async () => {
      const list = await api.jobs(id).catch(() => null);
      if (!list) return;
      setJobs(list);
      await refresh().catch(() => undefined);
      for (const j of list) if (j.status === 'error' && !jobs.find((x) => x.id === j.id && x.status === 'error')) setError(`${j.label} failed: ${j.error}`);
    }, 1200);
    return () => window.clearInterval(t);
  }, [running, id, refresh, jobs]);

  const run: StudioCtx['run'] = async (start) => {
    setError('');
    try {
      await flush();
      const job = await start();
      setJobs((js) => [...js.filter((j) => j.id !== job.id), job]);
    } catch (e) { setError((e as Error).message); }
  };

  if (!project) return <main className="studio-loading">{error ? <p className="error">{error} <button className="btn" onClick={home}>Back to all videos</button></p> : 'Opening project…'}</main>;

  const ctx: StudioCtx = {
    project, providers, jobs, edit, editScene, run, go, save: flush,
    replace: (p) => { latest.current = p; setProject(p); },
    busy: (kind) => jobs.some((j) => j.status === 'running' && (!kind || j.kind === kind)),
    error: setError,
  };
  const active = jobs.filter((j) => j.status === 'running');

  return (
    <>
      <header className="topbar">
        <nav className="crumbs" aria-label="Breadcrumb">
          <button className="crumb" onClick={async () => { await flush(); home(); }}>All videos</button>
          <span aria-hidden>/</span>
          <span className="crumb-now">{project.title}</span>
        </nav>
        <div className="jobs" aria-live="polite">
          {active.map((j) => (
            <div key={j.id} className="job">
              <span>{j.label}: {j.message}</span>
              <span className="bar"><span style={{ width: `${Math.round(j.progress * 100)}%` }} /></span>
            </div>
          ))}
        </div>
      </header>
      <div className={`doc${tab === 'edit' || tab === 'storyboard' ? ' wide' : ''}`}>
        <input className="page-title" value={project.title} onChange={(e) => edit({ title: e.target.value })} aria-label="Video title" />
        <nav className="views" aria-label="Steps">
          {TABS.map(([t, label], i) => (
            <button key={t} className={`view${tab === t ? ' on' : ''}`} aria-current={tab === t ? 'step' : undefined} onClick={() => { flush(); go(t); }}>
              <span className="view-n">{i + 1}</span>{label}
            </button>
          ))}
        </nav>
        {error && <div className="banner error" role="alert"><span>{error}</span><button className="btn ghost small" onClick={() => setError('')}>Dismiss</button></div>}
        {tab === 'brief' && <BriefTab ctx={ctx} />}
        {tab === 'storyboard' && <StoryboardTab ctx={ctx} />}
        {tab === 'edit' && <EditTab ctx={ctx} />}
        {tab === 'export' && <ExportTab ctx={ctx} />}
      </div>
    </>
  );
}
