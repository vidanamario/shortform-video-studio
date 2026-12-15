// The single place that knows which providers exist. Adding a service = write an adapter, list it here.
import { anthropicLLM, geminiLLM, ollamaLLM, openaiLLM, pollinationsLLM } from './llm.ts';
import { edgeTTS, elevenLabsTTS } from './tts.ts';
import { ambientMusic, elevenLabsMusic, falImage, falVideo, pollinationsImage } from './media.ts';
import type { ImageProvider, LLMProvider, MusicProvider, Provider, TTSProvider, VideoProvider } from './types.ts';

export const providers: Provider[] = [
  pollinationsLLM, ollamaLLM, geminiLLM, anthropicLLM, openaiLLM,
  edgeTTS, elevenLabsTTS,
  pollinationsImage, falImage,
  falVideo,
  ambientMusic, elevenLabsMusic,
];

type ByKind = { llm: LLMProvider; tts: TTSProvider; image: ImageProvider; video: VideoProvider; music: MusicProvider };

export async function getProvider<K extends keyof ByKind>(kind: K, id: string): Promise<ByKind[K]> {
  const p = providers.find((x) => x.kind === kind && x.id === id) as ByKind[K] | undefined;
  if (!p) throw new Error(`Unknown ${kind} provider "${id}".`);
  const reason = await p.unavailable();
  if (reason) throw new Error(`${p.name} is not ready: ${reason}`);
  return p;
}

export async function describeProviders() {
  return Promise.all(providers.map(async (p) => ({
    kind: p.kind, id: p.id, name: p.name, cost: p.cost, verified: p.verified, note: p.note,
    unavailable: await p.unavailable().catch((e: Error) => e.message),
  })));
}
