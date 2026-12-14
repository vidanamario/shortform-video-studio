import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import type { CaptionStyle, Scene } from '../../remotion/types.ts';
import { FPS, STYLES, dimensions, sceneFrames } from '../../remotion/types.ts';
import { sceneStarts, totalFrames } from '../../remotion/timing.ts';
import { Video } from '../../remotion/Video.tsx';
import { api } from './api.ts';
import type { StudioCtx } from './Studio.tsx';
import { CheckNote, SceneFields, newScene, sceneColor } from './StoryboardTab.tsx';
import { Dot, Field, Select, UploadButton, fmtSec } from './ui.tsx';

const round1 = (n: number) => Math.round(n * 10) / 10;

export function EditTab({ ctx }: { ctx: StudioCtx }) {
  const { project: p } = ctx;
  const player = useRef<PlayerRef>(null);
  const [selected, setSelected] = useState<string | null>(p.scenes[0]?.id ?? null);
  const { width, height } = dimensions(p.settings.aspect);
  const inputProps = useMemo(() => ({ project: p, assetBase: `/media/${p.id}`, sfxBase: '/sfx', width, height }), [p, width, height]);
  const frames = Math.max(1, totalFrames(p.scenes));
  const scene = p.scenes.find((s) => s.id === selected);
  const noVoice = p.scenes.filter((s) => s.narration.trim() && !s.audio).length;

  const seekScene = (id: string) => {
    setSelected(id);
    const i = p.scenes.findIndex((s) => s.id === id);
    player.current?.seekTo(sceneStarts(p.scenes)[i] + 20); // past the incoming crossfade
  };

  if (!p.scenes.length) {
    return <main className="tab empty"><h2>Nothing to edit yet</h2><p>Write a storyboard first.</p><button className="btn primary" onClick={() => ctx.go('brief')}>Open the brief</button></main>;
  }

  return (
    <main className="tab edit">
      <div className="edit-top">
        <section className={`monitor a${p.settings.aspect.replace(':', '')}`} aria-label="Preview">
          <Player
            ref={player}
            component={Video}
            inputProps={inputProps}
            durationInFrames={frames}
            compositionWidth={width}
            compositionHeight={height}
            fps={FPS}
            controls
            clickToPlay
            spaceKeyToPlayOrPause
            style={{ width: '100%', borderRadius: 14, overflow: 'hidden' }}
          />
          <p className="muted small">{fmtSec(frames / FPS)} at {width}×{height}. The export renders exactly this preview.</p>
          {noVoice > 0 && (
            <div className="notice">
              {noVoice} scene{noVoice > 1 ? 's have' : ' has'} no voice-over yet.
              <button className="btn small primary" disabled={ctx.busy('assets')} onClick={() => ctx.run(() => api.assets(p.id, {}))}>Generate assets</button>
            </div>
          )}
        </section>
        <aside className="inspector">
          <div className="seg" role="tablist">
            <button role="tab" aria-selected={!!scene} className={scene ? 'on' : ''} onClick={() => setSelected(selected ?? p.scenes[0].id)}>Scene</button>
            <button role="tab" aria-selected={!scene} className={!scene ? 'on' : ''} onClick={() => setSelected(null)}>Video settings</button>
          </div>
          {scene ? <SceneInspector ctx={ctx} scene={scene} onDelete={() => setSelected(null)} /> : <ProjectInspector ctx={ctx} />}
        </aside>
      </div>
      <Timeline ctx={ctx} player={player} selected={selected} onPick={seekScene} />
    </main>
  );
}

