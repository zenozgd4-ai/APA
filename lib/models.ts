import { mockRun } from "./engine/mock";
import type { PromptSpec, RunResult } from "./engine/types";

const MAX_PROMPT = 16_000;

/** The AI service was called and gave no usable answer. */
export class ProviderError extends Error {}

function liveProvider(): { name: string; key: string } | null {
  if (process.env.OPENAI_API_KEY) {
    return { name: "openai", key: process.env.OPENAI_API_KEY };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return { name: "anthropic", key: process.env.ANTHROPIC_API_KEY };
  }
  if (process.env.GEMINI_API_KEY) {
    return { name: "gemini", key: process.env.GEMINI_API_KEY };
  }
  return null;
}

export function modelStatus(): { live: boolean; provider: string | null } {
  const provider = liveProvider();
  return { live: Boolean(provider), provider: provider?.name ?? null };
}

export async function runPrompt(spec: PromptSpec, assembled: string): Promise<RunResult> {
  const prompt = assembled.slice(0, MAX_PROMPT);
  const provider = liveProvider();
  if (!provider) {
    return { mode: "sample", provider: null, text: mockRun(spec, prompt) };
  }

  try {
    const text =
      provider.name === "openai"
        ? await callOpenAI(provider.key, prompt)
        : provider.name === "anthropic"
          ? await callAnthropic(provider.key, prompt)
          : await callGemini(provider.key, prompt);
    return { mode: "live", provider: provider.name, text };
  } catch (cause) {
    // Status only: a provider's own message can repeat part of the key.
    console.error("Live run failed:", cause instanceof Error ? cause.message : "unknown");
    throw new ProviderError(provider.name);
  }
}

async function callOpenAI(key: string, prompt: string): Promise<string> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.3,
      max_tokens: 1200,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!response.ok) throw new Error(`openai failed: ${response.status}`);
  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("empty openai");
  return text;
}

async function callAnthropic(key: string, prompt: string): Promise<string> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-haiku-5-5",
      // This model thinks before it answers, and that counts towards the limit.
      max_tokens: 4000,
      output_config: { effort: "medium" },
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!response.ok) throw new Error(`anthropic failed: ${response.status}`);
  const data = (await response.json()) as {
    content?: { type?: string; text?: string }[];
    stop_reason?: string;
  };
  if (data.stop_reason === "refusal") throw new Error("anthropic refused");
  const text = data.content
    ?.filter((part) => part.type === "text")
    .map((part) => part.text ?? "")
    .join("")
    .trim();
  if (!text) throw new Error("empty anthropic");
  return text;
}

async function callGemini(key: string, prompt: string): Promise<string> {
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 1200 },
      }),
    },
  );
  if (!response.ok) throw new Error(`gemini failed: ${response.status}`);
  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) throw new Error("empty gemini");
  return text;
}
