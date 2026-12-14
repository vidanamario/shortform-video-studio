import React from 'react';
import type { Camera, Layout, Scene, Sfx, Transition } from '../../remotion/types.ts';
import { STYLES } from '../../remotion/types.ts';
import { api } from './api.ts';
import type { StudioCtx } from './Studio.tsx';
import { Dot, Field, Select, fmtSec } from './ui.tsx';

export const LAYOUTS: [Layout, string][] = [
  ['headline', 'Headline'], ['stat', 'Big number'], ['icon', 'Illustration'], ['list', 'List'],
  ['calendar', 'Dates'], ['image', 'AI image'], ['video', 'AI video clip'],
];
export const CAMERAS: [Camera, string][] = [
  ['static', 'Still'], ['zoom-in', 'Slow zoom in'], ['zoom-out', 'Slow zoom out'], ['pan-left', 'Pan left'],
  ['pan-right', 'Pan right'], ['pan-up', 'Pan up'], ['pan-down', 'Pan down'],
];
export const TRANSITIONS: [Transition, string][] = [['cut', 'Cut'], ['fade', 'Fade'], ['slide', 'Slide'], ['wipe', 'Wipe'], ['zoom', 'Push']];
export const SFXS: [Sfx, string][] = [['none', 'None'], ['whoosh', 'Whoosh'], ['pop', 'Pop'], ['tick', 'Tick']];

export const sceneColor = (ctx: StudioCtx, s: Scene, i: number) => {
  const bgs = (STYLES[ctx.project.settings.style] ?? STYLES.pulse).backgrounds;
  return bgs[(s.bg ?? i) % bgs.length];
};

export function Thumb({ ctx, scene, index }: { ctx: StudioCtx; scene: Scene; index: number }) {
  const base = `/media/${ctx.project.id}/`;
  const art = scene.layout === 'video' && scene.video ? <video src={base + scene.video} muted loop autoPlay playsInline />
    : (scene.layout === 'image' || scene.layout === 'video') && scene.image ? <img src={base + scene.image} alt="" />
    : scene.iconFile ? <img className="icon" src={base + scene.iconFile} alt="" /> : null;
  return <div className="thumb" style={{ background: sceneColor(ctx, scene, index) }}>{art ?? <span className="thumb-n">{index + 1}</span>}</div>;
}

export function CheckNote({ ctx, scene }: { ctx: StudioCtx; scene: Scene }) {
  return <p className="notice small">{scene.check} <button className="link" onClick={() => ctx.editScene(scene.id, { check: undefined })}>Mark as checked</button></p>;
}

export function newScene(): Scene {
  return {
    id: crypto.randomUUID().replace(/-/g, '').slice(0, 12), description: '', narration: '', layout: 'headline', headline: '',
    camera: 'zoom-in', sfx: 'none', transition: 'fade', duration: 4, status: { voice: 'idle', visual: 'idle' },
  };
}

// Fields shared by the storyboard cards and the editor inspector.
export function SceneFields({ ctx, scene }: { ctx: StudioCtx; scene: Scene }) {
  const set = (c: Partial<Scene>) => ctx.editScene(scene.id, c);
  const ai = scene.layout === 'image' || scene.layout === 'video';
  return (
    <div className="grid scene-fields">
      <Field label="Layout"><Select value={scene.layout} onChange={(v) => set({ layout: v })} options={LAYOUTS} /></Field>
      {!ai && <Field label="Chip text" hint="Short topic label above the visual."><input value={scene.label ?? ''} onChange={(e) => set({ label: e.target.value })} /></Field>}
      <Field label="Headline" hint="Use | for a line break, *word* for the accent color." wide><input value={scene.headline ?? ''} onChange={(e) => set({ headline: e.target.value })} /></Field>
      {scene.layout === 'stat' && <Field label="Big number"><input value={scene.value ?? ''} onChange={(e) => set({ value: e.target.value })} placeholder="-25 %" /></Field>}
      {(scene.layout === 'list' || scene.layout === 'calendar') && (
        <Field label={scene.layout === 'list' ? 'Items, one per line' : 'Date tiles, one per line (e.g. MON 14)'} wide>
          <textarea rows={3} value={(scene.items ?? []).join('\n')} onChange={(e) => set({ items: e.target.value.split('\n') })} />
        </Field>
      )}
      {['headline', 'stat', 'icon'].includes(scene.layout) && <Field label="Illustration" hint="An English noun, e.g. police car, bus, sun."><input value={scene.icon ?? ''} onChange={(e) => set({ icon: e.target.value })} /></Field>}
      {scene.layout === 'icon' && <Field label="Stamp text" hint="Optional, e.g. -50 %."><input value={scene.value ?? ''} onChange={(e) => set({ value: e.target.value })} /></Field>}
      {ai && <Field label="Image prompt" wide><textarea rows={2} value={scene.visualPrompt ?? ''} onChange={(e) => set({ visualPrompt: e.target.value })} /></Field>}
      {ai && <Field label="Character or subject" hint="Repeated in every prompt to keep it consistent." wide><input value={scene.subject ?? ''} onChange={(e) => set({ subject: e.target.value })} /></Field>}
      <Field label="Source credit"><input value={scene.source ?? ''} onChange={(e) => set({ source: e.target.value })} placeholder="Source: ..." /></Field>
      <Field label="Camera"><Select value={scene.camera} onChange={(v) => set({ camera: v })} options={CAMERAS} /></Field>
      <Field label="Transition to next"><Select value={scene.transition} onChange={(v) => set({ transition: v })} options={TRANSITIONS} /></Field>
      <Field label="Sound effect"><Select value={scene.sfx} onChange={(v) => set({ sfx: v })} options={SFXS} /></Field>
    </div>
  );
}

