# Research: reference analysis, styles and tools

Research date: 14 December 2026. Prices change often; [COSTS.md](COSTS.md) has the numbers and where they came from.

## 1. The reference video

Post: `instagram.com/p/Dg726VREUKV`, account **Pulso Pacífico** (`_pulsopacifico`), a regional news account
for Sinaloa (about 2,200 followers, 1 to 3 reels a day; bio: short explanations of local news with official
sources). The post is the morning bulletin of Monday 14 December 2026. The caption ends with "Voz con IA"
(AI voice).

How it was examined: the public page was opened in a browser, 36 frames were captured across the video and
laid out on contact sheets, and the audio of the first 22 seconds was measured with the Web Audio API. The
account's grid was also reviewed. Nothing below comes from the creator; production steps are inferred.

### What is on screen

| Aspect | Observation |
| --- | --- |
| Format | 66.5 s, 1080×1920, about 7 news segments of 6 to 14 s, each with visual beats every ~2 s |
| Visual style | Flat 2D vector motion graphics. No photos, no AI imagery. Solid background color per segment (green map, navy, burgundy, sky blue) with a soft radial glow |
| Objects | Sinaloa map with pins and pulsing glow, flat icon props (license plate, ID card, banknote, school, police car, dog), calendar tiles (MON 14 / THU 17), data cards (8.3°, 14° to 29°, 0°), rotated red stamps ("75 %", "50 %"), animated wind lines, city skyline intro and outro with a heartbeat line as brand motif |
| Text | Word-by-word captions at the top (spoken words dim, current word bright); dark pill topic chips with orange or blue uppercase text that blur in; date badge top right; logo top left; source footer pill ("Fuente: ...") |
| Motion | Spring pop-ins, blur-in text, slow zoom on the whole frame, counters, stamps that slam in |
| Audio | Speech starts at ~0.6 s. In pauses between sentences the level drops to about -60 dBFS, so there is no audible music bed (or it is extremely quiet). Pitch estimates cluster at 105 to 140 Hz, consistent with a male-register AI voice. Sound effects could not be separated with confidence |
| Storytelling | Hook headline, then one topic per segment: chip names the topic, narration gives the fact, an icon or number shows it, the footer credits the source |
| Cover | Headline "El frío PEGÓ FUERTE" with a tilted sticker; the grid shows the same templated cover for every post |

### How it is probably made

Production technique, not tools: the consistency across posts, the fixed layout grid and the "AI voice" note
point to a templated, mostly automated pipeline:

1. An LLM or editor turns official bulletins into a short script split into segments.
2. An AI text-to-speech voice reads it; word timings drive the captions.
3. A template engine renders each segment from data: icon, number, chip, colors, source.

The tool could be After Effects with data templates, a web renderer such as Remotion, or a SaaS editor; the
video alone does not say which. What matters is the technique: data-driven motion graphics plus TTS. It is
cheap, fast, consistent and fully automatable, which is why this studio uses it as the default format.

## 2. Styles compared

Visual style (what you see), production technique (how it is made) and tools (what makes it) are kept apart.

| # | Style | Production technique | Typical tools | Automation | Time per 60 s | Cost per 60 s |
| --- | --- | --- | --- | --- | --- | --- |
| A | **Flat motion-graphics explainer** (the reference) | Script, TTS, data-driven templates | Remotion, After Effects + templates, Motion Canvas, HyperFrames | Easy | 5 to 10 min hands-on, 3 to 4 min render | $0 free stack; ~$0.30 with Claude + ElevenLabs |
| B | Faceless stock-footage narration | Script, keyword search of stock video, TTS, burned subtitles | MoneyPrinterTurbo, ShortGPT, MoviePy, Pexels API | Easy | 5 min | $0 to $0.10 |
| C | **Illustrated story** (AI picture book) | One AI image per scene, slow pan or zoom, narration | FLUX, GPT Image, Gemini image models; any editor | Easy to medium | 10 to 20 min | $0 (watermarked) to ~$0.70 |
| D | **Cinematic AI clips** | AI keyframe images animated by image-to-video models, music, SFX | Kling, Veo, Seedance, Wan (hosted or local) | Medium to hard | 30 to 90 min, mostly waiting | ~$10 to $40 |
| E | Talking avatar presenter | Lip-synced face (real or generated) reading the script | HeyGen, Synthesia; open: LivePortrait, MuseTalk, LatentSync | Medium | 10 to 30 min | subscription or GPU time |
| F | Kinetic typography / Reddit story over gameplay | Text animation or captions over a looping background | RedditVideoMakerBot, editors, Remotion | Easy | 5 min | $0 |

Strengths and weaknesses:

