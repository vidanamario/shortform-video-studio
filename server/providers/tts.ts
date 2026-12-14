import fs from 'node:fs';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import type { Word } from '../../remotion/types.ts';
import { config } from '../config.ts';
import { call, type TTSProvider, type Voice } from './types.ts';

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');

// Map timed words from a TTS service back onto the original narration tokens, so captions keep
// the script's punctuation and spelling. Unmatched tokens are interpolated between neighbours.
export function alignWords(text: string, timed: Word[]): Word[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  const out: (Word | null)[] = tokens.map(() => null);
  let j = 0;
  tokens.forEach((tok, i) => {
    const key = norm(tok);
    if (!key) return;
    for (let k = j; k < Math.min(timed.length, j + 4); k++) {
      const b = norm(timed[k].text);
      if (b && (b === key || key.startsWith(b) || b.startsWith(key))) {
        out[i] = { text: tok, start: timed[k].start, end: timed[k].end };
        j = k + 1;
        return;
      }
    }
  });
  return tokens.map((tok, i) => {
    if (out[i]) return out[i]!;
    const prev = out.slice(0, i).reverse().find(Boolean);
    const next = out.slice(i + 1).find(Boolean);
    const start = prev ? prev.end : 0;
    const end = next ? next.start : start + 0.3;
    return { text: tok, start, end: Math.max(start + 0.05, end) };
  });
}

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

let edgeVoices: Voice[] | null = null;

export const edgeTTS: TTSProvider = {
  kind: 'tts', id: 'edge', name: 'Microsoft Edge voices (free)', cost: 'free', verified: true,
  note: 'Free online neural voices with word timings, 300+ voices. Unofficial service: fine for prototyping; use Azure Speech for guaranteed commercial terms.',
  async unavailable() { return null; },
  async voices(lang) {
    if (!edgeVoices) {
      const list = await new MsEdgeTTS().getVoices();
      edgeVoices = list.map((v) => ({ id: v.ShortName, name: v.FriendlyName.replace(/^Microsoft /, '').replace(/ Online \(Natural\).*$/, ''), lang: v.Locale, gender: v.Gender }));
    }
    const prefix = lang?.split('-')[0];
    return prefix ? edgeVoices.filter((v) => v.lang.startsWith(prefix)) : edgeVoices;
  },
  async synthesize(text, voice, outFile) {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
    const { audioStream, metadataStream } = tts.toStream(escapeXml(text));
    const chunks: Buffer[] = [];
    const timed: Word[] = [];
    metadataStream?.on('data', (d: Buffer) => {
      try {
        for (const m of JSON.parse(d.toString()).Metadata ?? []) {
          if (m.Type !== 'WordBoundary') continue;
          const start = m.Data.Offset / 1e7;
          timed.push({ text: m.Data.text.Text, start, end: start + m.Data.Duration / 1e7 });
        }
      } catch { /* ignore partial metadata */ }
    });
    audioStream.on('data', (d: Buffer) => chunks.push(d));
    await new Promise<void>((resolve, reject) => {
      audioStream.on('end', () => resolve());
      audioStream.on('error', reject);
      setTimeout(() => reject(new Error('Edge voice service timed out.')), 90_000);
    });
    tts.close();
    const audio = Buffer.concat(chunks);
    if (audio.length < 1000) throw new Error(`Edge voice service returned no audio for voice "${voice}". Check the voice name.`);
    fs.writeFileSync(outFile, audio);
    return { words: timed.length ? alignWords(text, timed) : undefined };
  },
};

const elevenKey = () => config.env('ELEVENLABS_API_KEY');

export const elevenLabsTTS: TTSProvider = {
  kind: 'tts', id: 'elevenlabs', name: 'ElevenLabs', cost: 'paid', verified: false,
  note: 'Most natural voices and voice cloning. Uses the with-timestamps endpoint for exact captions.',
  async unavailable() { return elevenKey() ? null : 'Add your ElevenLabs key in Settings.'; },
  async voices() {
    const res = await call('ElevenLabs', 'https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': elevenKey() } });
    const data = await res.json() as { voices: { voice_id: string; name: string; labels?: Record<string, string> }[] };
    return data.voices.map((v) => ({ id: v.voice_id, name: v.name, lang: v.labels?.language ?? v.labels?.accent ?? 'multi', gender: v.labels?.gender }));
  },
  async synthesize(text, voice, outFile) {
    const res = await call('ElevenLabs', `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': elevenKey(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: config.env('ELEVENLABS_MODEL', 'eleven_multilingual_v2') }),
    });
    const data = await res.json() as { audio_base64: string; alignment?: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] } };
    fs.writeFileSync(outFile, Buffer.from(data.audio_base64, 'base64'));
    const a = data.alignment;
    if (!a) return {};
    // Character alignment -> words.
    const timed: Word[] = [];
    let cur: Word | null = null;
    a.characters.forEach((ch, i) => {
      if (/\s/.test(ch)) { if (cur) timed.push(cur); cur = null; return; }
      if (!cur) cur = { text: '', start: a.character_start_times_seconds[i], end: 0 };
      cur.text += ch;
      cur.end = a.character_end_times_seconds[i];
    });
    if (cur) timed.push(cur);
    return { words: alignWords(text, timed) };
  },
};
