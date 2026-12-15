import type { Word } from '../../remotion/types.ts';

// Every provider says whether it can run right now. `unavailable` is null when ready,
// otherwise a sentence telling the user what to configure.
interface Base {
  id: string;
  name: string;
  cost: 'free' | 'paid' | 'local';
  verified: boolean; // exercised end to end by this project's own tests
  note?: string;
  unavailable(): Promise<string | null>;
}

export interface LLMProvider extends Base {
  kind: 'llm';
  complete(system: string, user: string): Promise<string>;
}

export interface Voice { id: string; name: string; lang: string; gender?: string }

export interface TTSProvider extends Base {
  kind: 'tts';
  voices(lang?: string): Promise<Voice[]>;
  // Writes an MP3 to outFile. Returns word timings when the service provides them.
  synthesize(text: string, voice: string, outFile: string): Promise<{ words?: Word[] }>;
}

export interface ImageRequest { prompt: string; width: number; height: number; seed: number; outFile: string }
export interface ImageProvider extends Base {
  kind: 'image';
  generate(req: ImageRequest): Promise<void>;
}

export interface VideoRequest { imageFile: string; prompt: string; seconds: number; outFile: string }
export interface VideoProvider extends Base {
  kind: 'video';
  animate(req: VideoRequest): Promise<void>;
}

export interface MusicProvider extends Base {
  kind: 'music';
  compose(prompt: string, seconds: number, outFile: string): Promise<void>;
}

export type Provider = LLMProvider | TTSProvider | ImageProvider | VideoProvider | MusicProvider;

// fetch with a timeout and an error message that names the service.
// Busy answers are retried twice. Fetch bodies here are strings or JSON, so re-sending the same init is safe.
export async function call(service: string, url: string, init: RequestInit = {}, timeoutMs = 120_000, retries = 2): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    const err = e as Error;
    throw new Error(err.name === 'TimeoutError' ? `${service} did not answer within ${timeoutMs / 1000} s.` : `Could not reach ${service}: ${err.message}`);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    // Free tiers answer 429/503, or 402 with "Retry after 33s" (Pollinations): wait as told, then retry.
    const asked = Number(res.headers.get('retry-after')) || Number(/retry after (\d+)\s*s/i.exec(text)?.[1]);
    if (retries > 0 && (res.status === 429 || res.status === 503 || (res.status === 402 && asked))) {
      await new Promise((r) => setTimeout(r, Math.min(60, (asked || 10) + 1) * 1000));
      return call(service, url, init, timeoutMs, retries - 1);
    }
    let detail = text.slice(0, 300);
    try { const parsed = JSON.parse(text), j = Array.isArray(parsed) ? parsed[0] : parsed; detail = String(j.error?.message ?? j.detail?.message ?? j.detail ?? j.message ?? j.error ?? detail).slice(0, 300); } catch { /* not JSON */ }
    const hint = res.status === 401 || res.status === 403 ? ' Check the API key.' : res.status === 429 || res.status === 503 || (res.status === 402 && asked) ? ' The service is busy: try again in a minute or pick another provider.' : '';
    throw new Error(`${service} returned ${res.status}: ${detail}${hint}`);
  }
  return res;
}
