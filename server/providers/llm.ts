import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.ts';
import { call, type LLMProvider } from './types.ts';

// One adapter covers every OpenAI-compatible chat endpoint: Pollinations, Ollama, OpenAI,
// OpenRouter, Groq, Gemini's compatibility endpoint, LM Studio, OmniRoute...
function openAICompatible(o: {
  id: string; name: string; cost: LLMProvider['cost']; verified: boolean; note?: string;
  url: () => string; key: () => string; model: () => string; needsKey: boolean; jsonMode: boolean;
}): LLMProvider {
  return {
    kind: 'llm', id: o.id, name: o.name, cost: o.cost, verified: o.verified, note: o.note,
    async unavailable() {
      if (o.needsKey && !o.key()) return 'Add the API key in Setup.';
      if (!o.model()) return 'Add a model name in Setup.';
      if (o.id === 'ollama') {
        try { await fetch(o.url().replace(/\/v1\/chat\/completions$/, '/api/tags'), { signal: AbortSignal.timeout(1500) }); }
        catch { return 'Ollama is not installed or not running. Open Setup to install it (free).'; }
      }
      return null;
    },
    async complete(system, user) {
      const res = await call(o.name, o.url(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(o.key() ? { Authorization: `Bearer ${o.key()}` } : {}) },
        body: JSON.stringify({
          model: o.model(), temperature: 0.7,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          ...(o.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
      }, 240_000);
      const data = await res.json() as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new Error(`${o.name} returned an empty answer.`);
      return text;
    },
  };
}

const e = config.env;

export const ollamaLLM = openAICompatible({
  id: 'ollama', name: 'Ollama (local)', cost: 'local', verified: true, note: 'Runs on your machine. Free and private.',
  url: () => `${e('OLLAMA_BASE_URL', 'http://localhost:11434/v1')}/chat/completions`, key: () => '', model: () => e('OLLAMA_MODEL', 'llama3.1:8b'),
  needsKey: false, jsonMode: true,
});

// Keyless: one reply every 45 seconds per network. A Pollinations account key lifts that and unlocks gen.pollinations.ai.
export const pollinationsKeyed = openAICompatible({
  id: 'pollinations', name: 'Pollinations (free)', cost: 'free', verified: true,
  url: () => 'https://gen.pollinations.ai/v1/chat/completions', key: () => e('POLLINATIONS_API_KEY'),
  model: () => e('POLLINATIONS_MODEL', 'openai'), needsKey: true, jsonMode: false,
});
export const pollinationsKeyless = openAICompatible({
  id: 'pollinations', name: 'Pollinations (free)', cost: 'free', verified: true,
  url: () => 'https://text.pollinations.ai/openai', key: () => '', model: () => 'openai', needsKey: false, jsonMode: false,
});

// Google's free tier, with a key anyone with a Google account can make. The -latest alias follows Google's
// current Flash model, so the name does not go stale.
export const geminiLLM = openAICompatible({
  id: 'gemini', name: 'Google Gemini (free tier)', cost: 'free', verified: false,
  note: 'Free with a Google account: make a key at aistudio.google.com/apikey and paste it in Setup.',
  url: () => 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key: () => e('GEMINI_API_KEY'),
  model: () => e('GEMINI_MODEL', 'gemini-flash-latest'), needsKey: true, jsonMode: false,
});

// The default writer. Pollinations sometimes renames its free models or refuses long requests without a key (users
// saw `400 Invalid model or alias`), so it tries every free writer that is set up, in this order. The first error is shown.
export const pollinationsLLM: LLMProvider = {
  ...pollinationsKeyless,
  name: 'Free writer (automatic)',
  note: 'Tries Pollinations, then your free Gemini or Pollinations key, then Ollama: whichever works. Set them up in Setup.',
  async complete(system, user) {
    const chain = [
      ...(e('POLLINATIONS_API_KEY') ? [pollinationsKeyed] : []),
      ...(e('GEMINI_API_KEY') ? [geminiLLM] : []),
      pollinationsKeyless,
    ];
    if (!(await ollamaLLM.unavailable())) chain.push(ollamaLLM);
    let first: unknown;
    for (const p of chain) {
      try { return await p.complete(system, user); } catch (err) { first ??= err; }
    }
    throw first;
  },
};

export const openaiLLM = openAICompatible({
  id: 'openai', name: 'OpenAI-compatible API', cost: 'paid', verified: false,
  note: 'Any OpenAI-compatible endpoint: OpenAI, OpenRouter, Groq, Gemini, LM Studio. Set OPENAI_BASE_URL.',
  url: () => `${e('OPENAI_BASE_URL', 'https://api.openai.com/v1')}/chat/completions`, key: () => e('OPENAI_API_KEY'), model: () => e('OPENAI_MODEL'),
  needsKey: true, jsonMode: true,
});

function hasAnthropicCredentials(): boolean {
  if (e('ANTHROPIC_API_KEY') || e('ANTHROPIC_AUTH_TOKEN')) return true;
  // `ant auth login` stores a profile the SDK reads automatically.
  return fs.existsSync(path.join(os.homedir(), '.config', 'anthropic'));
}

export const anthropicLLM: LLMProvider = {
  kind: 'llm', id: 'anthropic', name: 'Claude (Anthropic)', cost: 'paid', verified: false,
  note: 'Best storyboards. Uses ANTHROPIC_MODEL (default claude-opus-5-5).',
  async unavailable() {
    return hasAnthropicCredentials() ? null : 'Add your Claude API key in Setup, or run "ant auth login".';
  },
  async complete(system, user) {
    const client = new Anthropic();
    try {
      const response = await client.beta.messages.create({
        model: e('ANTHROPIC_MODEL', 'claude-opus-5-5'),
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default', // if the model declines, the API retries on a suitable fallback model
        system,
        messages: [{ role: 'user', content: user }],
      });
      if (response.stop_reason === 'refusal') throw new Error('Claude declined this request. Rephrase the brief and try again.');
      const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
      if (!text) throw new Error('Claude returned an empty answer.');
      return text;
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) throw new Error('Claude rejected the credentials. Run "ant auth login" or check ANTHROPIC_API_KEY.');
      if (err instanceof Anthropic.RateLimitError) throw new Error('Claude rate limit reached. Wait a minute and try again.');
      if (err instanceof Anthropic.APIError) throw new Error(`Claude API error ${err.status}: ${err.message}`);
      throw err;
    }
  },
};
