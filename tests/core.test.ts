// Plain-code parts of the pipeline: run with `npm test`. No network, no AI calls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project, Scene } from '../remotion/types.ts';
import { sceneStarts, toSrt, totalFrames } from '../remotion/timing.ts';
import { buildPrompt, normalizeScenes, scenesFromScript, unverifiedNumbers } from '../server/storyboard.ts';
import { extractArticle } from '../server/article.ts';
import { saveSetting } from '../server/settings.ts';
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

test('an article page is reduced to its headline and body text', () => {
  const ld = '<html><head><meta property="og:site_name" content="Diario Norte"><meta content="Sube el agua" property="og:title">'
    + '<script type="application/ld+json">{"@graph":[{"@type":"NewsArticle","articleBody":"La presi&oacute;n subi&oacute; 12% en Culiac&aacute;n. El servicio vuelve el lunes 14 de diciembre, seg&uacute;n la Junta de Agua Potable y Alcantarillado."}]}</script></head><body><nav><p>Inicio Deportes Opini&oacute;n y m&aacute;s secciones del men&uacute; principal</p></nav></body></html>';
  const a = extractArticle(ld, 'https://www.norte.mx/nota/1');
  assert.equal(a.name, 'Diario Norte');
  assert.match(a.text, /^Sube el agua\n\nLa presión subió 12% en Culiacán/);
  assert.doesNotMatch(a.text, /Deportes/);

  const plain = '<title>Nota | Sitio</title><header><p>Suscríbete hoy a nuestro boletín semanal gratuito de noticias</p></header>'
    + '<article><p>Primer párrafo de la nota con suficiente texto para contar.</p><p>Corto</p><p>Segundo p&aacute;rrafo con <a href="#">un enlace</a> y m&#225;s texto aquí.</p></article>';
  const b = extractArticle(plain, 'https://www.sitio.com/a');
  assert.equal(b.name, 'sitio.com');
  assert.equal(b.text, 'Nota | Sitio\n\nPrimer párrafo de la nota con suficiente texto para contar.\n\nSegundo párrafo con un enlace y más texto aquí.');
});

test('the writer gets the article, and numbers taken from it are not flagged', () => {
  const p = { settings: { format: 'explainer', targetDuration: 30, language: 'es-MX' }, brief: { source: 'La presión subió 12% el lunes 14.', sourceName: 'Diario Norte' } } as unknown as Project;
  const { user } = buildPrompt(p);
  assert.match(user, /Source \(Diario Norte\)/);
  assert.match(user, /La presión subió 12% el lunes 14\./);
  const { scenes } = normalizeScenes({ scenes: [{ narration: 'Subió 12% el lunes 14', layout: 'stat', value: '12%' }, { narration: 'Y 30% más el martes' }] }, 'explainer', user);
  assert.equal(scenes[0].check, undefined);
  assert.match(scenes[1].check!, /30/);
});

test('settings accept only known names and values that look like keys', () => {
  assert.throws(() => saveSetting('PATH', 'x'), /Unknown setting/);
  assert.throws(() => saveSetting('FAL_KEY', 'abc\nPATH=evil'), /characters a key never has/);
  assert.throws(() => saveSetting('FAL_KEY', 'abc"def'), /characters a key never has/);
});

test('the free writer falls through: Pollinations key, Gemini key, keyless Pollinations, then Ollama when installed', async (t) => {
  const { pollinationsLLM } = await import('../server/providers/llm.ts');
  const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }], models: [] }));
  const refuse = () => new Response(JSON.stringify({ error: { message: 'Invalid model or alias' } }), { status: 400 });
  let seen: string[] = [];
  let answer: Record<string, () => Response> = {};
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const where = new URL(url).host + new URL(url).pathname;
    seen.push(where);
    return (Object.entries(answer).find(([k]) => where.startsWith(k))?.[1] ?? (() => new Response('', { status: 500 })))();
  });

  // With a key the account endpoint is tried first, and the keyless one picks up when it refuses.
  process.env.POLLINATIONS_API_KEY = 'sk_test';
  answer = { 'gen.pollinations.ai': refuse, 'text.pollinations.ai': () => ok('classic') };
  assert.equal(await pollinationsLLM.complete('system', 'user'), 'classic');
  assert.deepEqual(seen.filter((s) => s.includes('pollinations')), ['gen.pollinations.ai/v1/chat/completions', 'text.pollinations.ai/openai']);
  delete process.env.POLLINATIONS_API_KEY;

  // Without a key only the keyless endpoint is used; when it refuses, an installed Ollama writes instead.
  seen = [];
  answer = { 'text.pollinations.ai': refuse, 'localhost:11434/api/tags': () => ok(''), 'localhost:11434/v1': () => ok('ollama') };
  assert.equal(await pollinationsLLM.complete('system', 'user'), 'ollama');
  assert.ok(!seen.some((s) => s.startsWith('gen.')));

  // A free Gemini key is tried before the keyless endpoint.
  process.env.GEMINI_API_KEY = 'test';
  seen = [];
  answer = { 'generativelanguage.googleapis.com': () => ok('gemini'), 'text.pollinations.ai': refuse };
  assert.equal(await pollinationsLLM.complete('system', 'user'), 'gemini');
  assert.ok(!seen.some((s) => s.startsWith('text.')));
  delete process.env.GEMINI_API_KEY;

  // Without Ollama, the user sees Pollinations' own error.
  answer = { 'text.pollinations.ai': refuse };
  await assert.rejects(pollinationsLLM.complete('system', 'user'), /Invalid model or alias/);
});
