import type { Locale } from "./types";

export function tx(locale: Locale, en: string, fr: string): string {
  return locale === "fr" ? fr : en;
}
