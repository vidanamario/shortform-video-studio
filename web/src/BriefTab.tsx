import React, { useEffect, useState } from 'react';
import type { Aspect, ProjectSettings } from '../../remotion/types.ts';
import { IMAGE_STYLES, STYLES } from '../../remotion/types.ts';
import { api, type ProviderInfo, type Voice } from './api.ts';
import type { StudioCtx } from './Studio.tsx';
import { FORMATS, Field, LANGUAGES, Select, UploadButton } from './ui.tsx';

const costLabel = { free: 'free', local: 'on this computer', paid: 'paid' } as const;

function providerOptions(list: ProviderInfo[], kind: string): [string, string][] {
  return list.filter((p) => p.kind === kind).map((p) => [p.id, `${p.name}${p.unavailable ? ' (not set up)' : ''}${p.verified ? '' : ' (untested adapter)'}`]);
}

function ProviderStatus({ list, kind, id }: { list: ProviderInfo[]; kind: string; id: string }) {
  const p = list.find((x) => x.kind === kind && x.id === id);
  if (!p) return null;
  return (
    <span className={`provider-status ${p.unavailable ? 'warn' : 'ok'}`}>
      <span className={`cost cost-${p.cost}`}>{costLabel[p.cost]}</span> {p.unavailable ?? p.note}
    </span>
  );
}

