import React, { useEffect, useState } from 'react';
import type { Aspect, ProjectSettings } from '../../remotion/types.ts';
import { IMAGE_STYLES, SOURCE_LIMIT, STYLES } from '../../remotion/types.ts';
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
      {p.unavailable?.includes('Settings') && <> <a href="#/settings">Open Settings</a></>}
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
  const [link, setLink] = useState(p.brief.sourceUrl ?? '');
  const [reading, setReading] = useState(false);
  const readLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setReading(true);
    try { await ctx.save(); ctx.replace(await api.readSource(p.id, link)); } catch (err) { ctx.error((err as Error).message); } finally { setReading(false); }
  };
  const b = p.brief;
  const setB = (k: Partial<typeof b>) => edit({ brief: { ...b, ...k } });
  const hasInput = Boolean(b.source?.trim() || b.idea?.trim() || b.topic?.trim() || b.script?.trim());

  return (
    <main className="tab brief">
      <section className="panel">
        <h2>Article or note</h2>
        <p className="lede">Paste a news article, a note or any text. The AI writes the video from it, sticks to what it says, and flags any number it cannot find in your text.</p>
        <form className="read-link" onSubmit={readLink}>
          <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a link to an article: https://..." aria-label="Article link" />
          <button className="btn" disabled={!link.trim() || reading}>{reading ? 'Reading…' : 'Read article'}</button>
        </form>
        <Field label="Text the video is made from" hint={(b.source?.length ?? 0) > SOURCE_LIMIT ? `Long text: only the first ${SOURCE_LIMIT.toLocaleString()} characters are used.` : 'Reading a link fills this in. You can edit it before writing.'} wide>
          <textarea rows={9} value={b.source ?? ''} onChange={(e) => setB({ source: e.target.value })} placeholder="...or paste the text of an article or your notes here." />
        </Field>
        <div className="props">
          <Field label="Credit on screen" hint="Shown at the bottom of scenes that use its facts, e.g. the newspaper's name."><input value={b.sourceName ?? ''} onChange={(e) => setB({ sourceName: e.target.value })} placeholder="Empty" /></Field>
        </div>
      </section>

      <section className="panel">
        <h2>Or describe it yourself</h2>
        <p className="lede">Use these on their own, or with an article to say how to tell it. A script is used word for word.</p>
        <div className="props">
          <Field label="Topic"><input value={b.topic ?? ''} onChange={(e) => setB({ topic: e.target.value })} placeholder="e.g. Why the sky is blue" /></Field>
          <Field label="Idea or angle"><textarea rows={2} value={b.idea ?? ''} onChange={(e) => setB({ idea: e.target.value })} placeholder="Who it is for, what they should feel or learn" /></Field>
          <Field label="Script" hint="Optional. Finished narration, used exactly as written."><textarea rows={4} value={b.script ?? ''} onChange={(e) => setB({ script: e.target.value })} placeholder="Empty" /></Field>
        </div>
        <details>
          <summary>Reference video or images</summary>
          <div className="refs">
            <p className="muted">A reference video is measured for length and pacing; a few frames are saved as reference images.</p>
            <div className="row">
              <UploadButton accept="video/mp4,video/quicktime,video/webm" onFile={(f) => upload(f, 'reference-video')}>Add reference video</UploadButton>
              <UploadButton accept="image/png,image/jpeg,image/webp" onFile={(f) => upload(f, 'reference-image')}>Add reference image</UploadButton>
            </div>
            {b.referenceNotes && <p className="note">{b.referenceNotes}</p>}
            {!!b.referenceImages?.length && <div className="thumbs">{b.referenceImages.map((f) => <img key={f} src={`/media/${p.id}/${f}`} alt="Reference" />)}</div>}
          </div>
        </details>
      </section>

      <section className="panel">
        <h2>Look</h2>
        <div className="props">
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
        <p className="lede">Free services are selected already. Paid ones work once their key is in <code>.env</code>; nothing paid runs unless you pick it.</p>
        <div className="props">
          <Field label="Voice service"><Select value={s.providers.tts} onChange={(v) => setP({ tts: v })} options={providerOptions(providers, 'tts')} /><ProviderStatus list={providers} kind="tts" id={s.providers.tts} /></Field>
          <Field label="Voice"><Select value={s.voice} onChange={(v) => setS({ voice: v })} options={voices.length ? voices.map((v) => [v.id, `${v.name}${v.gender ? `, ${v.gender.toLowerCase()}` : ''}`]) : [[s.voice, s.voice]]} /></Field>
          <Field label="Image service"><Select value={s.providers.image} onChange={(v) => setP({ image: v })} options={providerOptions(providers, 'image')} /><ProviderStatus list={providers} kind="image" id={s.providers.image} /></Field>
          <Field label="Video clip service"><Select value={s.providers.video} onChange={(v) => setP({ video: v })} options={providerOptions(providers, 'video')} /><ProviderStatus list={providers} kind="video" id={s.providers.video} /></Field>
          <Field label="Storyboard writer">
            <Select value={llm} onChange={(v) => { setLlm(v); if (v !== 'none') setP({ llm: v }); }} options={[...providerOptions(providers, 'llm'), ['none', 'No AI: split my script into scenes']]} />
            {llm !== 'none' ? <ProviderStatus list={providers} kind="llm" id={llm} /> : <span className="provider-status ok"><span className="cost cost-free">free</span> Plain code, uses the script field.</span>}
          </Field>
        </div>
      </section>

      <section className="panel cta">
        <button className="btn primary big" onClick={writeStoryboard} disabled={!hasInput || ctx.busy('storyboard')}>
          {ctx.busy('storyboard') ? 'Writing storyboard…' : p.scenes.length ? 'Rewrite storyboard' : 'Write storyboard'}
        </button>
        <span className="muted small">{hasInput ? 'Takes 10 to 60 seconds. You can edit every scene afterwards.' : 'Paste an article or note, or fill in a topic, idea or script first.'}</span>
      </section>
    </main>
  );
}
