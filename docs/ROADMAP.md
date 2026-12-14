# Roadmap

Ordered by value for the default workflow.

## Next

1. **Live-test the paid adapters** (Claude, ElevenLabs voice and music, fal.ai images and clips) with real keys
   and small budgets; mark them verified in the app.
2. **Better free storyboard writer**: structured outputs (JSON schema) for Ollama, and a recommended stronger
   local model; optional Pollinations API key for a reliable free tier.
3. **More motion-graphics templates** from the reference: map with pins, comparison bars, before/after
   temperature cards, cover frame with sticker, intro/outro with brand motif.
4. **Cover image export** (thumbnail PNG from a chosen frame with the headline).
5. **Batch mode**: a CSV or JSON of briefs in, a folder of videos out; a CLI for scheduled runs.

## Later

- Local voices: Kokoro (Apache-2.0) and Chatterbox (MIT) through a small Python sidecar.
- Upload your own voice-over and align captions with faster-whisper.
- Brand kits: logo image, fonts, colors and caption styles saved per channel.
- Undo and redo in the editor; keyboard shortcuts on the timeline.
- Character reference images for consistent AI imagery (Gemini or GPT Image reference inputs, FLUX Kontext).
- Lip-synced presenter scenes (LatentSync, MuseTalk) for channels that use an avatar.
- Direct publishing to TikTok, Instagram and YouTube (needs each platform's app review).
- HyperFrames as an alternative renderer for teams that cannot use the Remotion License.
- Cost meter: track and cap spend per project for paid providers.
- Multi-user hosting: auth, a persistent job queue and object storage instead of local folders.
