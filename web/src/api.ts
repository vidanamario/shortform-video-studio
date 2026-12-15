import type { Project, ProjectSettings, Scene } from '../../remotion/types.ts';

export interface Job { id: string; kind: string; label: string; status: 'running' | 'done' | 'error'; progress: number; message: string; error?: string }
export interface ProviderInfo { kind: string; id: string; name: string; cost: 'free' | 'paid' | 'local'; verified: boolean; note?: string; unavailable: string | null }
export interface SettingInfo { name: string; label: string; group: string; secret: boolean; placeholder?: string; link?: string; set: boolean; value: string }
export interface Voice { id: string; name: string; lang: string; gender?: string }
// Each check is null when it works, otherwise the error message; false when that optional tool is not set up.
export interface SetupInfo { writer: string | null; gemini: string | null | false; voices: string | null; images: string | null; ollama: { running: boolean; model: string; hasModel: boolean } }

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({ error: `Server returned ${res.status}` }));
  if (!res.ok) throw new Error(data.error ?? `Server returned ${res.status}`);
  return data as T;
}

export const api = {
  projects: () => req<Project[]>('GET', '/api/projects'),
  project: (id: string) => req<Project>('GET', `/api/projects/${id}`),
  create: (title: string, settings: Partial<ProjectSettings>) => req<Project>('POST', '/api/projects', { title, settings }),
  remove: (id: string) => req<void>('DELETE', `/api/projects/${id}`),
  patch: (id: string, body: { title?: string; settings?: Partial<ProjectSettings>; brief?: Project['brief']; scenes?: Scene[] }) => req<Project>('PATCH', `/api/projects/${id}`, body),
  providers: () => req<ProviderInfo[]>('GET', '/api/providers'),
  setup: () => req<SetupInfo>('GET', '/api/setup'),
  pullOllamaModel: () => req<Job>('POST', '/api/setup/ollama-model'),
  job: (id: string) => req<Job>('GET', `/api/jobs/${id}`),
  settings: () => req<SettingInfo[]>('GET', '/api/settings'),
  saveSetting: (name: string, value: string) => req<SettingInfo[]>('PUT', `/api/settings/${name}`, { value }),
  voices: (provider: string, lang: string) => req<Voice[]>('GET', `/api/voices?provider=${provider}&lang=${encodeURIComponent(lang)}`),
  readSource: (id: string, url: string) => req<Project>('POST', `/api/projects/${id}/source`, { url }),
  storyboard: (id: string, provider: string) => req<Job>('POST', `/api/projects/${id}/storyboard`, { provider }),
  assets: (id: string, body: { sceneIds?: string[]; voice?: boolean; visual?: boolean }) => req<Job>('POST', `/api/projects/${id}/assets`, body),
  music: (id: string, provider: string, prompt: string) => req<Job>('POST', `/api/projects/${id}/music`, { provider, prompt }),
  render: (id: string, aspect: string, quality: string) => req<Job>('POST', `/api/projects/${id}/render`, { aspect, quality }),
  jobs: (id: string) => req<Job[]>('GET', `/api/projects/${id}/jobs`),
  async upload(id: string, file: File, purpose: string, scene?: string): Promise<Project> {
    const qs = new URLSearchParams({ purpose, name: file.name, ...(scene ? { scene } : {}) });
    const res = await fetch(`/api/projects/${id}/upload?${qs}`, { method: 'POST', body: file });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? 'Upload failed');
    return data;
  },
};
