/**
 * A visitor's own AI key. It stays in this browser, apart from the drafts and the library, so
 * that an export never holds it. It leaves with each run, to call the service it belongs to.
 */

export type OwnKey = { key: string; service: string };

const STORE = "apa.key.v1";

const listeners = new Set<() => void>();
let raw: string | null = null;
let cache: OwnKey | null = null;

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeOwnKey(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function getOwnKey(): OwnKey | null {
  const stored = window.sessionStorage.getItem(STORE) ?? window.localStorage.getItem(STORE);
  if (stored === raw) return cache;
  raw = stored;
  cache = null;
  try {
    const parsed = JSON.parse(stored ?? "null") as Partial<OwnKey> | null;
    if (typeof parsed?.key === "string" && typeof parsed.service === "string") {
      cache = { key: parsed.key, service: parsed.service };
    }
  } catch {
    // Not something this page wrote.
  }
  return cache;
}

export function getServerOwnKey(): OwnKey | null {
  return null;
}

/** Without `remember`, the key is gone once the tab is closed. */
export function saveOwnKey(own: OwnKey, remember: boolean) {
  window.sessionStorage.removeItem(STORE);
  window.localStorage.removeItem(STORE);
  (remember ? window.localStorage : window.sessionStorage).setItem(STORE, JSON.stringify(own));
  emit();
}

export function forgetOwnKey() {
  window.sessionStorage.removeItem(STORE);
  window.localStorage.removeItem(STORE);
  emit();
}