export function BriefTab({ ctx }: { ctx: StudioCtx }) {
  const { project: p, edit, providers } = ctx;
  const s = p.settings;
  const setS = (k: Partial<ProjectSettings>) => edit({ settings: { ...s, ...k } });
  const setP = (k: Partial<ProjectSettings['providers']>) => setS({ providers: { ...s.providers, ...k } });
  const [voices, setVoices] = useState<Voice[]>([]);
  const [llm, setLlm] = useState(s.providers.llm);

  useEffect(() => {
    api.voices(s.providers.tts, s.language)
      .then((v) => setVoices(s.providers.tts === 'edge' ? v.filter((x) => x.lang === s.language) : v))
      .catch((e) => { setVoices([]); ctx.error(`Voices: ${e.message}`); });
  }, [s.providers.tts, s.language]);

  const upload = async (f: File, purpose: string) => {
    try { await ctx.save(); ctx.replace(await api.upload(p.id, f, purpose)); } catch (e) { ctx.error((e as Error).message); }
  };
  const writeStoryboard = async () => {
    if (p.scenes.length && !confirm('Replace the current storyboard? Generated voices and images for the old scenes stay in the project folder.')) return;
    await ctx.run(() => api.storyboard(p.id, llm));
    ctx.go('storyboard');
  };
  const hasInput = Boolean(p.brief.idea?.trim() || p.brief.topic?.trim() || p.brief.script?.trim());

  return (
    <main className="tab brief">
      <section className="panel">
        <h2>What is the video about?</h2>
        <p className="lede">Give any of these. A script is used word for word; an idea or topic is written into a script for you.</p>
        <div className="grid">
          <Field label="Topic" wide><input value={p.brief.topic ?? ''} onChange={(e) => edit({ brief: { ...p.brief, topic: e.target.value } })} placeholder="e.g. Why the sky is blue" /></Field>
          <Field label="Idea or angle" wide><textarea rows={3} value={p.brief.idea ?? ''} onChange={(e) => edit({ brief: { ...p.brief, idea: e.target.value } })} placeholder="Who is it for, what should they feel or learn, facts and sources to include" /></Field>
          <Field label="Script" wide hint="Optional. Paste finished narration to keep your exact words."><textarea rows={6} value={p.brief.script ?? ''} onChange={(e) => edit({ brief: { ...p.brief, script: e.target.value } })} /></Field>
        </div>
        <div className="refs">
          <div>
            <h3>References</h3>
            <p className="muted">A reference video is measured for length and pacing (shot count); a few frames are saved as reference images.</p>
            <div className="row">
              <UploadButton accept="video/mp4,video/quicktime,video/webm" onFile={(f) => upload(f, 'reference-video')}>Add reference video</UploadButton>
              <UploadButton accept="image/png,image/jpeg,image/webp" onFile={(f) => upload(f, 'reference-image')}>Add reference image</UploadButton>
            </div>
            {p.brief.referenceNotes && <p className="note">{p.brief.referenceNotes}</p>}
          </div>
          {!!p.brief.referenceImages?.length && (
            <div className="thumbs">{p.brief.referenceImages.map((f) => <img key={f} src={`/media/${p.id}/${f}`} alt="Reference" />)}</div>
          )}
        </div>
      </section>

      <section className="panel">
        <h2>Format and look</h2>
        <div className="grid">
          <Field label="Format"><Select value={s.format} onChange={(v) => setS({ format: v as ProjectSettings['format'] })} options={FORMATS.map(([id, name]) => [id, name])} /></Field>
          <Field label="Aspect ratio"><Select<Aspect> value={s.aspect} onChange={(v) => setS({ aspect: v })} options={[['9:16', '9:16 vertical'], ['1:1', '1:1 square'], ['16:9', '16:9 landscape']]} /></Field>
          <Field label="Target length"><Select value={String(s.targetDuration)} onChange={(v) => setS({ targetDuration: Number(v) })} options={[['15', '15 seconds'], ['30', '30 seconds'], ['45', '45 seconds'], ['60', '60 seconds'], ['90', '90 seconds']]} /></Field>
          <Field label="Color style"><Select value={s.style} onChange={(v) => setS({ style: v })} options={Object.entries(STYLES).map(([k, v]) => [k, v.name])} /></Field>
          <Field label="Image style" hint="For AI images and clips."><Select value={s.imageStyle} onChange={(v) => setS({ imageStyle: v })} options={Object.entries(IMAGE_STYLES).map(([k, v]) => [k, v.name])} /></Field>
          <Field label="Language"><Select value={s.language} onChange={(v) => setS({ language: v })} options={LANGUAGES} /></Field>
        </div>
      </section>

      <section className="panel">
        <h2>Voice and AI services</h2>
        <p className="lede">Free services are selected by default. Paid services work once their key is in <code>.env</code>; nothing paid runs unless you pick it.</p>
        <div className="grid providers">
          <Field label="Voice service"><Select value={s.providers.tts} onChange={(v) => setP({ tts: v })} options={providerOptions(providers, 'tts')} /><ProviderStatus list={providers} kind="tts" id={s.providers.tts} /></Field>
          <Field label="Voice"><Select value={s.voice} onChange={(v) => setS({ voice: v })} options={voices.length ? voices.map((v) => [v.id, `${v.name}${v.gender ? `, ${v.gender.toLowerCase()}` : ''}`]) : [[s.voice, s.voice]]} /></Field>
          <Field label="Image service"><Select value={s.providers.image} onChange={(v) => setP({ image: v })} options={providerOptions(providers, 'image')} /><ProviderStatus list={providers} kind="image" id={s.providers.image} /></Field>
          <Field label="Video clip service"><Select value={s.providers.video} onChange={(v) => setP({ video: v })} options={providerOptions(providers, 'video')} /><ProviderStatus list={providers} kind="video" id={s.providers.video} /></Field>
        </div>
      </section>

      <section className="panel cta">
        <Field label="Write the storyboard with">
          <Select value={llm} onChange={(v) => { setLlm(v); if (v !== 'none') setP({ llm: v }); }} options={[...providerOptions(providers, 'llm'), ['none', 'No AI: split my script into scenes']]} />
          {llm !== 'none' ? <ProviderStatus list={providers} kind="llm" id={llm} /> : <span className="provider-status ok"><span className="cost cost-free">free</span> Plain code, uses the script field.</span>}
        </Field>
        <button className="btn primary big" onClick={writeStoryboard} disabled={!hasInput || ctx.busy('storyboard')}>
          {ctx.busy('storyboard') ? 'Writing storyboard…' : p.scenes.length ? 'Rewrite storyboard' : 'Write storyboard'}
        </button>
      </section>
    </main>
  );
}
