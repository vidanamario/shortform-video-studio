# Shortform Video Studio

A local studio that turns an idea, a topic or a finished script into a short vertical video (Reels, TikTok, Shorts):
storyboard, voice-over, illustrations, karaoke captions, music, timeline editing and a 1080p MP4 export.

It runs on your computer. With no API keys it uses only free services and local tools, so a finished
30-second video costs nothing. Paid services (Claude, ElevenLabs, fal.ai image and video models) plug in
through `.env` when you want higher quality; nothing paid runs unless you pick it.

The default look, **Animated explainer**, follows the production technique of the reference video this project
started from: code-rendered flat motion graphics, an AI voice, word-by-word captions, topic chips and a source
footer. See [docs/RESEARCH.md](docs/RESEARCH.md) for the analysis and the other styles considered, and
[docs/moodboard/index.html](docs/moodboard/index.html) for a visual comparison.

## What works today

| Step | What you do | What runs | Cost |
| --- | --- | --- | --- |
| 1. Brief | Topic, idea or script; optional reference video or images | Reference video: FFmpeg measures length, shot count, saves 3 frames | free, local |
| 2. Storyboard | AI writes scenes (narration, layout, chip, icon, camera, sound, transition); edit every field | Pollinations (free), Ollama (local), Claude or any OpenAI-compatible API; or "No AI" script splitter | free or paid |
| 3. Assets | Voices and visuals for all scenes, or one scene at a time | Edge voices with word timings; Fluent Emoji illustrations; AI images (Pollinations, fal.ai); AI clips (fal.ai) | free or paid |
| 4. Edit | Live preview, drag to reorder, drag to resize, re-voice, replace image or clip, captions, brand, music | Remotion Player in the browser; ambient music made by FFmpeg; uploads | free |
| 5. Export | 9:16, 1:1 or 16:9, 1080p or 720p, burned-in captions, optional watermark | Remotion renders H.264 + AAC, FFmpeg sets loudness to -14 LUFS, SRT file, project ZIP | free, local |

Verified end to end on Windows 11 (Node 24, FFmpeg 8.1, RTX 4050 laptop): a 32-second 1080×1920 video
with 7 scenes took about 1 minute of storyboard (Ollama), 10 seconds of voices and illustrations, and 2 minutes
of rendering. Output: H.264 1080×1920 30 fps, AAC 48 kHz, -14.1 LUFS, plus subtitles.

Integrations marked **untested adapter** in the app (Claude, OpenAI-compatible, ElevenLabs voice and music,
fal.ai images and clips) are written against each provider's documented API but were not called during
development, because that would have spent money. They show a clear error if a call fails.

## Requirements

