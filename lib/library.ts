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

const KEY = "apa.library.v1";

export function loadLibrary(): SavedPrompt[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedPrompt[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLibrary(items: SavedPrompt[]): void {
  window.localStorage.setItem(KEY, JSON.stringify(items));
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
