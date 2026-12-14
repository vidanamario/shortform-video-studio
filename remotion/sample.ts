import type { Project } from './types.ts';

// Default props for Remotion Studio (npm run remotion:studio).
export const sampleProject: Project = {
  "id": "000000000000",
  "title": "Sample",
  "createdAt": "2026-12-14T00:00:00.000Z",
  "updatedAt": "2026-12-14T00:00:00.000Z",
  "settings": {
    "format": "explainer",
    "aspect": "9:16",
    "targetDuration": 10,
    "style": "pulse",
    "imageStyle": "flat-vector",
    "language": "en-US",
    "voice": "en-US-AndrewNeural",
    "captions": "karaoke",
    "brand": "Shortform Studio",
    "music": {
      "volume": 0.18
    },
    "seed": 1,
    "providers": {
      "llm": "pollinations",
      "tts": "edge",
      "image": "pollinations",
      "video": "fal"
    }
  },
  "brief": {},
  "scenes": [
    {
      "id": "s1",
      "description": "Hook",
      "narration": "Three things changed in your city this week.",
      "layout": "headline",
      "headline": "Three things *changed* this week",
      "camera": "zoom-in",
      "sfx": "none",
      "transition": "fade",
      "duration": 3
    },
    {
      "id": "s2",
      "description": "Stat",
      "narration": "Bus fares drop by twenty five percent.",
      "layout": "stat",
      "label": "Bus fares",
      "value": "-25 %",
      "camera": "zoom-out",
      "sfx": "pop",
      "transition": "slide",
      "duration": 3
    },
    {
      "id": "s3",
      "description": "Dates",
      "narration": "From Monday to Thursday.",
      "layout": "calendar",
      "items": [
        "MON 14",
        "THU 17"
      ],
      "camera": "static",
      "sfx": "none",
      "transition": "fade",
      "duration": 3
    }
  ],
  "renders": []
};
