// Shared data model: used by the Remotion composition, the server and the web app.
// Keep this file free of runtime imports so Node can load it with type stripping.

export type Aspect = '9:16' | '16:9' | '1:1';
export type Layout = 'headline' | 'stat' | 'icon' | 'list' | 'calendar' | 'image' | 'video';
export type Camera = 'static' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'pan-up' | 'pan-down';
export type Transition = 'cut' | 'fade' | 'slide' | 'wipe' | 'zoom';
export type Sfx = 'none' | 'whoosh' | 'pop' | 'tick';
export type CaptionStyle = 'karaoke' | 'bold' | 'none';
export type AssetState = 'idle' | 'running' | 'done' | 'error';

export interface Word { text: string; start: number; end: number } // seconds, relative to the scene

export interface Scene {
  id: string;
  description: string;      // what the viewer sees, in plain words
  narration: string;        // voice-over text
  layout: Layout;           // which visual template renders the scene
  headline?: string;        // big text; wrap accent words in *asterisks*
  label?: string;           // short chip text shown above the visual
  value?: string;           // big number or short value (stat layout)
  items?: string[];         // list items, or calendar tiles like "LUN 14"
  icon?: string;            // icon keyword, resolved to a Fluent Emoji illustration
  visualPrompt?: string;    // prompt for AI image / video generation
  subject?: string;         // character or subject, kept consistent across scenes
  source?: string;          // footer credit, e.g. "Source: city hall"
  camera: Camera;
  sfx: Sfx;
  transition: Transition;   // transition INTO the next scene
  duration: number;         // seconds
  durationLocked?: boolean; // true when the user set the duration by hand
  bg?: number;              // index into the style's background palette
  check?: string;           // something the user should verify (e.g. numbers the AI added); the user clears it
  // Generated or uploaded assets (paths relative to the project media folder)
  audio?: string;
  audioDuration?: number;
  words?: Word[];
  iconFile?: string;
  image?: string;
  video?: string;
  status?: { voice?: AssetState; visual?: AssetState; error?: string };
}

export interface ProjectSettings {
  format: 'explainer' | 'story' | 'cinematic';
  aspect: Aspect;
  targetDuration: number;   // seconds
  style: string;            // key of STYLES
  imageStyle: string;       // key of IMAGE_STYLES (story / cinematic formats)
  language: string;         // BCP-47, e.g. "es-MX"
  voice: string;            // provider voice id
  captions: CaptionStyle;
  brand?: string;           // small text top-left
  badge?: string;           // small text top-right, e.g. a date
  watermark?: string;
  music: { file?: string; volume: number; label?: string };
  seed: number;
  providers: { llm: string; tts: string; image: string; video: string };
}

export interface Brief {
  idea?: string;
  topic?: string;
  script?: string;
  source?: string;      // an article or note the video is written from
  sourceName?: string;  // credit shown on screen, e.g. the newspaper
  sourceUrl?: string;
  referenceImages?: string[];
  referenceVideo?: string;
  referenceNotes?: string;  // derived from the reference video (shot count, pacing)
}

// How much of an article the writer reads. Longer texts are cut so small local models keep the whole prompt in memory.
export const SOURCE_LIMIT = 10000;

export interface Project {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  settings: ProjectSettings;
  brief: Brief;
  scenes: Scene[];
  renders: { id: string; file: string; createdAt: string; width: number; height: number; srt?: string }[];
}

// Props handed to the Remotion composition.
export interface VideoProps {
  project: Project;
  assetBase: string;        // URL prefix for project media
  sfxBase: string;          // URL prefix for built-in sound effects
  width: number;
  height: number;
  [key: string]: unknown;   // Remotion requires an index signature on props
}

export const FPS = 30;
export const TRANSITION_SECONDS = 0.4;

