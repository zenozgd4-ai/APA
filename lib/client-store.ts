import { defaultChain, renewStep } from "./engine/chain";
import { localizeSpec } from "./engine/localize";
import { createId, emptySpec } from "./engine/spec";
import type { ChainStep, Locale, PromptSpec, SourceDoc } from "./engine/types";
import { LIBRARY_KEY, loadLibrary, type SavedPrompt } from "./library";

const listeners = new Set<() => void>();

const SERVER_DRAFT = emptySpec("en");
const SERVER_LIBRARY: SavedPrompt[] = [];
const SERVER_CHAIN = defaultChain("en");
const DRAFT_KEY = "apa.studio.draft";
const CHAIN_KEY = "apa.chain.v1";

type SavedChains = Partial<Record<Locale, ChainStep[]>>;

let localeCache: Locale = "en";
let draftRaw: string | null = null;
let draftCache: PromptSpec = SERVER_DRAFT;
let draftUnsaved = false;
let libraryRaw: string | null = null;
let libraryCache: SavedPrompt[] = SERVER_LIBRARY;
let chainRaw: string | null = null;
let chainLocale: Locale | null = null;
let chainCache: ChainStep[] = SERVER_CHAIN;

/** A browser keeps a few megabytes for each site, which long documents can fill. */
function store(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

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
  // Read before the language changes: the draft may be in memory only.
  const draft = getDraftSnapshot(getLocaleSnapshot());
  const hasDraft = draftUnsaved || window.localStorage.getItem(DRAFT_KEY) !== null;
  store("apa.locale", locale);
  localeCache = locale;
  if (hasDraft) writeDraft(localizeSpec(draft, locale));
  emit();
}

export function getDraftSnapshot(locale: Locale): PromptSpec {
  const raw = window.localStorage.getItem(DRAFT_KEY);
  if (raw === draftRaw && (draftCache.locale === locale || draftUnsaved)) {
    // While the page changes language, it can still ask for the draft in the old one.
    if (draftCache.locale !== locale) draftCache = localizeSpec(draftCache, locale);
    return draftCache;
  }
  draftRaw = raw;
  draftUnsaved = false;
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
    draftCache = localizeSpec(parsed, locale);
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
  // Without room for it, the draft lives on until the page is closed.
  draftUnsaved = !store(DRAFT_KEY, raw);
  draftRaw = draftUnsaved ? window.localStorage.getItem(DRAFT_KEY) : raw;
  draftCache = spec;
  emit();
}

/**
 * Adds a source to the draft as it is now: reading a document can take a while. `kept` is false
 * when the browser had no room to save it.
 */
export function addSource(source: Omit<SourceDoc, "id">): { id: string; kept: boolean } {
  const spec = getDraftSnapshot(getLocaleSnapshot());
  const id = createId();
  const filled = spec.documents.filter((doc) => doc.title.trim() || doc.body.trim());
  writeDraft({
    ...spec,
    techniques: Array.from(new Set([...spec.techniques, "rag" as const])),
    documents: [...filled, { id, ...source }],
  });
  return { id, kept: !draftUnsaved };
}

/**
 * Puts the text read from a link in its source. Reading takes a while: whatever was written since
 * stays, in the rest of the draft and in the source itself.
 */
export function fillSource(read: SourceDoc, filled: Omit<SourceDoc, "id">) {
  const spec = getDraftSnapshot(getLocaleSnapshot());
  writeDraft({
    ...spec,
    documents: spec.documents.map((doc) =>
      doc.id === read.id && doc.body === read.body
        ? { ...doc, title: doc.title.trim() || filled.title, body: filled.body }
        : doc,
    ),
  });
}

/** Documents being read: a run started before the end would go without them. */
let reading = 0;

export async function whileReading(work: () => Promise<void>) {
  reading += 1;
  emit();
  try {
    await work();
  } finally {
    reading -= 1;
    emit();
  }
}

export function getReadingSnapshot(): boolean {
  return reading > 0;
}

export function getServerReading(): boolean {
  return false;
}

export function getLibrarySnapshot(): SavedPrompt[] {
  const raw = window.localStorage.getItem(LIBRARY_KEY);
  if (raw === libraryRaw) return libraryCache;
  libraryRaw = raw;
  libraryCache = loadLibrary();
  return libraryCache;
}

export function getServerLibrary(): SavedPrompt[] {
  return SERVER_LIBRARY;
}

/** Returns false, and changes nothing, when the browser has no room left. */
export function writeLibrary(items: SavedPrompt[]): boolean {
  if (!store(LIBRARY_KEY, JSON.stringify(items))) return false;
  libraryRaw = window.localStorage.getItem(LIBRARY_KEY);
  libraryCache = items;
  emit();
  return true;
}

function isChainStep(value: unknown): value is ChainStep {
  const step = value as ChainStep | null;
  return (
    typeof step?.id === "string" &&
    typeof step.title === "string" &&
    typeof step.instruction === "string"
  );
}

function readChains(raw: string | null): SavedChains {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as SavedChains | null;
    const saved: SavedChains = {};
    for (const locale of ["en", "fr"] as const) {
      const steps: unknown = parsed?.[locale];
      if (Array.isArray(steps) && steps.every(isChainStep))
        saved[locale] = steps.map((step) => renewStep(step, locale));
    }
    return saved;
  } catch {
    return {};
  }
}

/** The steps saved in this language, or the three starting ones. */
export function getChainSnapshot(locale: Locale): ChainStep[] {
  const raw = window.localStorage.getItem(CHAIN_KEY);
  if (raw === chainRaw && locale === chainLocale) return chainCache;
  chainRaw = raw;
  chainLocale = locale;
  chainCache = readChains(raw)[locale] ?? defaultChain(locale);
  return chainCache;
}

export function getServerChain(): ChainStep[] {
  return SERVER_CHAIN;
}

/** Saves the steps of one language; null goes back to the starting ones. */
export function writeChain(locale: Locale, steps: ChainStep[] | null) {
  const saved = readChains(window.localStorage.getItem(CHAIN_KEY));
  if (steps) saved[locale] = steps;
  else delete saved[locale];
  store(CHAIN_KEY, JSON.stringify(saved));
  emit();
}