- **A, motion-graphics explainer**: Clear, on-brand, trustworthy for information; no uncanny AI imagery;
  deterministic (the same data gives the same video); renders locally for free. Needs good templates to look
  professional, and every new visual idea is code.
- **B, stock footage**: Fastest to automate. Footage is generic and widely reused; platforms increasingly
  down-rank repetitive "unoriginal" content.
- **C, illustrated story**: Distinctive look with little effort; good for stories, history, kids content.
  Character consistency across images is the hard part (mitigated here by repeating a subject description and a
  fixed seed). Free image endpoints add watermarks.
- **D, cinematic clips**: Highest wow factor. Expensive per second, slow, inconsistent between shots, and
  every shot needs review. Local models need a strong GPU (8 to 16 GB VRAM at least for the small ones).
- **E, avatar**: Personal and engaging. Likeness consent and deepfake rules apply; good open lip-sync needs a GPU.
- **F, typography / Reddit**: Cheapest; low differentiation and saturated.

### Recommendation

Primary: **A, the flat motion-graphics explainer**, the reference's own technique. It is the only style that is
free end to end, fully automatable, deterministic and good for factual content, and it is what the studio's
default format renders. Secondary: **C, illustrated story** for narrative topics (free with a watermark, cents
without). **D, cinematic clips** is supported through fal.ai for occasional hero videos, but costs make it a
poor default.

A visual comparison of the six directions, with frames from this studio's own renders, is in [moodboard/index.html](moodboard/index.html) (open it in a browser).

## 3. Technology landscape

### Video generation

| Model | Access | Notes |
| --- | --- | --- |
| Veo 3.1 (Google) | API (Vertex, fal.ai) | ~$0.20 to $0.40 per second with audio; one listing showed a deprecation date of 17 Nov 2026, so check availability |
| Kling v3 Pro / Kling 4 | fal.ai, Kling API | ~$0.11 to $0.17/s (v3 Pro), $0.16 (720p) to $0.24 (1080p)/s (Kling 4) |
| Seedance 2.0 (ByteDance) | fal.ai and others | ~$0.30 to $0.68/s |
| Wan 2.2 / Wan 3 | open weights (Apache-2.0) and hosted | Hosted ~$0.10/s at 720p. Local Wan 2.2 5B runs in 8 to 16 GB VRAM; WanGP makes low-VRAM runs possible but slow |
| LTX-Video / LTX-2 | open weights | Fast; LTX-2 under a community license (free under $10M revenue) |
| HunyuanVideo 1.5 | open weights, custom license | needs ~14 GB VRAM or more |
| CogVideoX-5B | open weights | 8 to 16 GB tier |
| FramePack | open source (Apache-2.0) | image-to-video on modest GPUs, last updated Oct 2025 |

On the development laptop (RTX 4050, 6 GB VRAM) local video models are impractical; hosted APIs are the
realistic route for clips.

### Images

FLUX schnell ~$0.003 per image (fal.ai), FLUX.2 pro from $0.03, Gemini 2.5 Flash Image ~$0.039,
Gemini 3.1 Flash Image ~$0.067, GPT Image 2 ~$0.053 (medium) to $0.21 (high). Pollinations offers keyless
FLUX images with a small watermark; its newer gateway needs a key. Consistency: repeat a fixed character
description, keep a seed, or use reference-image features (Gemini, GPT Image, FLUX Kontext) where available.

### Voice, speech, sound and music

| Tool | Type | License or price | Notes |
| --- | --- | --- | --- |
| ElevenLabs | API | plans $0 to $990/month; API ~$0.08 per 1k characters (multilingual), ~$0.04 (Flash/Turbo); Scribe STT ~$0.22/hour; Music $0.15/minute | best quality and timestamps; official MCP server is archived, official Agent Skills repo is active |
| Microsoft Edge voices | unofficial client (msedge-tts, edge-tts) | free | 300+ neural voices with word timings; not a commercial service |
| Azure Speech | API | ~$15 per 1M characters, 0.5M free a month | official route to the same neural voices |
| Google TTS | API | Standard $4, Chirp 3 HD $30 per 1M characters | |
| OpenAI TTS | API | tts-1 $15, tts-1-hd $30 per 1M characters | |
| Kokoro | open (Apache-2.0, 82M params) | free | runs on CPU, good English, fewer languages |
| Chatterbox | open (MIT) | free | voice cloning; research line retired Aug 2026 |
| F5-TTS | open | code MIT, weights CC-BY-NC | non-commercial weights |
| XTTS v2 | open | CPML, non-commercial | |
| faster-whisper, whisper.cpp, WhisperX | open (MIT/BSD) | free | speech-to-text and word alignment |
| Stable Audio 2.5, Lyria | API | ~$0.20 per generation; ~$0.04 to $0.08 | music |
| ACE-Step 1.5 | open (MIT) | free | local music generation, needs a GPU |
| MusicGen (audiocraft) | open | code MIT, weights CC-BY-NC | non-commercial weights |