- Node.js 22.18 or newer (runs the TypeScript server directly, no build step)
- FFmpeg and ffprobe on your PATH, or set `FFMPEG_PATH` and `FFPROBE_PATH`
- About 1 GB of disk for dependencies; Remotion downloads a headless Chrome on the first export
- Optional: [Ollama](https://ollama.com) with a model (`ollama pull llama3.1:8b`) for a private, local storyboard writer

## Install and run

```bash
git clone https://github.com/vidanamario/shortform-video-studio.git
cd shortform-video-studio
npm install
cp .env.example .env    # optional: only needed for paid services or custom paths
npm run dev             # http://localhost:4321
```

`npm start` serves a production build after `npm run build`. Other scripts: `npm test` (unit tests, no network),
`npm run typecheck`, `npm run remotion:studio` (Remotion's own editor for the video templates),
`node scripts/smoke.ts [explainer|story|cinematic] [pollinations|ollama|none]` (full end-to-end run against a
running server, free providers only).

### Windows: long paths

Remotion starts a headless Chrome and an FFmpeg helper from inside `node_modules`. If the project folder is
deep, their paths pass Windows' 260-character limit and the export fails with `spawn ... ENOENT`.
Clone to a short folder such as `C:\code\shortform-video-studio`, or copy the two helpers somewhere short and
point `.env` at them:

```
BROWSER_EXECUTABLE=C:\tools\chs\chrome-headless-shell.exe
REMOTION_BINARIES_DIR=C:\tools\rbin
```

`chrome-headless-shell` is downloaded to `node_modules/.remotion/chrome-headless-shell/` on the first export;
the binaries are in `node_modules/@remotion/compositor-win32-x64-msvc/`.

## Using it

1. **New video**: pick a format (Animated explainer is free end to end), aspect ratio, length, look, language
   and voice.
2. **Brief**: write a topic, an idea or a full script. A script is kept word for word. Choose who writes the
   storyboard; "No AI" splits your script into scenes with plain code.
3. **Storyboard**: check every scene. Numbers the AI wrote that are not in your brief are flagged
   ("Not in your brief: 25"), because small models invent statistics. Then generate voices and visuals.
4. **Edit**: play the preview, click a scene in the timeline to edit it, drag scenes to reorder them, drag a
   scene's right edge to change its length. Video settings holds captions, colors, brand, date badge,
   watermark and music.
5. **Export**: pick the aspect ratio and quality and export. Download the MP4, the SRT or the whole project.

Projects are plain folders under `data/projects/<id>/`: `project.json` plus every voice, image, clip, music file
and export. To remove a project, delete its folder.

## Providers

| Kind | Provider | Cost | Status | Setup |
| --- | --- | --- | --- | --- |
| Storyboard | Pollinations | free | verified; anonymous tier is rate-limited (1 reply per ~45 s per IP) and was often at capacity during testing | none |
| Storyboard | Ollama | local | verified with llama3.1:8b | install Ollama, pull a model |
| Storyboard | Claude (Anthropic) | paid | untested adapter; uses server-side refusal fallbacks | `ant auth login` or `ANTHROPIC_API_KEY` |
| Storyboard | OpenAI-compatible | paid or free | untested adapter | `OPENAI_BASE_URL`, `OPENAI_API_KEY`, `OPENAI_MODEL` |
| Voice | Microsoft Edge voices (msedge-tts) | free | verified, 300+ voices with word timings | none |
| Voice | ElevenLabs | paid | untested adapter | `ELEVENLABS_API_KEY` |
| Illustrations | Iconify, Microsoft Fluent Emoji (MIT) | free | verified | none |
| Images | Pollinations (FLUX) | free | verified; keyless images carry a small "pollinations.ai" mark | none |
| Images | fal.ai | paid | untested adapter | `FAL_KEY`, `FAL_IMAGE_MODEL` |
| Video clips | fal.ai image-to-video | paid | untested adapter | `FAL_KEY`, `FAL_VIDEO_MODEL` |
| Music | Ambient pad made by FFmpeg | free | verified | none |
| Music | ElevenLabs Music | paid | untested adapter | `ELEVENLABS_API_KEY` |

Notes:
- The Edge voices come from an unofficial client of Microsoft Edge's read-aloud service. Fine for prototypes;
  for guaranteed commercial terms use Azure Speech (same voices, 0.5 M free characters a month) or ElevenLabs.
- With the Claude provider the app sends `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`), so a
  refused request is retried on a fallback model by the API.
- Adding a provider means writing one object that implements the interface in `server/providers/types.ts`
  and listing it in `server/providers/registry.ts`.

Costs per video for each workflow are in [docs/COSTS.md](docs/COSTS.md).

## How it is built

- **Remotion** (React) renders the video. The same composition drives the live preview in the browser
  (`@remotion/player`) and the export (`@remotion/renderer`, in a separate process so the app never freezes).
- **Express** serves the API and the Vite-built React app on one port.
- **Plain code, no AI credits**: timing, captions and SRT, transitions, camera moves, layouts, sound effects,
  ambient music, loudness, reference-video analysis, file management.
- **AI only where it adds something**: writing the storyboard, the voice, images and clips.

Details and the data model: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```
remotion/          video composition, layouts, timing (shared by browser and server)
server/            API, job queue, pipeline, render worker, FFmpeg helpers
server/providers/  LLM, voice, image, video and music adapters
web/               React studio UI
scripts/smoke.ts   end-to-end test against a running server
tests/             unit tests for the plain-code parts
docs/              research, costs, architecture
```

## Licenses

The code in this repository is MIT. Remotion is source-available: free for individuals and companies of up to
3 people; larger companies need a Remotion Company License (from $25 per seat a month, or $0.01 per render with
a $100 monthly minimum, at the time of writing). If that does not fit, the rendering layer is the part to
replace; [HyperFrames](https://github.com/heygen-com/hyperframes) (Apache-2.0) is the closest alternative found.
Fluent Emoji illustrations are MIT (Microsoft). Check each AI provider's terms for commercial use of its output.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md).
