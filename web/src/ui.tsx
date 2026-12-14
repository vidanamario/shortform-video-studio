import React from 'react';
import type { AssetState } from '../../remotion/types.ts';

export const LANGUAGES: [string, string][] = [
  ['es-MX', 'Spanish (Mexico)'], ['es-ES', 'Spanish (Spain)'], ['es-US', 'Spanish (US)'], ['en-US', 'English (US)'],
  ['en-GB', 'English (UK)'], ['pt-BR', 'Portuguese (Brazil)'], ['fr-FR', 'French'], ['de-DE', 'German'], ['it-IT', 'Italian'],
];

export const FORMATS: [string, string, string][] = [
  ['explainer', 'Animated explainer', 'Motion graphics, icons, numbers and captions. Free to make, renders on your machine.'],
  ['story', 'Illustrated story', 'One AI image per scene with slow camera moves, narration and captions.'],
  ['cinematic', 'Cinematic clips', 'AI images turned into short video clips. Needs a paid video model.'],
];

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`field${wide ? ' wide' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Select<T extends string>({ value, onChange, options, disabled }: { value: T; onChange: (v: T) => void; options: [T, string][]; disabled?: boolean }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as T)} disabled={disabled}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

export function Dot({ state, title }: { state?: AssetState; title: string }) {
  const s = state ?? 'idle';
  const text = { idle: 'not made', running: 'working', done: 'ready', error: 'failed' }[s];
  return <span className={`dot dot-${s}`} title={`${title}: ${text}`} aria-label={`${title}: ${text}`} />;
}

export function UploadButton({ accept, onFile, children, disabled }: { accept: string; onFile: (f: File) => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <label className={`btn${disabled ? ' disabled' : ''}`}>
      {children}
      <input type="file" accept={accept} hidden disabled={disabled} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
    </label>
  );
}

export const fmtSec = (s: number) => `${s.toFixed(1)} s`;