Voice cloning: only clone voices you own or have written permission to use.

### Editing and rendering

| Tool | License | Fit |
| --- | --- | --- |
| Remotion | Remotion License (free up to 3 people) | React components as video, live player, server rendering; chosen |
| HyperFrames (HeyGen) | Apache-2.0 | HTML to MP4, deterministic; strongest license-free alternative |
| Motion Canvas / Revideo | MIT | code-first animation; Revideo adds rendering APIs |
| MoviePy | MIT | Python clip assembly; slower for motion graphics |
| editly | MIT | declarative JSON to video; little maintenance since 2025 |
| FFmpeg | LGPL/GPL | used here for audio, loudness, analysis |

## 4. Open-source projects inspected

Stars and last activity from the GitHub API on 14 Dec 2026.

| Repository | Stars | License | Language | What it does | Verdict |
| --- | --- | --- | --- | --- | --- |
| harry0703/MoneyPrinterTurbo | 149k | MIT | Python | stock footage + TTS + subtitles, many providers | active; style B; good provider ideas |
| RayVentura/ShortGPT | 8.3k | MIT | Python | automated shorts | last push Feb 2025 |
| FujiwaraChoki/MoneyPrinterV2 | 32.7k | AGPL-3.0 | Python | shorts + automation | AGPL, not reused |
| elebumm/RedditVideoMakerBot | 12.6k | GPL-3.0 | Python | Reddit stories over gameplay | style F |
| remotion-dev/remotion | 79k | Remotion License | TS | React video | used |
| remotion-dev/skills | 9.4k | | | official Agent Skills for Remotion | recommended for Claude Code users |
| heygen-com/hyperframes | 104k | Apache-2.0 | TS | HTML to video | best fallback renderer |
| Zulko/moviepy | 15.3k | MIT | Python | video editing | not needed |
| motion-canvas/motion-canvas | 21k | MIT | TS | code animation | alternative |
| redotvideo/revideo | 4.3k | MIT | TS | Motion Canvas fork with rendering API | alternative |
| rany2/edge-tts | 12.8k | "Other" on GitHub | Python | Edge voices | idea source; this app uses the Node port msedge-tts (MIT) |
| hexgrad/kokoro | 10.8k | Apache-2.0 | Python | local TTS | future local voice |
| resemble-ai/chatterbox | 28.8k | MIT | Python | TTS with cloning | future local voice |
| SYSTRAN/faster-whisper | 27.5k | MIT | Python | STT | future: align uploaded voice-overs |
| Wan-Video/Wan2.2 | 19.9k | Apache-2.0 | Python | video model | needs a bigger GPU |
| Lightricks/LTX-Video, LTX-2 | 11.7k / 10.6k | LTX-2 code Apache-2.0, weights community license | Python | video model | |
| deepbeepmeep/Wan2GP | 13.1k | | Python | low-VRAM runner | local experiments |
| KwaiVGI/LivePortrait | 19.8k | | Python | portrait animation | avatar style E |
| TMElyralab/MuseTalk, bytedance/LatentSync | 7.2k / 6.4k | MIT / Apache-2.0 | Python | lip sync | avatar style E |
| comfyanonymous/ComfyUI | 151k | GPL-3.0 | Python | node workflows for local models | run as a separate service if needed |
| pollinations/pollinations | 5.4k | MIT | | free image and text APIs | used |
| microsoft/fluentui-emoji | 10.3k | MIT | | flat emoji illustrations | used through Iconify |
| ace-step/ACE-Step-1.5 | 16k | MIT | Python | music generation | future local music |
| digitalsamba/agent-video-toolkit | 3k | MIT | | Claude Code toolkit: Remotion, Qwen3-TTS, FLUX.2, ACE-Step on Modal; author reports ~$0.33 per 90 s video | closest prior art for an agent-driven pipeline |
| elevenlabs/elevenlabs-mcp | | | | archived; use elevenlabs/skills (MIT) | |

### Claude Skills, MCP servers and agents

- **Remotion Agent Skills** (`remotion-dev/skills`, also as a Claude Code plugin) is Remotion's supported way
  for agents to write compositions; their MCP server is deprecated. Useful for extending this studio's templates.
- **ElevenLabs Skills** replaced the archived MCP server.
- The studio itself calls models directly from its server (no agent loop needed): one structured request writes
  the storyboard, and everything else is deterministic code.
