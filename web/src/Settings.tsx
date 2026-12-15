import React, { useEffect, useState } from 'react';
import { api, type Job, type SettingInfo, type SetupInfo } from './api.ts';
import type { AssetState } from '../../remotion/types.ts';
import { Dot } from './ui.tsx';

function SettingRow({ s, onSaved }: { s: SettingInfo; onSaved: (list: SettingInfo[]) => void }) {
  const [value, setValue] = useState(s.secret ? '' : s.value);
  const [state, setState] = useState<'' | 'saving' | 'saved' | string>('');
  const save = async (v: string) => {
    setState('saving');
    try { onSaved(await api.saveSetting(s.name, v)); setState('saved'); if (s.secret) setValue(''); }
    catch (e) { setState((e as Error).message); }
  };
  return (
    <form className="field setting" onSubmit={(e) => { e.preventDefault(); save(value); }}>
      <label className="field-label" htmlFor={s.name}>{s.label}</label>
      <div className="setting-row">
        <input id={s.name} type={s.secret ? 'password' : 'text'} autoComplete="off" spellCheck={false} value={value}
          onChange={(e) => { setValue(e.target.value); setState(''); }}
          placeholder={s.secret ? (s.set ? `Saved, ${s.value}` : 'Not set') : s.placeholder ?? 'Not set'} />
        <button className="btn small" disabled={state === 'saving' || (s.secret && !value.trim())}>Save</button>
        {s.set && <button type="button" className="btn small ghost" onClick={() => { setValue(''); save(''); }}>Remove</button>}
      </div>
      <span className="field-hint">
        {state === 'saved' ? 'Saved.' : state === 'saving' ? 'Saving…' : state ? state : s.link ? <a href={s.link} target="_blank" rel="noreferrer">Get a key</a> : ''}
      </span>
    </form>
  );
}

type Verdict = [AssetState, string];
const verdict = (err: string | null | undefined, ok: string): Verdict =>
  err === undefined ? ['running', 'Checking…'] : err ? ['error', `Not working right now. ${err}`] : ['done', ok];

function Check({ label, v: [state, text], children }: { label: string; v: Verdict; children?: React.ReactNode }) {
  return (
    <div className="field check">
      <span className="field-label"><Dot state={state} title={label} /> {label}</span>
      <span className={`provider-status${state === 'error' ? ' warn' : ''}`}>{text}</span>
      {children}
    </div>
  );
}

// The free tools, tried for real, plus the optional private writer (Ollama) with one-click model download.
function FreeTools() {
  const [s, setS] = useState<SetupInfo | null>(null);
  const [error, setError] = useState('');
  const [pull, setPull] = useState<Job | null>(null);
  const check = () => { setS(null); setError(''); api.setup().then(setS).catch((e) => setError(e.message)); };
  useEffect(check, []);
  useEffect(() => {
    if (pull?.status === 'done') check();
    if (pull?.status !== 'running') return;
    const t = window.setTimeout(() => api.job(pull.id).then(setPull).catch((e) => setPull({ ...pull, status: 'error', error: e.message })), 1000);
    return () => window.clearTimeout(t);
  }, [pull]);
  const o = s?.ollama;
  return (
    <section className="panel">
      <div className="row"><h2>Free tools</h2><button className="btn small" onClick={check} disabled={!s && !error}>Check again</button></div>
      {error && <p className="error">{error}</p>}
      <div className="props">
        <Check label="Script writer" v={verdict(s?.writer, 'Pollinations is ready. Free, no account needed: one script every 45 seconds.')}>
          {s?.writer && <span className="field-hint">Pollinations is busy or refusing requests without an account. Set up Gemini or Ollama below: the studio uses whichever works.</span>}
        </Check>
        <Check label="Gemini writer" v={!s ? verdict(undefined, '') : s.gemini === false ? ['idle', 'Not set up.'] : verdict(s.gemini, 'Gemini is ready, on the free tier of your Google account.')}>
          {s?.gemini === false && <span className="field-hint">Optional. Free with a Google account: <a className="btn small" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Get a Gemini key</a> Sign in, click Create API key, copy it, paste it in Gemini API key below, then click Check again.</span>}
        </Check>
        <Check label="Voices" v={verdict(s?.voices, 'Microsoft Edge voices are ready. Free, no account needed.')} />
        <Check label="AI pictures" v={verdict(s?.images, 'Pollinations pictures are ready. Free, no account needed.')} />
        <Check label="Private writer" v={!o ? verdict(undefined, '') : o.running && o.hasModel ? ['done', `Ollama is ready with ${o.model}. It writes on this computer, with no limits.`] : ['idle', o.running ? 'Ollama is installed; its writing model is not downloaded yet.' : 'Not installed.']}>
          {o && !o.running && <span className="field-hint">Optional. Ollama writes scripts on your own computer: private, no limits, works when the free online writer is busy. Needs about 6 GB of disk. <a className="btn small" href="https://ollama.com/download" target="_blank" rel="noreferrer">Download Ollama</a> Install it, open it once, then click Check again.</span>}
          {o?.running && !o.hasModel && (
            <span className="field-hint">Download it once ({o.model}, a few GB).{' '}
              {pull?.status === 'running' ? <span>{pull.message} ({Math.round(pull.progress * 100)}%)</span>
                : <button className="btn small" onClick={() => api.pullOllamaModel().then(setPull).catch((e) => setError(e.message))}>Download the model</button>}
              {pull?.status === 'error' && <span className="error"> {pull.error}</span>}
            </span>
          )}
        </Check>
      </div>
    </section>
  );
}

export function Settings() {
  const [list, setList] = useState<SettingInfo[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api.settings().then(setList).catch((e) => setError(e.message)); }, []);
  const groups = [...new Set(list?.map((s) => s.group))];
  return (
    <main className="doc">
      <h1 className="page-title">Setup</h1>
      <p className="lede">Everything on this page is free. It checks the free tools. The script writer needs at least one of them working: Pollinations (no account, but often busy), Gemini (a free key from your Google account) or Ollama (on this computer). The studio uses whichever works. A Pollinations account (free to sign up) lifts its limit of one script every 45 seconds. Other keys are only for paid services. Keys are saved in the <code>.env</code> file of this folder on your computer, are never uploaded anywhere, and are only sent to the service they belong to. Paid services charge your account with them each time you pick them in a brief.</p>
      <FreeTools />
      {error && <p className="error">{error}</p>}
      {groups.map((g) => (
        <section className="panel" key={g}>
          <h2>{g}</h2>
          <div className="props">{list!.filter((s) => s.group === g).map((s) => <SettingRow key={s.name} s={s} onSaved={setList} />)}</div>
        </section>
      ))}
    </main>
  );
}
