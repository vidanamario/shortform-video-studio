import React, { useEffect, useState } from 'react';
import { api, type SettingInfo } from './api.ts';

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

export function Settings() {
  const [list, setList] = useState<SettingInfo[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api.settings().then(setList).catch((e) => setError(e.message)); }, []);
  const groups = [...new Set(list?.map((s) => s.group))];
  return (
    <main className="doc">
      <h1 className="page-title">Settings</h1>
      <p className="lede">Everything works without keys, on free services. Add a key only to use a paid service. Keys are saved in the <code>.env</code> file of this folder on your computer, are never uploaded anywhere, and are only sent to the service they belong to. Paid services charge your account with them each time you pick them in a brief.</p>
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