function SceneInspector({ ctx, scene, onDelete }: { ctx: StudioCtx; scene: Scene; onDelete: () => void }) {
  const { project: p } = ctx;
  const i = p.scenes.findIndex((s) => s.id === scene.id);
  const working = ctx.busy('assets');
  const upload = async (f: File, purpose: string) => {
    try { await ctx.save(); ctx.replace(await api.upload(p.id, f, purpose, scene.id)); } catch (e) { ctx.error((e as Error).message); }
  };
  const move = (d: number) => {
    const next = [...p.scenes];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    ctx.edit({ scenes: next });
  };
  return (
    <div className="inspector-body">
      <div className="inspector-head">
        <h3>Scene {i + 1}</h3>
        <span className="status"><Dot state={scene.status?.voice} title="Voice" /> Voice <Dot state={scene.status?.visual} title="Visual" /> Visual</span>
      </div>
      {scene.status?.error && <p className="error small">{scene.status.error}</p>}
      {scene.check && <CheckNote ctx={ctx} scene={scene} />}
      <Field label="Narration and subtitles" hint={scene.audio ? 'Changing the words removes the old voice-over until you re-voice.' : undefined} wide>
        <textarea rows={3} value={scene.narration} onChange={(e) => ctx.editScene(scene.id, { narration: e.target.value })} />
      </Field>
      <div className="row">
        <button className="btn small primary" disabled={working || !scene.narration.trim()} onClick={() => ctx.run(() => api.assets(p.id, { sceneIds: [scene.id], visual: false }))}>Re-voice</button>
        <button className="btn small" disabled={working} onClick={() => ctx.run(() => api.assets(p.id, { sceneIds: [scene.id], voice: false }))}>New visual</button>
        <UploadButton accept="image/png,image/jpeg,image/webp" onFile={(f) => upload(f, 'scene-image')}>Use my image</UploadButton>
        <UploadButton accept="video/mp4,video/quicktime,video/webm" onFile={(f) => upload(f, 'scene-video')}>Use my clip</UploadButton>
      </div>
      <div className="row">
        <Field label="Duration (seconds)">
          <input type="number" min={1} max={30} step={0.1} value={Math.round(scene.duration * 10) / 10} onChange={(e) => ctx.editScene(scene.id, { duration: Math.max(1, Number(e.target.value) || 1), durationLocked: true })} />
        </Field>
        {scene.durationLocked && scene.audioDuration && <button className="link" onClick={() => ctx.editScene(scene.id, { durationLocked: false, duration: round1(Math.max(2, scene.audioDuration! + 0.45)) })}>Fit to voice ({fmtSec(scene.audioDuration)})</button>}
      </div>
      <SceneFields ctx={ctx} scene={scene} />
      <div className="row">
        <button className="btn small ghost" disabled={i === 0} onClick={() => move(-1)}>Move earlier</button>
        <button className="btn small ghost" disabled={i === p.scenes.length - 1} onClick={() => move(1)}>Move later</button>
        <button className="btn small ghost" onClick={() => ctx.edit({ scenes: [...p.scenes.slice(0, i + 1), newScene(), ...p.scenes.slice(i + 1)] })}>Insert scene after</button>
        <button className="btn small ghost danger" onClick={() => { ctx.edit({ scenes: p.scenes.filter((s) => s.id !== scene.id) }); onDelete(); }}>Delete scene</button>
      </div>
    </div>
  );
}

function ProjectInspector({ ctx }: { ctx: StudioCtx }) {
  const { project: p, providers } = ctx;
  const s = p.settings;
  const setS = (k: Partial<typeof s>) => ctx.edit({ settings: { ...s, ...k } });
  const musicProviders = providers.filter((x) => x.kind === 'music');
  const [musicId, setMusicId] = useState('ambient');
  const [prompt, setPrompt] = useState('');
  const chosen = musicProviders.find((x) => x.id === musicId);
  const uploadMusic = async (f: File) => {
    try { await ctx.save(); ctx.replace(await api.upload(p.id, f, 'music')); } catch (e) { ctx.error((e as Error).message); }
  };
  return (
    <div className="inspector-body">
      <div className="grid">
        <Field label="Captions"><Select<CaptionStyle> value={s.captions} onChange={(v) => setS({ captions: v })} options={[['karaoke', 'Karaoke, top'], ['bold', 'Bold words, lower third'], ['none', 'Off']]} /></Field>
        <Field label="Color style"><Select value={s.style} onChange={(v) => setS({ style: v })} options={Object.entries(STYLES).map(([k, v]) => [k, v.name])} /></Field>
        <Field label="Brand, top left"><input value={s.brand ?? ''} onChange={(e) => setS({ brand: e.target.value })} placeholder="Your channel" /></Field>
        <Field label="Badge, top right"><input value={s.badge ?? ''} onChange={(e) => setS({ badge: e.target.value })} placeholder="MON 14 DEC" /></Field>
        <Field label="Watermark" hint="Small text in the bottom corner. Leave empty for none." wide><input value={s.watermark ?? ''} onChange={(e) => setS({ watermark: e.target.value })} /></Field>
      </div>
      <h3>Music</h3>
      {s.music.file ? (
        <div className="music-now">
          <span>{s.music.label ?? s.music.file}</span>
          <label className="range">Volume <input type="range" min={0} max={0.6} step={0.02} value={s.music.volume} onChange={(e) => setS({ music: { ...s.music, volume: Number(e.target.value) } })} /></label>
          <button className="btn small ghost danger" onClick={() => setS({ music: { ...s.music, file: '', label: '' } })}>Remove music</button>
        </div>
      ) : <p className="muted small">No music. The voice ducks the music automatically when you add some.</p>}
      <div className="grid">
        <Field label="Make music with">
          <Select value={musicId} onChange={setMusicId} options={musicProviders.map((x) => [x.id, `${x.name}${x.unavailable ? ' (not set up)' : ''}`])} />
          {chosen?.unavailable && <span className="provider-status warn">{chosen.unavailable}</span>}
        </Field>
        {musicId !== 'ambient' && <Field label="Describe the music" wide><input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="calm lo-fi beat, no vocals" /></Field>}
      </div>
      <div className="row">
        <button className="btn small primary" disabled={ctx.busy('music') || !!chosen?.unavailable} onClick={() => ctx.run(() => api.music(p.id, musicId, prompt))}>{ctx.busy('music') ? 'Making music…' : 'Make music'}</button>
        <UploadButton accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,.m4a" onFile={uploadMusic}>Use my track</UploadButton>
      </div>
    </div>
  );
}

