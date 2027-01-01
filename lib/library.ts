import type { PromptSpec } from "./engine/types";

export type PromptVersion = {
  id: string;
  createdAt: string;
  spec: PromptSpec;
  assembled: string;
  score: number;
};

export type SavedPrompt = {
  id: string;
  name: string;
  updatedAt: string;
  versions: PromptVersion[];
};

export const LIBRARY_KEY = "apa.library.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** The shape the library page and restore actually rely on. */
function isSpec(value: unknown): value is PromptSpec {
  if (!isRecord(value)) return false;
  return (
    (value.locale === "en" || value.locale === "fr") &&
    typeof value.task === "string" &&
    typeof value.role === "string" &&
    isStringArray(value.techniques) &&
    Array.isArray(value.examples) &&
    value.examples.every(
      (example) =>
        isRecord(example) &&
        typeof example.input === "string" &&
        typeof example.output === "string",
    ) &&
    Array.isArray(value.documents) &&
    value.documents.every(
      (doc) =>
        isRecord(doc) && typeof doc.title === "string" && typeof doc.body === "string",
    ) &&
    isStringArray(value.constraints) &&
    typeof value.outputFormat === "string" &&
    typeof value.jsonSchema === "string" &&
    typeof value.totBranches === "number" &&
    typeof value.consistencyRuns === "number"
  );
}

function isVersion(value: unknown): value is PromptVersion {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.createdAt === "string" &&
    isSpec(value.spec) &&
    typeof value.assembled === "string" &&
    typeof value.score === "number"
  );
}

function isSavedPrompt(value: unknown): value is SavedPrompt {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.updatedAt === "string" &&
    Array.isArray(value.versions) &&
    value.versions.every(isVersion)
  );
}

/**
 * A whole library file, or null when any entry is malformed. Importing
 * `[{"id":1}]` used to be saved as-is, crash the library page, and stay
 * broken after every reload because the bad data persisted.
 */
export function parseLibrary(value: unknown): SavedPrompt[] | null {
  if (!Array.isArray(value) || !value.every(isSavedPrompt)) return null;
  return value;
}

export function loadLibrary(): SavedPrompt[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LIBRARY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    const library = parseLibrary(parsed);
    if (library) return library;
    // Heal storage poisoned by an earlier bad import: keep the entries
    // that are sound, drop the rest, and write the clean library back so
    // the page works again instead of crashing on every reload.
    const kept = Array.isArray(parsed) ? parsed.filter(isSavedPrompt) : [];
    try {
      window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(kept));
    } catch {
      // Storage full or blocked: the filtered list still renders.
    }
    return kept;
  } catch {
    return [];
  }
}

export function upsertPrompt(
  items: SavedPrompt[],
  name: string,
  version: PromptVersion,
  existingId?: string,
): SavedPrompt[] {
  const now = version.createdAt;
  if (existingId) {
    return items.map((item) =>
      item.id === existingId
        ? {
            ...item,
            name: name.trim() || item.name,
            updatedAt: now,
            versions: [version, ...item.versions].slice(0, 20),
          }
        : item,
    );
  }
  const created: SavedPrompt = {
    id: version.id,
    name: name.trim() || (version.spec.locale === "fr" ? "Sans titre" : "Untitled"),
    updatedAt: now,
    versions: [version],
  };
  return [created, ...items];
}