export function dimensions(aspect: Aspect, height = 1920): { width: number; height: number } {
  // "height" is the long edge in 9:16 and the short edge otherwise, so 1080p means 1080 on the short side.
  const short = Math.round((height * 1080) / 1920);
  if (aspect === '16:9') return { width: height, height: short };
  if (aspect === '1:1') return { width: short, height: short };
  return { width: short, height };
}

export interface StylePreset {
  name: string;
  font: 'Nunito' | 'Montserrat';
  backgrounds: string[];
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  chipBg: string;
  chipText: string;
  card: string;
  cardText: string;
  stamp: string;
}

// Visual presets for code-rendered (motion graphics) scenes.
export const STYLES: Record<string, StylePreset> = {
  pulse: {
    name: 'Night news',
    font: 'Nunito',
    backgrounds: ['#14284a', '#5b1d2b', '#2c4a3b', '#3d5a85', '#3a2457'],
    text: '#ffffff', muted: 'rgba(255,255,255,0.55)', accent: '#ff8a2a', accent2: '#7fb4ff',
    chipBg: '#141b2b', chipText: '#ffffff', card: '#ffffff', cardText: '#14284a', stamp: '#ff4d3d',
  },
  paper: {
    name: 'Paper editorial',
    font: 'Montserrat',
    backgrounds: ['#f1ede4', '#e4ebe8', '#efe3dc', '#e6e6ef'],
    text: '#1d2230', muted: 'rgba(29,34,48,0.5)', accent: '#e0402f', accent2: '#2a5bd7',
    chipBg: '#1d2230', chipText: '#f1ede4', card: '#ffffff', cardText: '#1d2230', stamp: '#e0402f',
  },
  neon: {
    name: 'Neon tech',
    font: 'Montserrat',
    backgrounds: ['#0f1024', '#1b0f2e', '#0b1d24', '#20102a'],
    text: '#f4f6ff', muted: 'rgba(244,246,255,0.5)', accent: '#3ff2bc', accent2: '#ff4fd8',
    chipBg: '#24244a', chipText: '#3ff2bc', card: '#1c1c3a', cardText: '#f4f6ff', stamp: '#ff4fd8',
  },
  pastel: {
    name: 'Soft pastel',
    font: 'Nunito',
    backgrounds: ['#ffd9e2', '#d3e8ff', '#d9f4e4', '#fff0c9', '#e7dcff'],
    text: '#2b2a3d', muted: 'rgba(43,42,61,0.5)', accent: '#6a4cf0', accent2: '#ff6b6b',
    chipBg: '#2b2a3d', chipText: '#ffffff', card: '#ffffff', cardText: '#2b2a3d', stamp: '#ff6b6b',
  },
};

// Prompt suffixes for AI-generated images (story / cinematic formats).
export const IMAGE_STYLES: Record<string, { name: string; prompt: string }> = {
  'flat-vector': { name: 'Flat vector', prompt: 'flat vector illustration, clean geometric shapes, bold solid colors, soft gradients, minimal detail, no text' },
  'storybook': { name: 'Storybook watercolor', prompt: 'storybook watercolor illustration, soft paper texture, warm gentle light, hand-painted, no text' },
  '3d-cartoon': { name: '3D cartoon', prompt: 'stylized 3D animated film still, soft global illumination, expressive characters, vibrant colors, shallow depth of field, no text' },
  'claymation': { name: 'Claymation', prompt: 'claymation stop-motion style, handmade plasticine models, visible fingerprints, miniature set, soft studio lighting, no text' },
  'cinematic': { name: 'Cinematic photo', prompt: 'cinematic film still, 35mm, dramatic natural lighting, rich color grade, high detail, no text' },
  'anime': { name: 'Anime', prompt: 'anime key visual, cel shading, detailed background painting, vivid sky, no text' },
};

export function sceneFrames(scene: Scene): number {
  return Math.max(1, Math.round(scene.duration * FPS));
}

export function transitionFrames(scene: Scene): number {
  return scene.transition === 'cut' ? 0 : Math.round(TRANSITION_SECONDS * FPS);
}
