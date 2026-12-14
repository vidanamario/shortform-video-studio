import React, { useEffect, useMemo, useState } from 'react';
import {
  AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, continueRender, delayRender, interpolate,
  random, spring, useCurrentFrame, useVideoConfig,
} from 'remotion';
import { TransitionSeries, linearTiming, type TransitionPresentation } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { slide } from '@remotion/transitions/slide';
import { wipe } from '@remotion/transitions/wipe';
import { pushCut } from '@remotion/transitions/push-cut';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/800.css';
import '@fontsource/montserrat/900.css';
import type { Scene, StylePreset, VideoProps, Word } from './types.ts';
import { FPS, STYLES, sceneFrames } from './types.ts';
import { estimateWords, overlapFrames, phrases, sceneStarts, totalFrames } from './timing.ts';

type Ctx = { style: StylePreset; u: number; W: number; H: number; dark: boolean; media: (p?: string) => string | undefined };

const presentation = (t: Scene['transition']): TransitionPresentation<Record<string, unknown>> => {
  const p = t === 'slide' ? slide({ direction: 'from-right' }) : t === 'wipe' ? wipe({ direction: 'from-left' }) : t === 'zoom' ? pushCut() : fade();
  return p as unknown as TransitionPresentation<Record<string, unknown>>;
};

function useFontsReady(font: string) {
  const [handle] = useState(() => delayRender(`font ${font}`));
  useEffect(() => {
    Promise.all(['700', '800', '900'].map((w) => document.fonts.load(`${w} 64px "${font}"`)))
      .finally(() => continueRender(handle));
  }, [font, handle]);
}

export const Video: React.FC<VideoProps> = ({ project, assetBase, sfxBase, width, height }) => {
  const style = STYLES[project.settings.style] ?? STYLES.pulse;
  useFontsReady(style.font);
  const dark = !['paper', 'pastel'].includes(project.settings.style);
  const ctx: Ctx = {
    style, W: width, H: height, u: Math.min(width, height) / 1080, dark,
    media: (p) => (p ? `${assetBase}/${p.split('/').map(encodeURIComponent).join('/')}` : undefined),
  };
  const scenes = project.scenes;
  const { music } = project.settings;
  return (
    <AbsoluteFill style={{ fontFamily: `"${style.font}", sans-serif`, backgroundColor: style.backgrounds[0], color: style.text }}>
      <TransitionSeries>
        {scenes.map((s, i) => {
          const ov = overlapFrames(scenes, i);
          return (
            <React.Fragment key={s.id}>
              <TransitionSeries.Sequence durationInFrames={sceneFrames(s)}>
                <SceneView scene={s} index={i} ctx={ctx} sfxBase={sfxBase} captions={project.settings.captions} />
              </TransitionSeries.Sequence>
              {ov > 0 && <TransitionSeries.Transition presentation={presentation(s.transition)} timing={linearTiming({ durationInFrames: ov })} />}
            </React.Fragment>
          );
        })}
      </TransitionSeries>
      <Chrome brand={project.settings.brand} badge={project.settings.badge} watermark={project.settings.watermark} ctx={ctx} />
      {music.file && <Music src={ctx.media(music.file)!} volume={music.volume} scenes={scenes} />}
    </AbsoluteFill>
  );
};

// Background music, ducked while someone is speaking.
const Music: React.FC<{ src: string; volume: number; scenes: Scene[] }> = ({ src, volume, scenes }) => {
  const gains = useMemo(() => {
    const n = totalFrames(scenes);
    const speaking = new Float32Array(n);
    const starts = sceneStarts(scenes);
    scenes.forEach((s, i) => {
      if (!s.audio) return;
      const a = starts[i], b = Math.min(n, a + Math.round((s.audioDuration ?? s.duration) * FPS));
      for (let f = a; f < b; f++) speaking[f] = 1;
    });
    const out = new Float32Array(n);
    let level = speaking[0] ?? 0;
    for (let f = 0; f < n; f++) { level += (speaking[f] - level) * 0.15; out[f] = volume * (1 - 0.65 * level); }
    return out;
  }, [scenes, volume]);
  const total = gains.length;
  return <Audio src={src} loop volume={(f) => {
    const fadeOut = interpolate(f, [total - 30, total], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (gains[Math.min(total - 1, f)] ?? volume) * fadeOut;
  }} />;
};

const Chrome: React.FC<{ brand?: string; badge?: string; watermark?: string; ctx: Ctx }> = ({ brand, badge, watermark, ctx }) => {
  const { u, style } = ctx;
  const pill: React.CSSProperties = {
    position: 'absolute', top: 44 * u, padding: `${10 * u}px ${22 * u}px`, borderRadius: 999, fontSize: 26 * u,
    fontWeight: 800, background: style.chipBg, color: style.chipText, letterSpacing: 0.5 * u, opacity: 0.92,
  };
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {brand && <div style={{ ...pill, left: 44 * u }}>{brand}</div>}
      {badge && <div style={{ ...pill, right: 44 * u }}>{badge}</div>}
      {watermark && <div style={{ position: 'absolute', right: 40 * u, bottom: 110 * u, fontSize: 28 * u, fontWeight: 800, opacity: 0.45, color: style.text }}>{watermark}</div>}
    </AbsoluteFill>
  );
};

