# Shortform Video Studio

Turn a news article, a note or an idea into a short vertical video for Reels, TikTok and Shorts: script,
voice-over, illustrations, word-by-word captions, music and a 1080p MP4. It runs on your own computer, and
every tool it needs by default is free and comes with it. No account or API key is needed.

![The studio: a storyboard written from a news article](docs/screenshot.jpg)

## How to use it

**Windows: install in one click**

1. Download **[ShortformStudio-Setup.exe](https://github.com/vidanamario/shortform-video-studio/releases/latest/download/ShortformStudio-Setup.exe)**
   and double-click it. It brings everything the studio needs; no admin rights, no other installs.
   Windows may warn that the app is unrecognized, because it is not code-signed: click **More info**, then
   **Run anyway**.
2. The studio opens in your browser at http://localhost:4321, on the **Setup** page, which checks every free
   tool and offers the optional ones. Later, open it from the Start menu or desktop: **Shortform Studio**.
   Keep its black window open while you work; close it to stop the studio.

**Mac, Linux, or Windows without the installer**

1. Download this project: the green **Code** button above, then **Download ZIP**. Unzip it somewhere short,
   such as your Documents folder.
2. Install **Node.js** (free) from [nodejs.org](https://nodejs.org/en/download). Pick the LTS version.
3. Double-click **`start.bat`** (Windows) or **`start.command`** (Mac). The first time, it downloads the free
   tools, which takes a few minutes. Then the studio opens in your browser at http://localhost:4321.
   Keep that window open while you work; close it to stop the studio.

On a Mac, if it says the file cannot be opened, right-click `start.command` and choose **Open**.
On Linux, run `./start.command` in a terminal.

**Free tools and their limits.** Without any account, the script writer (Pollinations) allows one script every
45 seconds, is often busy, and in December 2026 refused most full-length requests. Three free ways around that, all on
the **Setup** page; the studio uses whichever works:
- a **Gemini key** from your Google account ([aistudio.google.com/apikey](https://aistudio.google.com/apikey)), on
  Google's free tier;
- a **Pollinations account** (free to sign up at [enter.pollinations.ai](https://enter.pollinations.ai/keys)):
  paste its key in Setup to lift the limit and remove the small mark on AI pictures;
- **Ollama**, which writes scripts on your own computer, private and unlimited: Setup links the installer and
  downloads its writing model (about 5 GB) with one click. When Pollinations fails, the studio uses Ollama by itself.

**Make a video**

1. Click **New video**, pick a format and a voice, then **Create video**.
2. Paste a link to a news article and click **Read article**, or paste the text of an article or your notes.
   Then click **Write storyboard**.
3. Check the scenes, click **Generate voices and visuals**, watch the preview in **Edit**, and click
   **Export MP4** in **Export**.

The AI writes the video only from the text you gave it, credits the source on screen, and flags any number
it cannot find in your text so you can check it before publishing.

**API keys (optional).** Open **Setup and API keys** in the sidebar and paste a key to use a paid service:
Claude or any OpenAI-compatible model to write scripts, ElevenLabs for voices and music, fal.ai for AI images and
video clips. Keys are saved in the `.env` file in this folder on your computer, are never uploaded, and are sent
only to the service they belong to.

**Without installing (not tested yet).** GitHub Codespaces can run the studio on a cloud computer from GitHub,
inside your browser, within GitHub's monthly free allowance:
[open it in Codespaces](https://codespaces.new/vidanamario/shortform-video-studio). The setup in `.devcontainer/`
installs the same free tools and opens the studio in a new tab. It has not been run yet, so treat it as a preview.

**What comes with it, all free:** a script writer (Pollinations), 300+ natural voices in many languages
(Microsoft Edge voices), illustrations (Microsoft Fluent Emoji), AI pictures (Pollinations), FFmpeg for sound
and music, and the video renderer (Remotion with a headless Chrome). Optional: install
[Ollama](https://ollama.com) to write scripts privately on your own computer. Paid services (Claude, ElevenLabs,
fal.ai) plug in through a `.env` file when you want higher quality; nothing paid runs unless you pick it.

The default look, **Animated explainer**, follows the production technique of the reference video this project
started from: code-rendered flat motion graphics, an AI voice, word-by-word captions, topic chips and a source
footer. See [docs/RESEARCH.md](docs/RESEARCH.md) for the analysis and the other styles considered, and
[docs/moodboard/index.html](docs/moodboard/index.html) for a visual comparison.

## What works today

| Step | What you do | What runs | Cost |
| --- | --- | --- | --- |
| 1. Brief | An article link, pasted text or notes; or a topic, idea or script; optional reference video or images | Article reader (plain code) keeps the headline and body; FFmpeg measures a reference video | free, local |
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
- About 1.2 GB of disk. `npm install` also fetches FFmpeg (`ffmpeg-static`); `npx remotion browser ensure`
  (run by the start scripts) fetches the headless Chrome used for rendering. Set `FFMPEG_PATH` to use your own FFmpeg.
- Optional: [Ollama](https://ollama.com) with a model (`ollama pull llama3.1:8b`) for a private, local storyboard writer

## Install and run

```bash
git clone https://github.com/vidanamario/shortform-video-studio.git
cd shortform-video-studio
npm install
cp .env.example .env    # optional: only needed for paid services or custom paths
npm run dev             # http://localhost:4321, reloads as you edit the code
```

`npm start` serves a production build after `npm run build`. Other scripts: `npm test` (unit tests, no network),
`npm run typecheck`, `npm run remotion:studio` (Remotion's own editor for the video templates),
`node scripts/smoke.ts [explainer|story|cinematic] [pollinations|ollama|none]` (full end-to-end run against a
running server, free providers only).

### Windows: long paths

Remotion starts a headless Chrome and an FFmpeg helper from inside `node_modules`. If the project folder is
deep, their paths pass Windows' 260-character limit and the export fails with `spawn ... ENOENT`.
Unzip or clone to a short folder such as `C:\code\shortform-video-studio` or your Documents folder, or copy the two helpers somewhere short and
point `.env` at them:

```
BROWSER_EXECUTABLE=C:\tools\chs\chrome-headless-shell.exe
REMOTION_BINARIES_DIR=C:\tools\rbin
```

`chrome-headless-shell` is downloaded to `node_modules/.remotion/chrome-headless-shell/` on the first export;
the binaries are in `node_modules/@remotion/compositor-win32-x64-msvc/`.

### Publishing the Windows installer

Push a version tag (`git tag v0.2.0 && git push origin v0.2.0`). The
[Windows installer workflow](.github/workflows/windows-installer.yml) builds the app, adds its own Node.js, FFmpeg
and Chrome Headless Shell, packs it with Inno Setup ([installer/shortform-studio.iss](installer/shortform-studio.iss))
and publishes `ShortformStudio-Setup.exe` on the Releases page, where the download link above points. **Run workflow**
on the Actions tab builds a test copy without publishing it. The installer puts the studio in
`%LOCALAPPDATA%\Programs\Shortform Studio` (short paths, no admin rights); updating keeps videos and keys.

## Using it

1. **New video**: pick a format (Animated explainer is free end to end), aspect ratio, length, look, language
   and voice.
2. **Brief**: paste an article link and click **Read article**, or paste an article, notes, a topic, an idea or
   a full script. The link reader keeps the page's headline and body text and fills in the credit; some sites
   block automatic reading, and then you paste the text instead. A script is kept word for word. Choose who
   writes the storyboard; "No AI" splits your script into scenes with plain code.
3. **Storyboard**: check every scene. Numbers the AI wrote that are not in your article or brief are flagged
   ("Not in your brief or article: 25"), because small models invent statistics. Then generate voices and visuals.
4. **Edit**: play the preview, click a scene in the timeline to edit it, drag scenes to reorder them, drag a
   scene's right edge to change its length. Video settings holds captions, colors, brand, date badge,
   watermark and music.
5. **Export**: pick the aspect ratio and quality and export. Download the MP4, the SRT or the whole project.

Projects are plain folders under `data/projects/<id>/`: `project.json` plus every voice, image, clip, music file
and export. To remove a project, delete its folder.

## Providers

| Kind | Provider | Cost | Status | Setup |
| --- | --- | --- | --- | --- |
| Storyboard | Pollinations | free | verified; without a key, 1 reply per ~45 s per network, and its model aliases sometimes break (`400 Invalid model or alias`). Falls back to Ollama when installed | none, or `POLLINATIONS_API_KEY` (free sign-up) |
| Storyboard | Google Gemini | free tier | untested adapter (no key during development); uses the `gemini-flash-latest` alias | `GEMINI_API_KEY` |
| Storyboard | Ollama | local | verified with llama3.1:8b | install Ollama, pull a model |
| Storyboard | Claude (Anthropic) | paid | untested adapter; uses server-side refusal fallbacks | `ant auth login` or `ANTHROPIC_API_KEY` |
| Storyboard | OpenAI-compatible | paid or free | untested adapter | `OPENAI_BASE_URL`, `OPENAI_API_KEY`, `OPENAI_MODEL` |
| Voice | Microsoft Edge voices (msedge-tts) | free | verified, 300+ voices with word timings | none |
| Voice | ElevenLabs | paid | untested adapter | `ELEVENLABS_API_KEY` |
| Illustrations | Iconify, Microsoft Fluent Emoji (MIT) | free | verified | none |
| Images | Pollinations (FLUX) | free | verified; keyless images carry a small "pollinations.ai" mark | none, or `POLLINATIONS_API_KEY` |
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
start.bat, start.command   one-click install and start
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