export function StoryboardTab({ ctx }: { ctx: StudioCtx }) {
  const { project: p } = ctx;
  const scenes = p.scenes;
  const total = scenes.reduce((a, s) => a + s.duration, 0);
  const setScenes = (next: Scene[]) => ctx.edit({ scenes: next });
  const move = (i: number, d: number) => {
    const next = [...scenes];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setScenes(next);
  };
  const missing = scenes.filter((s) => s.narration.trim() && !s.audio).length;
  const working = ctx.busy('assets');

  if (!scenes.length && ctx.busy('storyboard')) {
    return <main className="tab empty"><h2>Writing the storyboard…</h2><p className="muted">This usually takes 10 to 60 seconds. Scenes appear here when it is done.</p></main>;
  }
  if (!scenes.length) {
    return (
      <main className="tab empty">
        <h2>No scenes yet</h2>
        <p>Describe the video in the brief and write a storyboard, or start with an empty scene.</p>
        <div className="row">
          <button className="btn primary" onClick={() => ctx.go('brief')}>Open the brief</button>
          <button className="btn" onClick={() => setScenes([newScene()])}>Add an empty scene</button>
        </div>
      </main>
    );
  }

  return (
    <main className="tab storyboard">
      <div className="tab-head">
        <div>
          <h2>{scenes.length} scenes, {fmtSec(total)}</h2>
          <p className="muted">Target {p.settings.targetDuration} s. Durations follow the voice-over unless you set them by hand. Check every fact before you publish: AI writers can be wrong.</p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setScenes([...scenes, newScene()])}>Add scene</button>
          <button className="btn primary" disabled={working} onClick={() => ctx.run(() => api.assets(p.id, {}))}>
            {working ? 'Generating…' : missing ? `Generate voices and visuals` : 'Regenerate all assets'}
          </button>
          <button className="btn" onClick={() => ctx.go('edit')}>Preview and edit</button>
        </div>
      </div>

      <ol className="scenes">
        {scenes.map((s, i) => (
          <li key={s.id} className="scene-card">
            <div className="scene-side">
              <Thumb ctx={ctx} scene={s} index={i} />
              <div className="status">
                <Dot state={s.status?.voice} title="Voice" /> Voice
                <Dot state={s.status?.visual} title="Visual" /> Visual
              </div>
              <label className="dur">
                <input type="number" min={1} max={30} step={0.1} value={Math.round(s.duration * 10) / 10} aria-label={`Scene ${i + 1} duration in seconds`}
                  onChange={(e) => ctx.editScene(s.id, { duration: Math.max(1, Number(e.target.value) || 1), durationLocked: true })} /> s
              </label>
              {s.durationLocked && <button className="link" onClick={() => ctx.editScene(s.id, { durationLocked: false, duration: s.audioDuration ? Math.max(2, s.audioDuration + 0.45) : s.duration })}>Fit to voice</button>}
            </div>
            <div className="scene-main">
              <Field label={`Scene ${i + 1} narration`} wide>
                <textarea rows={2} value={s.narration} onChange={(e) => ctx.editScene(s.id, { narration: e.target.value })} />
              </Field>
              <Field label="What we see" wide>
                <input value={s.description} onChange={(e) => ctx.editScene(s.id, { description: e.target.value })} />
              </Field>
              <details>
                <summary>Visual, camera and sound</summary>
                <SceneFields ctx={ctx} scene={s} />
              </details>
              {s.status?.error && <p className="error small">{s.status.error}</p>}
              {s.check && <CheckNote ctx={ctx} scene={s} />}
            </div>
            <div className="scene-actions">
              <button className="btn small" disabled={working || !s.narration.trim()} onClick={() => ctx.run(() => api.assets(p.id, { sceneIds: [s.id], visual: false }))}>Re-voice</button>
              <button className="btn small" disabled={working} onClick={() => ctx.run(() => api.assets(p.id, { sceneIds: [s.id], voice: false }))}>New visual</button>
              <button className="btn small ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move scene ${i + 1} up`}>Up</button>
              <button className="btn small ghost" disabled={i === scenes.length - 1} onClick={() => move(i, 1)} aria-label={`Move scene ${i + 1} down`}>Down</button>
              <button className="btn small ghost" onClick={() => setScenes([...scenes.slice(0, i + 1), { ...s, ...newScene(), narration: s.narration, description: s.description, layout: s.layout, headline: s.headline, label: s.label, icon: s.icon, visualPrompt: s.visualPrompt, subject: s.subject }, ...scenes.slice(i + 1)])}>Duplicate</button>
              <button className="btn small ghost danger" onClick={() => setScenes(scenes.filter((x) => x.id !== s.id))}>Delete</button>
            </div>
          </li>
        ))}
      </ol>
    </main>
  );
}
