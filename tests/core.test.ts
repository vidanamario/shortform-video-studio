// Plain-code parts of the pipeline: run with `npm test`. No network, no AI calls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Scene } from '../remotion/types.ts';
import { sceneStarts, toSrt, totalFrames } from '../remotion/timing.ts';
import { normalizeScenes, scenesFromScript, unverifiedNumbers } from '../server/storyboard.ts';
import { mergeScenes } from '../server/store.ts';
import { alignWords } from '../server/providers/tts.ts';

const scene = (over: Partial<Scene> = {}): Scene => ({
  id: 'a1', description: '', narration: 'Hola mundo', layout: 'headline', camera: 'static', sfx: 'none', transition: 'fade', duration: 3, ...over,
});

test('numbers the model added are flagged, numbers from the brief are not', () => {
  assert.deepEqual(unverifiedNumbers(['Ahorras 25% con 4 hábitos', '4'], 'cuatro hábitos: 4 hábitos simples'), ['25']);
  const { scenes } = normalizeScenes({ scenes: [{ narration: 'El 72% lo hace', layout: 'stat', value: '72%' }, { narration: 'Son 4 pasos' }] }, 'explainer', 'Topic: 4 pasos');
  assert.match(scenes[0].check!, /72/);
  assert.equal(scenes[1].check, undefined);
});

test('explainer storyboards never ask for AI images, and headline scenes always have a headline', () => {
  const { scenes } = normalizeScenes({ scenes: [{ narration: 'Una ducha corta', layout: 'image', icon: 'shower' }, { narration: 'Cierra la llave al cepillarte los dientes', layout: 'headline' }] }, 'explainer');
  assert.equal(scenes[0].layout, 'icon');
  assert.equal(scenes[1].headline, 'Cierra la llave al cepillarte los dientes');
  assert.ok(scenes.every((s) => typeof s.bg === 'number'));
});

test('story scenes always get a picture and a prompt; emoji icons are dropped', () => {
  const { scenes } = normalizeScenes({ scenes: [{ narration: 'La luz se dispersa.', description: 'Rayos de sol en el aire', layout: 'icon', icon: '🌌' }] }, 'story');
  assert.equal(scenes[0].layout, 'image');
  assert.equal(scenes[0].visualPrompt, 'Rayos de sol en el aire');
  assert.equal(scenes[0].icon, undefined);
});

test('a storyboard whose scenes have no narration is rejected', () => {
  assert.throws(() => normalizeScenes({ scenes: [{ description: 'cielo' }, { description: 'sol' }, { narration: 'Hola.' }] }, 'story'), /2 of 3 scenes came back without narration/);
});

test('script splitter keeps every word of the script', () => {
  const script = 'Primera frase corta. Segunda frase también corta. ¿Y la tercera? Esta es una frase bastante más larga que debería quedar sola en su escena.';
  const scenes = scenesFromScript(script, 'explainer');
  assert.equal(scenes.map((s) => s.narration).join(' '), script);
});

test('saves from the browser cannot overwrite generated assets or inject file paths', () => {
  const server = [scene({ audio: 'voice-a1-1.mp3', words: [{ text: 'Hola', start: 0, end: 0.4 }], image: 'img.jpg', status: { voice: 'done' } })];
  const [kept] = mergeScenes(server, [scene({ audio: '../../evil.mp3', image: undefined })]);
  assert.equal(kept.audio, 'voice-a1-1.mp3');
  assert.equal(kept.image, 'img.jpg');
  const [edited] = mergeScenes(server, [scene({ narration: 'Texto nuevo' })]);
  assert.equal(edited.audio, undefined);
  assert.equal(edited.status?.voice, 'idle');
  const [fresh] = mergeScenes(server, [scene({ id: '../x', audio: 'voice-a1-1.mp3' })]);
  assert.match(fresh.id, /^[a-f0-9]{12}$/);
  assert.equal(fresh.audio, undefined);
});

test('timeline: transitions overlap scenes and subtitles never overlap', () => {
  const scenes = [scene({ id: 'a', duration: 2 }), scene({ id: 'b', duration: 3, narration: 'uno dos tres cuatro cinco seis siete ocho nueve diez' })];
  assert.deepEqual(sceneStarts(scenes), [0, 48]); // 60 frames minus a 12-frame fade
  assert.equal(totalFrames(scenes), 138);
  const cues = toSrt(scenes).trim().split('\n\n').map((c) => c.split('\n')[1].split(' --> '));
  const sec = (t: string) => { const [h, m, s] = t.replace(',', '.').split(':').map(Number); return h * 3600 + m * 60 + s; };
  for (let i = 1; i < cues.length; i++) assert.ok(sec(cues[i][0]) >= sec(cues[i - 1][1]), `cue ${i} overlaps the previous one`);
});

test('caption phrases never leave a one-word tail', async () => {
  const { phrases } = await import('../remotion/timing.ts');
  const w = (t: string) => ({ text: t, start: 0, end: 0 });
  const groups = phrases('La escasez de agua en Sinaloa te afecta'.split(' ').map(w), 7);
  assert.deepEqual(groups.map((g) => g.length), [8]);
  assert.deepEqual(phrases(['Hola.', 'Sí'].map(w)).map((g) => g.length), [1, 1]); // never merge across a sentence end
});

test('word timings from the voice service map onto the narration words', () => {
  const words = alignWords('¡Hola, mundo bonito!', [{ text: 'Hola', start: 0.1, end: 0.4 }, { text: 'mundo', start: 0.5, end: 0.9 }, { text: 'bonito', start: 1, end: 1.4 }]);
  assert.deepEqual(words.map((w) => w.text), ['¡Hola,', 'mundo', 'bonito!']);
  assert.equal(words[2].start, 1);
});
