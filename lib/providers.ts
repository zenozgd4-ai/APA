/**
 * Finds the service an AI key belongs to: a key among the server's variables, whatever its name,
 * or one that a visitor brings.
 * A key goes only to the service it was recognised for: one that fits none is never sent anywhere.
 */

export type Provider = {
  /** Shown next to the answer. */
  label: string;
  /** Where the service answers in the common "chat completions" format. Claude has its own. */
  url?: string;
  /** Models to try, in order. Without any, or when they fail, the service is asked for its list. */
  models: string[];
};

export type ActiveKey = { provider: Provider; key: string };

type Known = Provider & {
  /** How the service's keys start. */
  key?: RegExp;
  /** The service, in the name of a variable that holds one. */
  name: RegExp;
};

export const CLAUDE = "Claude";

/** With several keys, the first service in this list is used. */
const KNOWN: Known[] = [
  { label: "OpenAI", key: /^sk-(?:proj|svcacct)-/, name: /OPENAI/, url: "https://api.openai.com/v1", models: [] },
  { label: CLAUDE, key: /^sk-ant-api/, name: /ANTHROPIC|CLAUDE/, models: [] },
  { label: "Gemini", key: /^AIza/, name: /GEMINI|GOOGLE_GENERATIVE_AI|GOOGLE/, url: "https://generativelanguage.googleapis.com/v1beta/openai", models: [] },
  {
    label: "NVIDIA",
    key: /^nvapi-/,
    name: /NVIDIA/,
    url: "https://integrate.api.nvidia.com/v1",
    // Free models often stop answering for a while, so others stand by.
    models: [
      "nvidia/nemotron-3-ultra-550b-a55b",
      "thinkingmachines/inkling-2-mini",
      "nvidia/nemotron-3.5-lightning-30b-a3b",
    ],
  },
  { label: "OpenRouter", key: /^sk-or-/, name: /OPENROUTER|OPEN_ROUTER/, url: "https://openrouter.ai/api/v1", models: ["openrouter/free"] },
  { label: "Mistral", name: /MISTRAL/, url: "https://api.mistral.ai/v1", models: ["mistral-small-latest"] },
  { label: "Groq", key: /^gsk_/, name: /GROQ/, url: "https://api.groq.com/openai/v1", models: [] },
  { label: "DeepSeek", name: /DEEPSEEK/, url: "https://api.deepseek.com", models: ["deepseek-v4-flash"] },
  { label: "xAI", key: /^xai-/, name: /(?:^|_)XAI|GROK/, url: "https://api.x.ai/v1", models: [] },
  { label: "Perplexity", key: /^pplx-/, name: /PERPLEXITY/, url: "https://api.perplexity.ai", models: ["sonar"] },
  { label: "Cerebras", key: /^csk-/, name: /CEREBRAS/, url: "https://api.cerebras.ai/v1", models: [] },
  { label: "Together", name: /TOGETHER/, url: "https://api.together.xyz/v1", models: [] },
  { label: "Hugging Face", key: /^hf_/, name: /HUGGING_?FACE|^HF_/, url: "https://router.huggingface.co/v1", models: [] },
];

const KEY_WORDS = ["KEY", "APIKEY", "TOKEN", "SECRET", "CLE"];
const OTHER_WORDS = ["API", "AI", "MY", "LLM"];

/** MISTRAL_API_KEY holds a key for Mistral. MISTRAL_WEBHOOK_SECRET is something else. */
function namesKey(variable: string, service: RegExp): boolean {
  if (!service.test(variable)) return false;
  const words = variable.replace(service, "_").split(/[^A-Z]+/).filter(Boolean);
  return (
    words.some((word) => KEY_WORDS.includes(word)) &&
    words.every((word) => KEY_WORDS.includes(word) || OTHER_WORDS.includes(word))
  );
}

/** The services a visitor can pick for a key that its form does not give away. */
export const SERVICES = KNOWN.map(({ label }) => label).sort((a, b) => a.localeCompare(b, "en"));

export function cleanKey(value: string | undefined): string {
  return (value ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();
}

export function isKey(value: string): boolean {
  return /^[\x21-\x7e]{16,400}$/.test(value) && !value.includes("://");
}

/** The service a key belongs to, from the way it starts. */
export function recogniseKey(key: string): string | null {
  return isKey(key) ? (KNOWN.find((item) => item.key?.test(key))?.label ?? null) : null;
}

/**
 * The key a visitor sent with a run. Only the services listed here can be called with it: an
 * address of the visitor's choice would turn this server into a relay to any machine.
 */
export function visitorKey(sent: { key?: unknown; service?: unknown }): ActiveKey | null {
  const key = typeof sent.key === "string" ? cleanKey(sent.key) : "";
  if (!isKey(key)) return null;
  const label = recogniseKey(key) ?? sent.service;
  const provider = KNOWN.find((item) => item.label === label);
  return provider ? { provider, key } : null;
}

/** Any other service that speaks the common format: AI_API_KEY with AI_BASE_URL. */
function customKey(env: NodeJS.ProcessEnv): ActiveKey | null {
  const key = cleanKey(env.AI_API_KEY);
  const url = cleanKey(env.AI_BASE_URL).replace(/\/(?:chat\/completions\/?)?$/, "");
  if (!key || !url.startsWith("https://")) return null;
  try {
    return { provider: { label: new URL(url).hostname, url, models: [] }, key };
  } catch {
    return null;
  }
}

export function activeKey(env: NodeJS.ProcessEnv = process.env): ActiveKey | null {
  const custom = customKey(env);
  if (custom) return custom;

  const found = new Map<Known, string>();
  for (const [variable, raw] of Object.entries(env)) {
    const key = cleanKey(raw);
    if (!isKey(key)) continue;
    const name = variable.toUpperCase();
    // The key itself says more than its name: a variable can be reused for another service.
    const provider =
      KNOWN.find((item) => item.key?.test(key)) ??
      KNOWN.find((item) => namesKey(name, item.name));
    if (provider && !found.has(provider)) found.set(provider, key);
  }
  const provider = KNOWN.find((item) => found.has(item));
  return provider ? { provider, key: found.get(provider)! } : null;
}

type Listed = { id: string; created?: number };

/** The light models of a range: they answer fast and cost the least. */
const LIGHT = /\b(?:mini|ministral|small|flash|fast|lite|instant|nano|sonar|lightning)\b/i;
const NOT_FOR_TEXT =
  /embed|rerank|guard|moderation|safety|reward|audio|voice|tts|whisper|transcri|speech|realtime|live|image|vision|video|ocr|search|code|computer|base$/i;

/** The most recent light models in a service's own list. */
export function pickModels(listed: Listed[], count = 3): string[] {
  const usable = listed.filter(({ id }) => !NOT_FOR_TEXT.test(id));
  const light = usable.filter(({ id }) => LIGHT.test(id));
  const stable = light.filter(({ id }) => !/preview|exp\b|beta/i.test(id));
  const pool = [stable, light, usable].find((models) => models.length > 0) ?? [];
  return [...pool]
    .sort(
      (a, b) =>
        (b.created ?? 0) - (a.created ?? 0) || b.id.localeCompare(a.id, "en", { numeric: true }),
    )
    .slice(0, count)
    .map(({ id }) => id.replace(/^models\//, ""));
}
