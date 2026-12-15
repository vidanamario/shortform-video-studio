// Image, video-clip, music and icon providers.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.ts';
import { ambientBed } from '../audio.ts';
import { call, type ImageProvider, type MusicProvider, type VideoProvider } from './types.ts';

async function download(service: string, url: string, outFile: string) {
  const res = await call(service, url, {}, 180_000);
  fs.writeFileSync(outFile, Buffer.from(await res.arrayBuffer()));
}

export const pollinationsImage: ImageProvider = {
  kind: 'image', id: 'pollinations', name: 'Pollinations (free)', cost: 'free', verified: true,
  note: 'Free, no key. Keyless images carry a small "pollinations.ai" mark in the corner; a Pollinations key (Setup) removes it.',
  async unavailable() { return null; },
  async generate({ prompt, width, height, seed, outFile }) {
    // The free endpoint works best near one megapixel; the renderer scales the result.
    const scale = Math.sqrt((1024 * 1024) / (width * height));
    const w = Math.round((width * scale) / 16) * 16, h = Math.round((height * scale) / 16) * 16;
    const key = config.env('POLLINATIONS_API_KEY');
    const base = key ? 'https://gen.pollinations.ai/image/' : 'https://image.pollinations.ai/prompt/';
    const url = `${base}${encodeURIComponent(prompt.slice(0, 900))}?width=${w}&height=${h}&seed=${seed}&nologo=true&model=flux`;
    const res = await call('Pollinations', url, key ? { headers: { Authorization: `Bearer ${key}` } } : {}, 180_000);
    if (!(res.headers.get('content-type') ?? '').startsWith('image/')) throw new Error('Pollinations did not return an image. Try again in a minute (free tier is rate-limited).');
    fs.writeFileSync(outFile, Buffer.from(await res.arrayBuffer()));
  },
};

// fal.ai hosts many image and video models behind one queue API, so one key unlocks them all.
const falKey = () => config.env('FAL_KEY');

async function falRun(model: string, input: object, onWait?: (s: string) => void): Promise<Record<string, unknown>> {
  const headers = { Authorization: `Key ${falKey()}`, 'Content-Type': 'application/json' };
  const submit = await call('fal.ai', `https://queue.fal.run/${model}`, { method: 'POST', headers, body: JSON.stringify(input) });
  const { status_url, response_url } = await submit.json() as { status_url: string; response_url: string };
  const deadline = Date.now() + 15 * 60_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 3000));
    const st = await (await call('fal.ai', status_url, { headers })).json() as { status: string };
    onWait?.(st.status);
    if (st.status === 'COMPLETED') return (await call('fal.ai', response_url, { headers })).json() as Promise<Record<string, unknown>>;
    if (st.status === 'FAILED' || st.status === 'ERROR') throw new Error(`fal.ai job failed (${model}).`);
  }
  throw new Error('fal.ai job took longer than 15 minutes.');
}

const dataUri = (file: string) => `data:image/${path.extname(file).slice(1).replace('jpg', 'jpeg')};base64,${fs.readFileSync(file).toString('base64')}`;

export const falImage: ImageProvider = {
  kind: 'image', id: 'fal', name: 'fal.ai (FLUX and others)', cost: 'paid', verified: false,
  note: 'Model set by FAL_IMAGE_MODEL (default fal-ai/flux/schnell, about $0.003 per image).',
  async unavailable() { return falKey() ? null : 'Add your fal.ai key in Setup.'; },
  async generate({ prompt, width, height, seed, outFile }) {
    const out = await falRun(config.env('FAL_IMAGE_MODEL', 'fal-ai/flux/schnell'), { prompt, seed, num_images: 1, image_size: { width, height } });
    const url = (out.images as { url: string }[] | undefined)?.[0]?.url;
    if (!url) throw new Error('fal.ai returned no image.');
    await download('fal.ai', url, outFile);
  },
};

export const falVideo: VideoProvider = {
  kind: 'video', id: 'fal', name: 'fal.ai image-to-video (Kling, Wan, Seedance...)', cost: 'paid', verified: false,
  note: 'Animates the scene image. Model set by FAL_VIDEO_MODEL. Roughly $0.05-0.30 per second of video.',
  async unavailable() {
    if (!falKey()) return 'Add your fal.ai key in Setup.';
    return config.env('FAL_VIDEO_MODEL') ? null : 'Add a fal.ai video model in Setup (an image-to-video model id from fal.ai/models).';
  },
  async animate({ imageFile, prompt, seconds, outFile }) {
    const out = await falRun(config.env('FAL_VIDEO_MODEL'), { prompt, image_url: dataUri(imageFile), duration: String(seconds <= 5 ? 5 : 10) });
    const url = (out.video as { url: string } | undefined)?.url;
    if (!url) throw new Error('fal.ai returned no video.');
    await download('fal.ai', url, outFile);
  },
};

export const ambientMusic: MusicProvider = {
  kind: 'music', id: 'ambient', name: 'Ambient pad (made by code, free)', cost: 'free', verified: true,
  note: 'A soft synthesized pad, generated locally with FFmpeg. Royalty-free.',
  async unavailable() { return null; },
  async compose(_prompt, seconds, outFile) { await ambientBed(seconds, outFile); },
};

export const elevenLabsMusic: MusicProvider = {
  kind: 'music', id: 'elevenlabs', name: 'ElevenLabs Music', cost: 'paid', verified: false,
  note: 'Generated instrumental from a text prompt. About $0.15 per minute; needs a paid ElevenLabs plan.',
  async unavailable() { return config.env('ELEVENLABS_API_KEY') ? null : 'Add your ElevenLabs key in Setup.'; },
  async compose(prompt, seconds, outFile) {
    const res = await call('ElevenLabs Music', 'https://api.elevenlabs.io/v1/music', {
      method: 'POST', headers: { 'xi-api-key': config.env('ELEVENLABS_API_KEY'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: `${prompt}. Instrumental, no vocals.`, music_length_ms: Math.round(Math.min(300, Math.max(10, seconds)) * 1000) }),
    }, 300_000);
    fs.writeFileSync(outFile, Buffer.from(await res.arrayBuffer()));
  },
};

// Flat illustrations from Microsoft's Fluent Emoji (MIT) via the free Iconify API.
const ICON_SETS = ['fluent-emoji-flat', 'fluent-emoji', 'noto'];

export async function findIcon(keyword: string, outFile: string): Promise<boolean> {
  const queries = [keyword, ...keyword.split(/[\s,/]+/).filter((w) => w.length > 2)];
  for (const q of queries) {
    const res = await call('Iconify', `https://api.iconify.design/search?query=${encodeURIComponent(q)}&prefixes=${ICON_SETS.join(',')}&limit=12`, {}, 20_000);
    const { icons } = await res.json() as { icons: string[] };
    const pick = ICON_SETS.map((set) => icons.find((i) => i.startsWith(`${set}:`))).find(Boolean);
    if (!pick) continue;
    const [set, name] = pick.split(':');
    const svg = await call('Iconify', `https://api.iconify.design/${set}/${name}.svg?height=512`, {}, 20_000);
    fs.writeFileSync(outFile, await svg.text());
    return true;
  }
  return false;
}
