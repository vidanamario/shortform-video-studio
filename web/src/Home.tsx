import React, { useEffect, useState } from 'react';
import type { Aspect, Project, ProjectSettings } from '../../remotion/types.ts';
import { IMAGE_STYLES, STYLES } from '../../remotion/types.ts';
import { api, type Voice } from './api.ts';
import { FORMATS, Field, LANGUAGES, Select } from './ui.tsx';

export function Home({ projects, error, open }: { projects: Project[] | null; error: string; open: (id: string) => void }) {
  return (
    <main className="doc">
      <h1 className="page-title">All videos</h1>
      <p className="lede">Turn a news article, a note or an idea into a vertical video for Reels, TikTok and Shorts. The free tools are already set up.</p>
      <ol className="callout steps-how">
        <li><strong>New video</strong>: pick a format and a voice.</li>
        <li><strong>Brief</strong>: paste an article, a note or a link, then press <em>Write storyboard</em>.</li>
        <li><strong>Storyboard</strong>: check the scenes and press <em>Generate voices and visuals</em>.</li>
        <li><strong>Edit</strong> and <strong>Export</strong>: watch the preview, then press <em>Export MP4</em>.</li>
      </ol>
      {error && <p className="error">{error}</p>}
      <div className="gallery-head">
        <h2>{projects ? `${projects.length} video${projects.length === 1 ? '' : 's'}` : 'Loading…'}</h2>
        <a className="btn primary" href="#/new">New video</a>
      </div>
      <section className="gallery">
        {projects?.map((p) => (
          <button key={p.id} className="card" onClick={() => open(p.id)}>
            <span className="card-cover">
              {p.renders[0] ? <video src={`/media/${p.id}/${p.renders[0].file}#t=1`} muted preload="metadata" /> : <span className="muted small">{p.scenes.length ? `${p.scenes.length} scenes` : 'No scenes yet'}</span>}
            </span>
            <span className="card-title">{p.title}</span>
            <span className="card-meta">{FORMATS.find((f) => f.at(0) === p.settings.format)?.[1]}, {p.settings.aspect}, edited {new Date(p.updatedAt).toLocaleDateString()}</span>
          </button>
        ))}
      </section>
    </main>
  );
}

export function NewProject({ onCancel, onCreated }: { onCancel: () => void; onCreated: (p: Project) => void }) {
  const [title, setTitle] = useState('');
  const [s, setS] = useState<Partial<ProjectSettings>>({ format: 'explainer', aspect: '9:16', targetDuration: 45, style: 'pulse', imageStyle: 'flat-vector', language: 'es-MX', voice: 'es-MX-JorgeNeural' });
  const [voices, setVoices] = useState<Voice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: Partial<ProjectSettings>) => setS((x) => ({ ...x, ...k }));

  useEffect(() => {
    api.voices('edge', s.language!).then((v) => {
      const local = v.filter((x) => x.lang === s.language);
      const list = local.length ? local : v;
      setVoices(list);
      if (!list.some((x) => x.id === s.voice)) set({ voice: list[0]?.id });
    }).catch((e) => setError(`Could not load voices: ${e.message}`));
  }, [s.language]);

  const create = async () => {
    setBusy(true);
    try {
      onCreated(await api.create(title, s));
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <main className="doc">
      <h1 className="page-title">New video</h1>
      <h2>Format</h2>
      <div className="format-pick" role="radiogroup" aria-label="Format">
        {FORMATS.map(([id, name, desc]) => (
          <button key={id} role="radio" aria-checked={s.format === id} className={`format${s.format === id ? ' on' : ''}`} onClick={() => set({ format: id as ProjectSettings['format'] })}>
            <strong>{name}</strong><span>{desc}</span>
          </button>
        ))}
      </div>
      <h2>Settings</h2>
      <div className="props">
        <Field label="Working title"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Leave empty to let the storyboard name it" /></Field>
        <Field label="Aspect ratio"><Select<Aspect> value={s.aspect!} onChange={(v) => set({ aspect: v })} options={[['9:16', '9:16 vertical'], ['1:1', '1:1 square'], ['16:9', '16:9 landscape']]} /></Field>
        <Field label="Target length"><Select value={String(s.targetDuration)} onChange={(v) => set({ targetDuration: Number(v) })} options={[['15', '15 seconds'], ['30', '30 seconds'], ['45', '45 seconds'], ['60', '60 seconds'], ['90', '90 seconds']]} /></Field>
        {s.format === 'explainer'
          ? <Field label="Visual style"><Select value={s.style!} onChange={(v) => set({ style: v })} options={Object.entries(STYLES).map(([k, v]) => [k, v.name])} /></Field>
          : <Field label="Image style"><Select value={s.imageStyle!} onChange={(v) => set({ imageStyle: v })} options={Object.entries(IMAGE_STYLES).map(([k, v]) => [k, v.name])} /></Field>}
        <Field label="Language"><Select value={s.language!} onChange={(v) => set({ language: v })} options={LANGUAGES} /></Field>
        <Field label="Voice" hint="Free Microsoft Edge voices. Switch to ElevenLabs later in the brief."><Select value={s.voice ?? ''} onChange={(v) => set({ voice: v })} options={voices.map((v) => [v.id, `${v.name} (${v.gender ?? v.lang})`])} /></Field>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary" onClick={create} disabled={busy || !s.voice}>{busy ? 'Creating…' : 'Create video'}</button>
      </div>
    </main>
  );
}
