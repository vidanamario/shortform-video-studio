# Costs: free and paid workflows

Prices were collected on 14 December 2026 from web searches. Several came from pricing summaries rather than
the providers' own pages, so treat them as estimates and confirm on the official pages before budgeting:
[ElevenLabs API pricing](https://elevenlabs.io/pricing/api), [fal.ai pricing](https://fal.ai/pricing),
[Anthropic pricing](https://www.anthropic.com/pricing), [OpenAI pricing](https://openai.com/api/pricing/),
[Google Cloud TTS](https://cloud.google.com/text-to-speech/pricing),
[Azure Speech](https://azure.microsoft.com/pricing/details/cognitive-services/speech-services/),
[Remotion license](https://remotion.dev/license).

No paid API was called while building this project; the paid figures below are calculated, not measured.

## Free and open source vs paid, by job

| Job | Free or open source | Paid or hosted |
| --- | --- | --- |
| Storyboard (LLM) | Pollinations (free, no key, rate-limited, often at capacity); Ollama + llama3.1:8b (local, ~1 min per storyboard on a 6 GB laptop GPU, weaker writing, invents numbers) | Claude Opus 5.5 ($4 / $20 per 1M input/output tokens, about $0.05 to $0.10 per storyboard); any OpenAI-compatible model |
| Voice | Edge neural voices (free, unofficial, word timings, 300+ voices); Kokoro (Apache-2.0, CPU); Chatterbox (MIT, cloning) | ElevenLabs (~$0.08 per 1k characters multilingual, ~$0.04 Flash; best quality); Azure Speech ($15 per 1M characters, 0.5M free a month); Google ($4 to $30 per 1M); OpenAI ($15 to $30 per 1M) |
| Illustrations | Fluent Emoji through Iconify (MIT, instant) | none needed |
| Images | Pollinations FLUX (free, watermark, ~6 s); local FLUX/SD needs 8 GB+ VRAM | FLUX schnell ~$0.003; FLUX.2 pro from $0.03; Gemini 2.5 Flash Image ~$0.039; GPT Image 2 $0.053 (medium) to $0.21 (high) |
| Video clips | Wan 2.2 5B, LTX-Video, CogVideoX (8 to 16 GB VRAM, minutes per clip); not practical on 6 GB | Wan ~$0.10/s; Kling v3 Pro $0.11 to $0.17/s; Kling 4 $0.16 to $0.24/s; Veo 3.1 $0.20 to $0.40/s; Seedance 2.0 $0.30 to $0.68/s |
| Music | Ambient pad made by FFmpeg (free, simple); ACE-Step (MIT, GPU) | ElevenLabs Music $0.15/min (paid plans); Stable Audio 2.5 ~$0.20 per track; Lyria ~$0.04 to $0.08 |
| Captions, timing, SRT, transitions, camera moves, loudness | Plain code in this app (free) | not needed |
| Rendering | Remotion on your computer (free for individuals and companies of up to 3 people) | Remotion Company License: $25 per seat a month, or $0.01 per render with a $100 monthly minimum; HyperFrames (Apache-2.0) as a license-free alternative |

Integration difficulty in this app: all of the above are one adapter each. Edge, Pollinations, Ollama, Iconify
and FFmpeg are wired and verified; Claude, OpenAI-compatible, ElevenLabs and fal.ai are wired but untested.

## Cost per video

Assumptions: narration at about 2.4 words per second (220, 440 and 880 characters for 15, 30 and 60 s);
voices and images regenerated 1.5 times on average; an image every 5 seconds for stories; clips billed for 1.5
times the video length. Video clip APIs bill in 5 or 10 second units, so very short scenes cost more than
their length.

| Workflow | 15 s | 30 s | 60 s |
| --- | --- | --- | --- |
| **1. Explainer, free stack** (Pollinations or Ollama, Edge voice, Fluent illustrations, FFmpeg music, local render) | **$0** | **$0** | **$0** |
| 2. Explainer, premium (Claude storyboard, ElevenLabs voice and music) | ~$0.14 | ~$0.20 | ~$0.36 |
| 3a. Illustrated story, free (Pollinations images with watermark) | $0 | $0 | $0 |
| 3b. Illustrated story, premium (Claude, ElevenLabs, FLUX schnell images) | ~$0.15 | ~$0.23 | ~$0.38 |
| 3c. Illustrated story, premium images (GPT Image 2 medium) | ~$0.38 | ~$0.68 | ~$1.28 |
| 4a. Cinematic clips, Wan (720p) | ~$2.40 | ~$4.70 | ~$9.40 |
| 4b. Cinematic clips, Kling v3 Pro | ~$3.30 | ~$6.50 | ~$13 |
| 4c. Cinematic clips, Veo 3.1 | ~$4.60 to $9.10 | ~$9.20 to $18 | ~$18 to $36 |
| Open-source local clips (Wan 2.2 5B etc.) | electricity; needs a 12 to 24 GB GPU and several minutes per 5 s clip | | |

How the premium explainer adds up for 30 s: Claude ~$0.07 (about 1.5k tokens in, 3k out including thinking) +
ElevenLabs voice 660 characters × $0.08/1k ≈ $0.05 + ElevenLabs Music 0.5 min × $0.15 ≈ $0.08.
ElevenLabs subscriptions include a monthly character allowance, which can make the voice part cheaper.

## Time per video (measured on the development laptop)

RTX 4050 Laptop (6 GB), Windows 11, Node 24. 32-second 1080×1920 explainer with 7 scenes:

| Step | Time |
| --- | --- |
| Storyboard with Ollama llama3.1:8b | 50 to 72 s |
| Storyboard with Pollinations (when not rate-limited) | ~11 s |
| 7 voices (Edge) and 7 illustrations | ~10 s |
| Ambient music | ~3 s |
| Render 1080p (includes bundling after template changes) and loudness pass | ~2 min |
| Render 720p | ~1 min |