const SceneView: React.FC<{ scene: Scene; index: number; ctx: Ctx; sfxBase: string; captions: string }> = ({ scene, index, ctx, sfxBase, captions }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { style } = ctx;
  const bg = style.backgrounds[(scene.bg ?? index) % style.backgrounds.length];
  const fullBleed = (scene.layout === 'image' && scene.image) || (scene.layout === 'video' && scene.video);
  const p = frame / Math.max(1, sceneFrames(scene));
  return (
    <AbsoluteFill style={{ backgroundColor: bg }}>
      {!fullBleed && <Backdrop ctx={ctx} seed={scene.id} />}
      <AbsoluteFill style={{ transform: cameraTransform(scene.camera, p, fullBleed ? 0.16 : 0.07), transformOrigin: '50% 55%' }}>
        {fullBleed ? <Media scene={scene} ctx={ctx} /> : <Visual scene={scene} ctx={ctx} />}
      </AbsoluteFill>
      {fullBleed && <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,0) 32%, rgba(0,0,0,0) 62%, rgba(0,0,0,.55) 100%)' }} />}
      {fullBleed && scene.headline && <Headline text={scene.headline} ctx={ctx} top={0.62} size={84} />}
      {scene.label && <Chip text={scene.label} ctx={ctx} />}
      {captions !== 'none' && scene.narration && <Captions scene={scene} ctx={ctx} mode={captions} />}
      {scene.source && <Footer text={scene.source} ctx={ctx} />}
      {scene.audio && <Audio src={ctx.media(scene.audio)!} />}
      {scene.sfx !== 'none' && <Sequence durationInFrames={Math.min(durationInFrames, 45)}><Audio src={`${sfxBase}/${scene.sfx}.mp3`} volume={0.45} /></Sequence>}
    </AbsoluteFill>
  );
};

function cameraTransform(camera: Scene['camera'], p: number, amount: number): string {
  const e = p; // linear motion reads calmer than eased motion for slow camera moves
  const pan = amount * 100 * 0.45;
  switch (camera) {
    case 'zoom-in': return `scale(${1 + amount * e})`;
    case 'zoom-out': return `scale(${1 + amount * (1 - e)})`;
    case 'pan-left': return `scale(${1 + amount}) translateX(${pan * (0.5 - e)}%)`;
    case 'pan-right': return `scale(${1 + amount}) translateX(${pan * (e - 0.5)}%)`;
    case 'pan-up': return `scale(${1 + amount}) translateY(${pan * (0.5 - e)}%)`;
    case 'pan-down': return `scale(${1 + amount}) translateY(${pan * (e - 0.5)}%)`;
    default: return 'none';
  }
}

