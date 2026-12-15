// API keys and model names typed in the Settings page. They are kept in .env on this computer (never committed)
// and applied at once: providers read process.env on every call.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.ts';
import { HttpError } from './store.ts';

export interface Setting { name: string; label: string; group: string; secret: boolean; placeholder?: string; link?: string }

export const SETTINGS: Setting[] = [
  { name: 'GEMINI_API_KEY', label: 'Gemini API key', group: 'Free accounts (optional)', secret: true, link: 'https://aistudio.google.com/apikey' },
  { name: 'POLLINATIONS_API_KEY', label: 'Pollinations key', group: 'Free accounts (optional)', secret: true, link: 'https://enter.pollinations.ai/keys' },
  { name: 'ANTHROPIC_API_KEY', label: 'Claude API key', group: 'Script writer', secret: true, link: 'https://console.anthropic.com/settings/keys' },
  { name: 'OPENAI_API_KEY', label: 'OpenAI-compatible API key', group: 'Script writer', secret: true, link: 'https://platform.openai.com/api-keys' },
  { name: 'OPENAI_BASE_URL', label: 'OpenAI-compatible address', group: 'Script writer', secret: false, placeholder: 'https://api.openai.com/v1' },
  { name: 'OPENAI_MODEL', label: 'OpenAI-compatible model', group: 'Script writer', secret: false, placeholder: 'the model name your service uses' },
  { name: 'ELEVENLABS_API_KEY', label: 'ElevenLabs API key', group: 'Voice and music', secret: true, link: 'https://elevenlabs.io/app/settings/api-keys' },
  { name: 'FAL_KEY', label: 'fal.ai API key', group: 'AI images and video clips', secret: true, link: 'https://fal.ai/dashboard/keys' },
  { name: 'FAL_IMAGE_MODEL', label: 'Image model', group: 'AI images and video clips', secret: false, placeholder: 'fal-ai/flux/schnell' },
  { name: 'FAL_VIDEO_MODEL', label: 'Video clip model', group: 'AI images and video clips', secret: false, placeholder: 'an image-to-video model id from fal.ai/models' },
];

const envFile = path.join(ROOT, '.env');

// What the browser sees: never a whole key, only whether it is set and its last 4 characters.
export function describeSettings() {
  return SETTINGS.map((s) => {
    const v = (process.env[s.name] ?? '').trim();
    return { ...s, set: Boolean(v), value: s.secret ? (v ? `ends in ${v.slice(-4)}` : '') : v };
  });
}

export function saveSetting(name: string, raw: unknown) {
  if (!SETTINGS.some((s) => s.name === name)) throw new HttpError(400, 'Unknown setting.');
  const value = String(raw ?? '').trim();
  if (value.length > 500 || /[\r\n"'`\\]/.test(value)) throw new HttpError(400, 'That value has characters a key never has (quotes, slashes or line breaks). Paste the key again.');
  const line = `${name}=${/[\s#]/.test(value) ? `"${value}"` : value}`;
  const lines = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8').split(/\r?\n/) : [];
  const i = lines.findIndex((l) => l.startsWith(`${name}=`));
  if (i >= 0) lines[i] = line; else lines.splice(lines.at(-1) === '' ? lines.length - 1 : lines.length, 0, line);
  fs.writeFileSync(envFile, lines.join('\n').replace(/\n*$/, '\n'), { mode: 0o600 });
  if (value) process.env[name] = value; else delete process.env[name];
  return describeSettings();
}