function Timeline({ ctx, player, selected, onPick }: { ctx: StudioCtx; player: React.RefObject<PlayerRef | null>; selected: string | null; onPick: (id: string) => void }) {
  const { project: p } = ctx;
  const scenes = p.scenes;
  const track = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [pxPerSec, setPxPerSec] = useState<number | null>(null); // frozen while resizing so the edge follows the pointer
  const total = scenes.reduce((a, s) => a + s.duration, 0);

  const resize = (e: React.PointerEvent, s: Scene) => {
    e.preventDefault(); e.stopPropagation();
    const scale = track.current!.clientWidth / total;
    const x0 = e.clientX, d0 = s.duration;
    setPxPerSec(scale);
    const moveFn = (ev: PointerEvent) => ctx.editScene(s.id, { duration: Math.min(30, Math.max(1, round1(d0 + (ev.clientX - x0) / scale))), durationLocked: true });
    const up = () => { window.removeEventListener('pointermove', moveFn); window.removeEventListener('pointerup', up); setPxPerSec(null); };
    window.addEventListener('pointermove', moveFn);
    window.addEventListener('pointerup', up);
  };
  const drop = (targetId: string) => {
    if (!drag || drag === targetId) return;
    const moving = scenes.find((s) => s.id === drag)!;
    const rest = scenes.filter((s) => s.id !== drag);
    rest.splice(rest.findIndex((s) => s.id === targetId) + (scenes.findIndex((s) => s.id === drag) < scenes.findIndex((s) => s.id === targetId) ? 1 : 0), 0, moving);
    ctx.edit({ scenes: rest });
    setDrag(null);
  };

  return (
    <section className="timeline" aria-label="Timeline">
      <div className="timeline-head">
        <span>Timeline</span>
        <span className="muted small">Drag a scene to reorder it, drag its right edge to change its length, click to jump there.</span>
      </div>
      <div className="track" ref={track}>
        {scenes.map((s, i) => (
          <div
            key={s.id}
            className={`clip${selected === s.id ? ' on' : ''}${drag === s.id ? ' dragging' : ''}`}
            style={pxPerSec ? { width: s.duration * pxPerSec, flex: 'none', background: sceneColor(ctx, s, i) } : { flexGrow: s.duration, flexBasis: 0, background: sceneColor(ctx, s, i) }}
            draggable
            onDragStart={() => setDrag(s.id)}
            onDragEnd={() => setDrag(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => drop(s.id)}
            onClick={() => onPick(s.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(s.id); } }}
            role="button"
            tabIndex={0}
            aria-label={`Scene ${i + 1}, ${fmtSec(s.duration)}: ${s.narration.slice(0, 60)}`}
          >
            <span className="clip-n">{i + 1}</span>
            <span className="clip-text">{s.headline?.replace(/[*|]/g, ' ') || s.narration}</span>
            <span className="clip-dur">{s.duration.toFixed(1)}</span>
            {!s.audio && s.narration.trim() && <span className="clip-flag" title="No voice-over yet">no voice</span>}
            <span className="handle" onPointerDown={(e) => resize(e, s)} aria-hidden />
          </div>
        ))}
        <Playhead player={player} scenes={scenes} total={total} />
      </div>
    </section>
  );
}

// Own component so playback updates do not re-render the whole editor.
function Playhead({ player, scenes, total }: { player: React.RefObject<PlayerRef | null>; scenes: Scene[]; total: number }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const pl = player.current;
    if (!pl) return;
    const on = (e: { detail: { frame: number } }) => setFrame(e.detail.frame);
    pl.addEventListener('frameupdate', on);
    pl.addEventListener('seeked', on);
    return () => { pl.removeEventListener('frameupdate', on); pl.removeEventListener('seeked', on); };
  }, [player]);
  const starts = sceneStarts(scenes);
  let i = scenes.length - 1;
  while (i > 0 && starts[i] > frame) i--;
  const before = scenes.slice(0, i).reduce((a, s) => a + s.duration, 0);
  const within = Math.min((frame - starts[i]) / sceneFrames(scenes[i]), 1) * scenes[i].duration;
  return <div className="playhead" style={{ left: `${((before + within) / total) * 100}%` }} aria-hidden />;
}
