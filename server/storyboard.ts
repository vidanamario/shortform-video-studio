// Brief -> scenes. The LLM writes the creative plan; everything after it (timing, validation) is plain code.
import type { Camera, Layout, Project, Scene, Sfx, Transition } from '../remotion/types.ts';
import { SOURCE_LIMIT } from '../remotion/types.ts';
import { newId } from './store.ts';

const LAYOUTS: Layout[] = ['headline', 'stat', 'icon', 'list', 'calendar', 'image', 'video'];
const CAMERAS: Camera[] = ['static', 'zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'pan-up', 'pan-down'];
const TRANSITIONS: Transition[] = ['cut', 'fade', 'slide', 'wipe', 'zoom'];
const SFX: Sfx[] = ['none', 'whoosh', 'pop', 'tick'];

const FORMAT_GUIDE: Record<string, string> = {
  explainer: `FORMAT: animated explainer made of motion-graphics scenes (no photos).
Use these layouts:
- "headline": big text. Put the 1-3 key words in *asterisks* to color them. Optional "icon".
- "stat": one big number or short value in "value" (max 10 characters, e.g. "8.3°", "$1,900", "75 %", "14° → 29°"), with "label" and an optional "icon".
- "icon": one large illustration from "icon", with an optional stamp in "value" (e.g. "50 %", "NEW").
- "list": 2-4 short "items" (max 5 words each).
- "calendar": 1-3 date tiles in "items", each "DAY NUMBER" like "MON 14".
"icon" is a 1-3 word English noun for a flat emoji-style illustration (e.g. "school", "police car", "thermometer", "money bag", "dog").
The first scene is a hook: a "headline" that states the most surprising fact, with an "icon".
Every scene after the hook has a "label" chip and a visual: an "icon", a "value", "items" or several of them.
Mix the layouts: use "stat" whenever there is a number, "icon" for objects and places, "list" for steps or options.`,
  story: `FORMAT: illustrated story. Most scenes use layout "image" with a detailed "visualPrompt" (subject, setting, action, composition, lighting; no text in the image).
Repeat the same physical description of recurring characters in every visualPrompt and put it in "subject" too.
The first scene is a hook: add a short "headline" (max 6 words) over the image.`,
  cinematic: `FORMAT: cinematic AI clips. Use layout "video" for most scenes, with a "visualPrompt" describing the shot and the motion in it (camera move, what moves).
Repeat the same description of recurring characters in every visualPrompt and in "subject".
The first scene is a hook with a short "headline" (max 6 words).`,
};

export function buildPrompt(p: Project): { system: string; user: string } {
  const s = p.settings;
  const words = Math.round(s.targetDuration * 2.4);
  const scenes = Math.max(3, Math.round(s.targetDuration / (s.format === 'explainer' ? 4 : 5)));
  const system = `You are the producer of short vertical videos for Reels, TikTok and Shorts.
You turn a brief into a storyboard. Every scene is one idea, readable in a glance.
Write all narration and on-screen text in the language "${s.language}". Keep "icon" keywords in English.
${FORMAT_GUIDE[s.format] ?? FORMAT_GUIDE.explainer}

Answer with JSON only, no commentary, in exactly this shape:
{"title": string, "scenes": [{
  "description": string,      // what the viewer sees
  "narration": string,        // what the voice says in this scene, 7-16 words (3-6 seconds)
  "layout": ${LAYOUTS.map((l) => `"${l}"`).join(' | ')},
  "label": string,            // 2-5 word chip; "" only for the hook scene
  "headline"?: string, "value"?: string, "items"?: string[], "icon"?: string,
  "visualPrompt"?: string, "subject"?: string, "source"?: string,
  "camera": ${CAMERAS.map((c) => `"${c}"`).join(' | ')},
  "sfx": ${SFX.map((c) => `"${c}"`).join(' | ')},
  "transition": ${TRANSITIONS.map((c) => `"${c}"`).join(' | ')},
  "bg": number               // 0-4; change it when the topic changes, keep it for scenes on the same topic
}]}
Aim for about ${scenes} scenes and ${words} words of narration in total (${s.targetDuration} seconds).
"label" is a short chip of 2-5 words. "source" credits where a fact comes from, only if the brief names it.
Facts: never invent statistics, percentages, dates, prices or quotes. Use numbers only when the brief gives them
or they are widely known general knowledge; otherwise show the idea with an icon, list or headline instead of a number.
Each narration is a complete sentence that reads naturally aloud: no list numbers like "1.", no trailing "...".
End with a short closing scene. Use "whoosh" or "pop" on scene changes that need energy, "none" elsewhere.`;
  const b = p.brief;
  const source = b.source?.trim();
  const parts = [
    source && `Source${b.sourceName ? ` (${b.sourceName})` : ''}: an article or note the user wants turned into a video.
Build the video from this text only. Keep names, numbers, dates and quotes exactly as written and add no facts that are not in it.
Lead with its most important or surprising point.${b.sourceName ? ` Put "${b.sourceName}" in "source" on scenes that state its facts.` : ''}
<<<
${source.slice(0, SOURCE_LIMIT)}
>>>`,
    b.topic && `Topic: ${b.topic}`,
    b.idea && `${source ? 'Angle (how to tell it)' : 'Idea'}: ${b.idea}`,
    b.script && `Script (use it as the narration, split into scenes, keep the wording):\n${b.script}`,
    b.referenceNotes && `Pacing reference: ${b.referenceNotes}`,
  ].filter(Boolean);
  if (!parts.length) throw new Error('Paste an article or note, or write a topic, an idea or a script first.');
  return { system, user: parts.join('\n\n') };
}

export function parseJson(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{'), end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The model did not return a storyboard. Try again or switch the script model.');
  try { return JSON.parse(cleaned.slice(start, end + 1)); }
  catch { throw new Error('The model returned a broken storyboard. Try again or switch the script model.'); }
}

const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const pick = <T extends string>(v: unknown, allowed: T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);

// Estimated speaking time before the voice exists: about 2.5 words per second plus a breath.
export const estimateDuration = (narration: string) => Math.round(Math.min(14, Math.max(2.5, narration.split(/\s+/).filter(Boolean).length / 2.5 + 0.6)) * 10) / 10;

// Numbers the model wrote that are not in the brief. Small models invent statistics even when told not to,
// so these are flagged on the scene for the user to confirm instead of being trusted silently.
const numbers = (t: string) => t.match(/\d+(?:[.,]\d+)?/g) ?? [];
export function unverifiedNumbers(texts: (string | undefined)[], brief: string): string[] {
  const known = new Set(numbers(brief));
  return [...new Set(texts.flatMap((t) => numbers(t ?? '')).filter((n) => !known.has(n)))];
}

export function normalizeScenes(raw: unknown, format: string, brief?: string): { title?: string; scenes: Scene[] } {
  const obj = (raw ?? {}) as { title?: unknown; scenes?: unknown };
  const list = Array.isArray(obj.scenes) ? obj.scenes : Array.isArray(raw) ? raw : [];
  if (!list.length) throw new Error('The storyboard came back empty. Try again with a more specific brief.');
  const fallbackLayout: Layout = format === 'story' ? 'image' : format === 'cinematic' ? 'video' : 'headline';
  const scenes = list.slice(0, 30).map((r: Record<string, unknown>): Scene => {
    const narration = str(r.narration, 400) ?? '';
    const items = Array.isArray(r.items) ? r.items.map((i) => String(i).slice(0, 40)).slice(0, 5) : undefined;
    let layout = pick(r.layout, LAYOUTS, fallbackLayout);
    // Explainers are pure motion graphics: an image layout there would quietly call an image service.
    if (format === 'explainer' && (layout === 'image' || layout === 'video')) layout = r.icon ? 'icon' : 'headline';
    // Story and cinematic videos are made of pictures: every scene gets one, even if the model chose a text layout.
    if (format !== 'explainer') layout = fallbackLayout;
    // Icon keywords are looked up in an English icon search: drop emoji and other non-word answers.
    const icon = /^[a-z][a-z -]{1,38}$/i.test(String(r.icon ?? '').trim()) ? String(r.icon).trim() : undefined;
    const description = str(r.description, 300) ?? '';
    const visualPrompt = str(r.visualPrompt, 800) ?? (format === 'explainer' ? undefined : description || narration);
    let headline = str(r.headline, 120);
    if (layout === 'headline' && !headline) {
      // No headline from the model: use the first sentence if it is short, never a phrase cut mid-way.
      const first = narration.split(/(?<=[.!?])\s/)[0].replace(/[.]$/, '');
      headline = str(r.label, 60) ?? (first.split(/\s+/).length <= 9 ? first : narration.split(/\s+/).slice(0, 6).join(' ') + '…');
    }
    const value = str(r.value, 16);
    const unverified = brief === undefined ? [] : unverifiedNumbers([narration, headline, value, ...(items ?? [])], brief);
    return {
      id: newId(),
      description,
      narration,
      layout,
      check: unverified.length ? `Not in your brief or article: ${unverified.join(', ')}. Confirm or remove.` : undefined,
      headline, label: str(r.label, 40), value, items,
      icon, visualPrompt, subject: str(r.subject, 300), source: str(r.source, 90),
      camera: pick(r.camera, CAMERAS, 'zoom-in'),
      sfx: pick(r.sfx, SFX, 'none'),
      transition: pick(r.transition, TRANSITIONS, 'fade'),
      bg: typeof r.bg === 'number' ? Math.abs(Math.round(r.bg)) % 8 : undefined,
      duration: estimateDuration(narration),
      status: { voice: 'idle', visual: 'idle' },
    };
  });
  const silent = scenes.filter((s) => !s.narration.trim()).length;
  if (silent * 2 > scenes.length) throw new Error(`${silent} of ${scenes.length} scenes came back without narration.`);
  // Models often repeat one background; cycle colors every two scenes so the video keeps moving.
  if (new Set(scenes.map((s) => s.bg)).size <= 1) scenes.forEach((s, i) => { s.bg = Math.floor(i / 2); });
  return { title: str(obj.title, 80), scenes };
}

// No-AI fallback: split a finished script into scenes by sentence. Plain code, zero cost.
export function scenesFromScript(script: string, format: string): Scene[] {
  const sentences = script.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  if (!sentences.length) throw new Error('Paste a script first: the no-AI splitter needs finished narration.');
  const chunks: string[] = [];
  for (const s of sentences) {
    const last = chunks[chunks.length - 1];
    if (last && last.split(' ').length + s.split(' ').length <= 14) chunks[chunks.length - 1] = `${last} ${s}`;
    else chunks.push(s);
  }
  return normalizeScenes({
    scenes: chunks.map((c, i) => ({
      narration: c,
      description: c,
      layout: format === 'explainer' ? 'headline' : format === 'story' ? 'image' : 'video',
      headline: format === 'explainer' ? c.split(' ').slice(0, 7).join(' ') + (c.split(' ').length > 7 ? '…' : '') : undefined,
      visualPrompt: c,
      camera: CAMERAS[1 + (i % 6)],
      transition: 'fade',
      sfx: 'none',
    })),
  }, format).scenes;
}
