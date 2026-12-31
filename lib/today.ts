import { tx } from "./engine/text";
import type { Locale } from "./engine/types";

/**
 * Today's date, where the visitor is. A model only knows the dates of the texts it learned from,
 * and takes one of those years for the current one. The day comes from the server's clock, since a
 * device can be set wrong. Given as a bare line, it ended up in plans as their deadline or start.
 */
export function todayLine(locale: Locale, zone: unknown): string {
  const date = new Intl.DateTimeFormat(tx(locale, "en-US", "fr-FR"), {
    dateStyle: "full",
    timeZone: isZone(zone) ? zone : "UTC",
  }).format(new Date());
  return tx(
    locale,
    `For information, today is ${date}. This date is not part of the request: mention it only if the question is about a date or a length of time.`,
    `Pour information, nous sommes le ${date}. Cette date ne fait pas partie de la demande : n'en parlez que si la question porte sur une date ou une durée.`,
  );
}

function isZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !zone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