const Backdrop: React.FC<{ ctx: Ctx; seed: string }> = ({ ctx, seed }) => {
  const frame = useCurrentFrame();
  const { W, H, u, dark } = ctx;
  const dots = Array.from({ length: 26 }, (_, i) => {
    const x = random(`${seed}x${i}`) * W, y0 = random(`${seed}y${i}`) * H, r = (2 + random(`${seed}r${i}`) * 5) * u;
    const y = (y0 - frame * (0.4 + random(`${seed}s${i}`)) * u + H) % H;
    return <div key={i} style={{ position: 'absolute', left: x, top: y, width: r, height: r, borderRadius: r, background: dark ? '#fff' : '#000', opacity: 0.12 + 0.12 * random(`${seed}o${i}`) }} />;
  });
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 55% at 50% 38%, ${dark ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.7)'}, rgba(0,0,0,0) 70%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 55%, ${dark ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.08)'} 100%)` }} />
      {dots}
    </AbsoluteFill>
  );
};

const Media: React.FC<{ scene: Scene; ctx: Ctx }> = ({ scene, ctx }) => {
  const fill: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover' };
  if (scene.layout === 'video' && scene.video) return <OffthreadVideo src={ctx.media(scene.video)!} muted style={fill} />;
  return <Img src={ctx.media(scene.image)!} style={fill} />;
};

// Visual templates for code-rendered scenes.
const Visual: React.FC<{ scene: Scene; ctx: Ctx }> = ({ scene, ctx }) => {
  switch (scene.layout) {
    case 'stat': return <StatVisual scene={scene} ctx={ctx} />;
    case 'icon': return <IconVisual scene={scene} ctx={ctx} />;
    case 'list': return <ListVisual scene={scene} ctx={ctx} />;
    case 'calendar': return <CalendarVisual scene={scene} ctx={ctx} />;
    default: return (
      <>
        {scene.headline && <Headline text={scene.headline} ctx={ctx} top={scene.iconFile ? 0.3 : 0.4} size={118} />}
        {scene.iconFile && <Icon file={scene.iconFile} ctx={ctx} size={430} top={0.68} delay={8} />}
        {!scene.headline && !scene.iconFile && scene.image && <Icon file={scene.image} ctx={ctx} size={620} top={0.58} delay={0} round />}
      </>
    );
  }
};

function useEnter(delay = 0, damping = 14) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, mass: 0.7 } });
}

const Headline: React.FC<{ text: string; ctx: Ctx; top: number; size: number }> = ({ text, ctx, top, size }) => {
  const frame = useCurrentFrame();
  const { u, H, W, style } = ctx;
  const lines = text.split(/\n|\|/).map((l) => l.trim()).filter(Boolean);
  return (
    <div style={{ position: 'absolute', top: top * H, left: 0, width: W, transform: 'translateY(-50%)', textAlign: 'center', padding: `0 ${70 * u}px`, boxSizing: 'border-box' }}>
      {lines.map((line, i) => {
        const t = interpolate(frame - 4 - i * 5, [0, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
        return (
          <div key={i} style={{ fontSize: size * u, lineHeight: 1.06, fontWeight: 900, opacity: t, filter: `blur(${(1 - t) * 14 * u}px)`, transform: `translateY(${(1 - t) * 40 * u}px)`, textWrap: 'balance' as never }}>
            {line.split(/(\*[^*]+\*)/).map((part, j) => part.startsWith('*') && part.endsWith('*')
              ? <span key={j} style={{ color: style.accent }}>{part.slice(1, -1)}</span>
              : <span key={j}>{part}</span>)}
          </div>
        );
      })}
    </div>
  );
};

const Chip: React.FC<{ text: string; ctx: Ctx }> = ({ text, ctx }) => {
  const frame = useCurrentFrame();
  const { u, H, W, style } = ctx;
  const t = interpolate(frame - 2, [0, 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', top: 0.205 * H, left: 0, width: W, display: 'flex', justifyContent: 'center' }}>
      <div style={{
        background: style.chipBg, color: style.accent, padding: `${16 * u}px ${34 * u}px`, borderRadius: 22 * u, fontWeight: 900,
        fontSize: 46 * u, textTransform: 'uppercase', letterSpacing: 0.5 * u, boxShadow: `0 ${10 * u}px ${30 * u}px rgba(0,0,0,.25)`,
        opacity: t, filter: `blur(${(1 - t) * 10 * u}px)`, transform: `scale(${0.92 + 0.08 * t})`, maxWidth: W - 120 * u, textAlign: 'center',
      }}>{text}</div>
    </div>
  );
};

const Footer: React.FC<{ text: string; ctx: Ctx }> = ({ text, ctx }) => {
  const { u, W, style } = ctx;
  return (
    <div style={{ position: 'absolute', bottom: 40 * u, left: 0, width: W, display: 'flex', justifyContent: 'center' }}>
      <div style={{ background: style.chipBg, color: style.chipText, fontSize: 22 * u, fontWeight: 800, padding: `${8 * u}px ${20 * u}px`, borderRadius: 999, opacity: 0.85, maxWidth: W - 100 * u, textAlign: 'center' }}>{text}</div>
    </div>
  );
};

const Icon: React.FC<{ file: string; ctx: Ctx; size: number; top: number; delay: number; round?: boolean }> = ({ file, ctx, size, top, delay, round }) => {
  const frame = useCurrentFrame();
  const { u, W, H } = ctx;
  const s = useEnter(delay, 11);
  const bob = Math.sin((frame - delay) / 14) * 10 * u;
  const px = size * u;
  return (
    <div style={{ position: 'absolute', left: (W - px) / 2, top: top * H - px / 2, width: px, height: px, transform: `translateY(${bob}px) scale(${s})`, filter: `drop-shadow(0 ${24 * u}px ${30 * u}px rgba(0,0,0,.28))` }}>
      <Img src={ctx.media(file)!} style={{ width: '100%', height: '100%', objectFit: round ? 'cover' : 'contain', borderRadius: round ? 48 * u : 0 }} />
    </div>
  );
};

function countUp(value: string, t: number): string {
  const m = value.match(/^([^\d-]*)(-?[\d.,]*\d)(.*)$/);
  if (!m) return value;
  const [, pre, num, post] = m;
  const commas = num.includes(',') && !/,\d{1,2}$/.test(num);
  const clean = commas ? num.replace(/,/g, '') : num.replace(',', '.');
  const target = parseFloat(clean);
  if (!isFinite(target)) return value;
  const decimals = (clean.split('.')[1] ?? '').length;
  const cur = target * t;
  const txt = commas ? cur.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : cur.toFixed(decimals);
  return `${pre}${num.includes(',') && !commas ? txt.replace('.', ',') : txt}${post}`;
}

const StatVisual: React.FC<{ scene: Scene; ctx: Ctx }> = ({ scene, ctx }) => {
  const frame = useCurrentFrame();
  const { u, W, H, style } = ctx;
  const s = useEnter(6, 13);
  const t = interpolate(frame - 6, [0, 24], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: (x) => 1 - Math.pow(1 - x, 3) });
  const value = scene.value ?? '';
  return (
    <>
      {scene.headline && <Headline text={scene.headline} ctx={ctx} top={0.33} size={88} />}
      {scene.iconFile && <Icon file={scene.iconFile} ctx={ctx} size={330} top={scene.headline ? 0.5 : 0.45} delay={2} />}
      <div style={{ position: 'absolute', left: 0, width: W, top: (scene.iconFile ? 0.72 : 0.55) * H, transform: `translateY(-50%) scale(${s})`, display: 'flex', justifyContent: 'center' }}>
        <div style={{ background: 'rgba(0,0,0,0.28)', border: `${3 * u}px solid rgba(255,255,255,0.12)`, borderRadius: 40 * u, padding: `${22 * u}px ${70 * u}px`, fontSize: (value.length > 9 ? 120 : 170) * u, fontWeight: 900, color: style.accent2, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', maxWidth: W - 80 * u }}>
          {countUp(value, t)}
        </div>
      </div>
    </>
  );
};

const IconVisual: React.FC<{ scene: Scene; ctx: Ctx }> = ({ scene, ctx }) => {
  const frame = useCurrentFrame();
  const { u, W, H, style } = ctx;
  const stampAt = 14;
  const st = spring({ frame: frame - stampAt, fps: FPS, config: { damping: 9, mass: 0.6 } });
  return (
    <>
      {scene.headline && <Headline text={scene.headline} ctx={ctx} top={0.33} size={88} />}
      {scene.iconFile && <Icon file={scene.iconFile} ctx={ctx} size={scene.headline ? 470 : 560} top={scene.headline ? 0.6 : 0.55} delay={4} />}
      {scene.value && (
        <div style={{ position: 'absolute', left: W / 2 + 40 * u, top: (scene.headline ? 0.7 : 0.66) * H, opacity: st > 0.02 ? 1 : 0, transform: `rotate(-12deg) scale(${2.2 - 1.2 * st})`, transformOrigin: 'center' }}>
          <div style={{ border: `${8 * u}px solid ${style.stamp}`, color: style.stamp, fontSize: 84 * u, fontWeight: 900, padding: `${4 * u}px ${26 * u}px`, borderRadius: 18 * u, background: 'rgba(255,255,255,0.9)', whiteSpace: 'nowrap' }}>{scene.value}</div>
        </div>
      )}
    </>
  );
};

const ListVisual: React.FC<{ scene: Scene; ctx: Ctx }> = ({ scene, ctx }) => {
  const frame = useCurrentFrame();
  const { u, W, H, style } = ctx;
  const items = (scene.items ?? []).slice(0, 5);
  const gap = Math.max(6, Math.floor((sceneFrames(scene) * 0.55) / Math.max(1, items.length)));
  return (
    <>
      {scene.headline && <Headline text={scene.headline} ctx={ctx} top={0.33} size={84} />}
      <div style={{ position: 'absolute', top: (scene.headline ? 0.45 : 0.36) * H, left: 80 * u, width: W - 160 * u, display: 'flex', flexDirection: 'column', gap: 26 * u }}>
        {items.map((it, i) => {
          const t = spring({ frame: frame - 6 - i * gap, fps: FPS, config: { damping: 15 } });
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 26 * u, background: style.card, color: style.cardText, borderRadius: 26 * u, padding: `${24 * u}px ${30 * u}px`, fontSize: 50 * u, fontWeight: 800, opacity: t, transform: `translateX(${(1 - t) * 80 * u}px)`, boxShadow: `0 ${8 * u}px ${24 * u}px rgba(0,0,0,.18)` }}>
              <div style={{ flex: 'none', width: 58 * u, height: 58 * u, borderRadius: 999, background: style.accent, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34 * u, fontWeight: 900 }}>{i + 1}</div>
              <div style={{ lineHeight: 1.15 }}>{it}</div>
            </div>
          );
        })}
      </div>
    </>
  );
};

const CalendarVisual: React.FC<{ scene: Scene; ctx: Ctx }> = ({ scene, ctx }) => {
  const frame = useCurrentFrame();
  const { u, W, H } = ctx;
  const tiles = (scene.items ?? []).slice(0, 4);
  return (
    <>
      {scene.headline && <Headline text={scene.headline} ctx={ctx} top={0.34} size={88} />}
      <div style={{ position: 'absolute', top: 0.58 * H, left: 0, width: W, transform: 'translateY(-50%)', display: 'flex', justifyContent: 'center', gap: 46 * u }}>
        {tiles.map((tile, i) => {
          const [head, ...rest] = tile.trim().split(/\s+/);
          const big = rest.length ? rest.join(' ') : head;
          const t = spring({ frame: frame - 6 - i * 8, fps: FPS, config: { damping: 11, mass: 0.6 } });
          return (
            <div key={i} style={{ width: 230 * u, borderRadius: 30 * u, overflow: 'hidden', background: '#fff', color: '#1d2230', textAlign: 'center', transform: `scale(${t}) rotate(${(1 - t) * -8}deg)`, boxShadow: `0 ${14 * u}px ${30 * u}px rgba(0,0,0,.3)` }}>
              {rest.length > 0 && <div style={{ background: '#ef4136', color: '#fff', fontSize: 44 * u, fontWeight: 900, padding: `${10 * u}px 0` }}>{head}</div>}
              <div style={{ fontSize: (big.length > 3 ? 90 : 130) * u, fontWeight: 900, padding: `${10 * u}px 0 ${18 * u}px` }}>{big}</div>
            </div>
          );
        })}
      </div>
    </>
  );
};

const Captions: React.FC<{ scene: Scene; ctx: Ctx; mode: string }> = ({ scene, ctx, mode }) => {
  const frame = useCurrentFrame();
  const { u, W, H, style } = ctx;
  const words: Word[] = useMemo(
    () => (scene.words?.length ? scene.words : estimateWords(scene.narration, scene.audioDuration ?? scene.duration)),
    [scene.words, scene.narration, scene.audioDuration, scene.duration],
  );
  const t = frame / FPS;
  const groups = phrases(words, mode === 'bold' ? 3 : 5);
  const g = groups.find((p) => t >= p[0].start - 0.05 && t < (p[p.length - 1].end + 0.25)) ?? null;
  if (!g) return null;
  if (mode === 'bold') {
    return (
      <div style={{ position: 'absolute', top: 0.76 * H, left: 60 * u, width: W - 120 * u, textAlign: 'center', fontSize: 92 * u, fontWeight: 900, lineHeight: 1.1, textTransform: 'uppercase', WebkitTextStroke: `${10 * u}px #000`, paintOrder: 'stroke fill' }}>
        {g.map((w, i) => {
          const active = t >= w.start && t < w.end + 0.05;
          const pop = active ? interpolate(t - w.start, [0, 0.08], [1.15, 1], { extrapolateRight: 'clamp' }) : 1;
          return <span key={i} style={{ display: 'inline-block', margin: `0 ${10 * u}px`, color: active ? style.accent : '#fff', transform: `scale(${pop})` }}>{w.text}</span>;
        })}
      </div>
    );
  }
  // karaoke: words appear as they are spoken; the current word is bright, earlier ones dim.
  const spoken = g.filter((w) => t >= w.start - 0.02);
  return (
    <div style={{ position: 'absolute', top: 0.11 * H, left: 90 * u, width: W - 180 * u, textAlign: 'center', fontSize: 52 * u, fontWeight: 800, lineHeight: 1.25, minHeight: 70 * u }}>
      {spoken.map((w, i) => (
        <span key={i} style={{ color: i === spoken.length - 1 ? style.text : style.muted, marginRight: 14 * u }}>{w.text}</span>
      ))}
    </div>
  );
};
