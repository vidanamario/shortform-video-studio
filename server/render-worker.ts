// Runs in a separate process (forked by render.ts) so bundling and rendering never block the API server.
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { ensureBrowser, renderMedia, selectComposition } from '@remotion/renderer';
import { ROOT, config, paths } from './config.ts';

type Msg = { id: string; inputProps: Record<string, unknown>; out: string; crf: number };

// Windows cannot launch programs from paths over 260 characters; BROWSER_EXECUTABLE points Remotion
// at a Chrome Headless Shell copied somewhere shorter, REMOTION_BINARIES_DIR at its FFmpeg (README > Troubleshooting).
const browserExecutable = config.env('BROWSER_EXECUTABLE') || null;
const binariesDirectory = config.env('REMOTION_BINARIES_DIR') || null;

let cached: { serveUrl: string; stamp: number } | null = null;

function sourceStamp(): number {
  const dir = path.join(ROOT, 'remotion');
  return Math.max(...fs.readdirSync(dir).map((f) => fs.statSync(path.join(dir, f)).mtimeMs));
}

async function serveUrl(onStage: (m: string) => void): Promise<string> {
  const stamp = sourceStamp();
  if (cached && cached.stamp === stamp) return cached.serveUrl;
  onStage('Preparing renderer');
  await ensureBrowser({ browserExecutable }); // downloads Chrome Headless Shell on first use
  onStage('Bundling templates');
  const url = await bundle({ entryPoint: path.join(ROOT, 'remotion', 'index.ts'), outDir: paths.bundle });
  cached = { serveUrl: url, stamp };
  return url;
}

let queue = Promise.resolve();
process.on('message', (msg: Msg) => {
  queue = queue.then(() => run(msg));
});

async function run({ id, inputProps, out, crf }: Msg) {
  const send = (m: object) => process.send?.({ id, ...m });
  try {
    const url = await serveUrl((stage) => send({ stage }));
    send({ stage: 'Rendering', progress: 0 });
    const composition = await selectComposition({ serveUrl: url, id: 'Video', inputProps, browserExecutable, binariesDirectory });
    await renderMedia({
      composition, serveUrl: url, browserExecutable, binariesDirectory, codec: 'h264', outputLocation: out, inputProps, crf,
      audioBitrate: '192k', concurrency: config.renderConcurrency, imageFormat: 'jpeg', jpegQuality: 92,
      onProgress: ({ progress }) => send({ stage: 'Rendering', progress }),
    });
    send({ done: true });
  } catch (e) {
    send({ error: (e as Error).message });
  }
}
