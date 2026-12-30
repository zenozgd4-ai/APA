import { tx } from "./engine/text";
import type { Locale } from "./engine/types";

/**
 * Today's date, where the visitor is. A model only knows the dates of the texts it learned from,
 * and takes one of those years for the current one. The day comes from the server's clock, since a
 * device can be set wrong.
 */
export function todayLine(locale: Locale, zone: unknown): string {
  const date = new Intl.DateTimeFormat(tx(locale, "en-US", "fr-FR"), {
    dateStyle: "full",
    timeZone: isZone(zone) ? zone : "UTC",
  }).format(new Date());
  return tx(
    locale,
    `Today's date: ${date}. Use it only if the task depends on it.`,
    `Date du jour : ${date}. Ne vous en servez que si la tâche en dépend.`,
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
