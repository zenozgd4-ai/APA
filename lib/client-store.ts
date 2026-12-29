import { localizeSampleSpec } from "./engine/samples";
import { emptySpec } from "./engine/spec";
import type { Locale, PromptSpec } from "./engine/types";
import { loadLibrary, saveLibrary, type SavedPrompt } from "./library";

const listeners = new Set<() => void>();

const SERVER_DRAFT = emptySpec("en");
const SERVER_LIBRARY: SavedPrompt[] = [];

let localeCache: Locale = "en";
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
  localeCache = stored === "fr" ? "fr" : "en";
  return localeCache;
}

export function getServerLocale(): Locale {
  return "en";
}

export function writeLocale(locale: Locale) {
  window.localStorage.setItem("apa.locale", locale);
  localeCache = locale;
  const raw = window.localStorage.getItem("apa.studio.draft");
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as PromptSpec;
      const next =
        parsed.locale === "en" || parsed.locale === "fr"
          ? parsed.locale === locale
            ? { ...parsed, locale }
            : (localizeSampleSpec(parsed, locale) ?? {
                ...parsed,
                locale,
                constraints: emptySpec(locale).constraints,
                jsonSchema: emptySpec(locale).jsonSchema,
              })
          : emptySpec(locale);
      const serialized = JSON.stringify(next);
      window.localStorage.setItem("apa.studio.draft", serialized);
      draftRaw = serialized;
      draftCache = next;
    } catch {
      const next = emptySpec(locale);
      const serialized = JSON.stringify(next);
      window.localStorage.setItem("apa.studio.draft", serialized);
      draftRaw = serialized;
      draftCache = next;
    }
  }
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
    const parsed = JSON.parse(raw) as PromptSpec;
    if (parsed.locale !== "en" && parsed.locale !== "fr") {
      draftCache = emptySpec(locale);
      return draftCache;
    }
    const defaults = emptySpec(locale);
    draftCache = {
      ...parsed,
      locale,
      constraints:
        parsed.locale === locale ? parsed.constraints : defaults.constraints,
      jsonSchema:
        parsed.locale === locale ? parsed.jsonSchema : defaults.jsonSchema,
    };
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
