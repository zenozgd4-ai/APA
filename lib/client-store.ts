import { emptySpec } from "./engine/spec";
import type { Locale, PromptSpec } from "./engine/types";
import { loadLibrary, saveLibrary, type SavedPrompt } from "./library";

const listeners = new Set<() => void>();

const SERVER_DRAFT = emptySpec("ar");
const SERVER_LIBRARY: SavedPrompt[] = [];

let localeCache: Locale = "ar";
let draftRaw: string | null = null;
let draftCache: PromptSpec = SERVER_DRAFT;
let libraryRaw: string | null = null;
let libraryCache: SavedPrompt[] = SERVER_LIBRARY;

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeClientStore(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function getLocaleSnapshot(): Locale {
  const stored = window.localStorage.getItem("apa.locale");
  localeCache = stored === "en" ? "en" : "ar";
  return localeCache;
}

export function getServerLocale(): Locale {
  return "ar";
}

export function writeLocale(locale: Locale) {
  window.localStorage.setItem("apa.locale", locale);
  localeCache = locale;
  emit();
}

export function getDraftSnapshot(locale: Locale): PromptSpec {
  const raw = window.localStorage.getItem("apa.studio.draft");
  if (raw === draftRaw && draftCache.locale === locale) {
    return draftCache;
  }
  draftRaw = raw;
  if (!raw) {
    draftCache = emptySpec(locale);
    return draftCache;
  }
  try {
    draftCache = { ...(JSON.parse(raw) as PromptSpec), locale };
  } catch {
    draftCache = emptySpec(locale);
  }
  return draftCache;
}

export function getServerDraft(): PromptSpec {
  return SERVER_DRAFT;
}

export function writeDraft(spec: PromptSpec) {
  const raw = JSON.stringify(spec);
  window.localStorage.setItem("apa.studio.draft", raw);
  draftRaw = raw;
  draftCache = spec;
  emit();
}

export function getLibrarySnapshot(): SavedPrompt[] {
  const raw = window.localStorage.getItem("apa.library.v1");
  if (raw === libraryRaw) return libraryCache;
  libraryRaw = raw;
  libraryCache = loadLibrary();
  return libraryCache;
}

export function getServerLibrary(): SavedPrompt[] {
  return SERVER_LIBRARY;
}

export function writeLibrary(items: SavedPrompt[]) {
  saveLibrary(items);
  libraryRaw = window.localStorage.getItem("apa.library.v1");
  libraryCache = items;
  emit();
}
