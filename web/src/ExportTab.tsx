import React, { useState } from 'react';
import type { Aspect, CaptionStyle } from '../../remotion/types.ts';
import { api } from './api.ts';
import type { StudioCtx } from './Studio.tsx';
import { Field, Select } from './ui.tsx';

export function ExportTab({ ctx }: { ctx: StudioCtx }) {
  const { project: p } = ctx;
  const s = p.settings;
  const [aspect, setAspect] = useState<Aspect>(s.aspect);
  const [quality, setQuality] = useState('1080p');
  const job = ctx.jobs.find((j) => j.kind === 'render' && j.status === 'running');
  const noVoice = p.scenes.filter((x) => x.narration.trim() && !x.audio).length;
  const noVisual = p.scenes.filter((x) => x.status?.visual === 'error').length;
  const base = `/media/${p.id}/`;

  return (
    <main className="tab export">
      <section className="panel">
        <h2>Export</h2>
        <div className="props">
          <Field label="Aspect ratio" hint={aspect !== s.aspect ? 'Layouts adapt; check the result.' : undefined}>
            <Select<Aspect> value={aspect} onChange={setAspect} options={[['9:16', '9:16 for Reels, TikTok, Shorts'], ['1:1', '1:1 for feeds'], ['16:9', '16:9 for YouTube']]} />
          </Field>
          <Field label="Quality"><Select value={quality} onChange={setQuality} options={[['1080p', '1080p'], ['720p', '720p, faster']]} /></Field>
          <Field label="Captions burned in"><Select<CaptionStyle> value={s.captions} onChange={(v) => ctx.edit({ settings: { ...s, captions: v } })} options={[['karaoke', 'Karaoke, top'], ['bold', 'Bold words, lower third'], ['none', 'Off (use the .srt file)']]} /></Field>
          <Field label="Watermark" hint="Leave empty for none."><input value={s.watermark ?? ''} onChange={(e) => ctx.edit({ settings: { ...s, watermark: e.target.value } })} /></Field>
        </div>
        {noVisual > 0 && <p className="notice">{noVisual} scene{noVisual > 1 ? 's have' : ' has'} no visual because generating it failed; {noVisual > 1 ? 'they' : 'it'} will show only the background. <button className="btn small" onClick={() => ctx.go('storyboard')}>Fix in the storyboard</button></p>}
        {noVoice > 0 && <p className="notice">{noVoice} scene{noVoice > 1 ? 's need' : ' needs'} a voice-over before exporting. <button className="btn small" onClick={() => ctx.go('storyboard')}>Open the storyboard</button></p>}
        <div className="row">
          <button className="btn record big" disabled={!!job || noVoice > 0 || !p.scenes.length} onClick={() => ctx.run(() => api.render(p.id, aspect, quality))}>
            {job ? 'Exporting…' : 'Export MP4'}
          </button>
          {job && (
            <div className="render-progress" aria-live="polite">
              <span className="bar big"><span style={{ width: `${Math.round(job.progress * 100)}%` }} /></span>
              <span className="muted small">{job.message} {Math.round(job.progress * 100)} %</span>
            </div>
          )}
        </div>
        <p className="muted small">Rendering runs on this computer and costs nothing. The first export of a session also prepares the renderer, so it takes longer.</p>
      </section>

      <section className="panel">
        <h2>Downloads</h2>
        <div className="row">
          <a className="btn" href={`/api/projects/${p.id}/export.zip`} download>Project folder (.zip)</a>
          <a className="btn" href={`/api/projects/${p.id}/subtitles.srt`} download>Subtitles (.srt)</a>
        </div>
        <p className="muted small">The project folder holds the storyboard, every voice-over, image, clip and music file, and all exports.</p>
        {p.renders.length ? (
          <ul className="renders">
            {p.renders.map((r) => (
              <li key={r.id}>
                <video src={base + r.file} controls preload="metadata" style={{ aspectRatio: `${r.width} / ${r.height}` }} />
                <div>
                  <strong>{r.width}×{r.height}</strong>
                  <span className="muted small">{new Date(r.createdAt).toLocaleString()}</span>
                  <a className="btn small" href={base + r.file} download>MP4</a>
                  {r.srt && <a className="btn small ghost" href={base + r.srt} download>SRT</a>}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="muted">No exports yet.</p>}
      </section>
    </main>
  );
}
