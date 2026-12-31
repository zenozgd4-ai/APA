import type { Locale } from "./types";
import { amountOf, MONEY, NUMBER, showAmount, type WrongSum } from "./amounts";

/** One amount, with its currency, and nothing that makes it a range, a rate, or a product. */
const PRICED = new RegExp(`(?:[€$£]\\s?\\d|\\d\\s?${MONEY}(?!\\p{L}))`, "iu");
const AMOUNT = new RegExp(NUMBER, "giu");
const ONLY_AMOUNT = new RegExp(`^[~≈]?\\s?(${NUMBER})$`, "iu");
const NOT_ONE_AMOUNT =
  /\d\s*(?:€|\$|eur\w*)?\s*(?:-|–|—|à|to|et|and|ou|or)\s*[€$£]?\s?\d|[×*]|\d\s?x\s?\d|\/|%|(?<!\p{L})(?:par|per|each|chacun\w*|chaque|every|jusqu'à|up to|max\w*|moins de|under)(?!\p{L})/iu;
const TOTAL = /^(?:=\s*)?(?:(?:sous|sub)[- ]?)?totale?(?!\p{L})/iu;
const PART_TOTAL = /^(?:sous|sub)[- ]?total/i;
/** A total that is not the plain addition of what is above it. */
const OTHER_TOTAL =
  /(?<!\p{L})(?:annuel\w*|annual\w*|an|ans|year\w*|ttc|tva|tax\w*|taxes|vat|hors|ht|restant\w*|left|remaining|disponible\w*|available|moyen\w*|average|sur \d|for \d|over \d)(?!\p{L})/iu;
/** Money that comes in, or comes off: it is not added to the others. */
const NOT_ADDED =
  /(?<!\p{L})(?:revenus?|salaires?|recettes?|ventes?|income|salary|revenues?|sales|reste|solde|balance|left|remises?|réductions?|discounts?|déduction\w*|acomptes?|aides?|subventions?|grants?|cumul\w*|budget|total\w*|tva|vat|optionnel\w*|optional|option|dont|including|incl\w*)(?!\p{L})/iu;
const LIST_ITEM = /^(\s*)(?:[-*•+]|\d{1,2}[.)])\s+(.+)$/;
/** "About 1,000": rounded amounts may miss their total by a little. */
const ABOUT = /[~≈]|(?<!\p{L})(?:environ|about|around|roughly|approx\w*)(?!\p{L})/iu;

/**
 * Totals under a table or a list. Only the plain case is judged: one amount per line, one list
 * above the total. A false alarm on a right total would be worse than a silence.
 */
export function wrongTotals(text: string, locale: Locale): WrongSum[] {
  const lines = text.replace(/\*\*|__|`|\\/g, "").split("\n");
  return [...tableTotals(lines, locale), ...listTotals(lines, locale)];
}

function tableTotals(lines: string[], locale: Locale): WrongSum[] {
  const found: WrongSum[] = [];
  for (let at = 0; at < lines.length; at++) {
    if (!/^\s*\|/.test(lines[at]!)) continue;
    const start = at;
    while (at < lines.length && /^\s*\|/.test(lines[at]!)) at++;
    const rows = lines.slice(start, at).map(cells);
    const rule = rows.findIndex((row) => row.length > 0 && row.every((cell) => /^:?-+:?$/.test(cell)));
    if (rule === -1) continue;
    const head = rows[rule - 1] ?? [];
    const body = rows.slice(rule + 1);
    const last = body.findIndex((row) => TOTAL.test(row[0] ?? ""));
    if (last < 2 || PART_TOTAL.test(body[last]![0]!) || OTHER_TOTAL.test(body[last]![0]!)) continue;
    const above = body.slice(0, last);
    if (above.some((row) => NOT_ADDED.test(row[0] ?? ""))) continue;
    for (let column = 1; column < body[last]!.length; column++) {
      if (NOT_ADDED.test(head[column] ?? "") || OTHER_TOTAL.test(head[column] ?? "")) continue;
      const parts = above.map((row) => (row[column] ?? "").match(ONLY_AMOUNT)?.[1]);
      const total = (body[last]![column] ?? "").match(ONLY_AMOUNT)?.[1];
      if (!total || total.includes("%") || !parts.every((part) => part && !part.includes("%"))) continue;
      const about = [...above, body[last]!].some((row) => ABOUT.test(row[column] ?? ""));
      const wrong = compare(parts as string[], total, about, locale);
      if (wrong) found.push(wrong);
    }
  }
  return found;
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());
}

function listTotals(lines: string[], locale: Locale): WrongSum[] {
  const found: WrongSum[] = [];
  /** Lists of amounts that no total has closed yet. */
  let open = 0;
  let items: string[] = [];
  let indent = -1;
  const close = () => {
    if (items.some((item) => PRICED.test(item))) open++;
    items = [];
    indent = -1;
  };
  for (const line of lines) {
    if (!line.trim()) continue;
    const [, space, content] = line.match(LIST_ITEM) ?? [];
    const words = (content ?? line).trim();
    if (TOTAL.test(words)) {
      const alone = open === 0 || PART_TOTAL.test(words);
      if (alone && !OTHER_TOTAL.test(words)) {
        const wrong = listTotal(items, words, locale);
        if (wrong) found.push(wrong);
      }
      close();
      continue;
    }
    if (content === undefined) {
      // An indented line goes on with the item above it.
      if (!/^\s{2,}/.test(line)) close();
      continue;
    }
    if (indent === -1) indent = space!.length;
    if (space!.length > indent) {
      // A detail with its own price: which of the two counts is not clear.
      if (PRICED.test(content)) items.push("?");
      continue;
    }
    if (space!.length < indent) {
      close();
      indent = space!.length;
    }
    items.push(content);
  }
  return found;
}

function listTotal(items: string[], words: string, locale: Locale): WrongSum | null {
  if (items.length < 2) return null;
  const parts = items.map(onlyAmount);
  const total = onlyAmount(words);
  if (!total || !parts.every((part) => part !== null)) return null;
  if (items.some((item) => NOT_ADDED.test(item))) return null;
  return compare(parts as string[], total, [...items, words].some((item) => ABOUT.test(item)), locale);
}

/** The amount of a line that holds just one. */
function onlyAmount(line: string): string | null {
  if (!PRICED.test(line) || NOT_ONE_AMOUNT.test(line)) return null;
  const priced = [...line.matchAll(AMOUNT)].map(([part]) => part).filter((part) => PRICED.test(part));
  return priced.length === 1 ? priced[0]! : null;
}

function compare(parts: string[], total: string, about: boolean, locale: Locale): WrongSum | null {
  const right = parts.reduce((sum, part) => sum + amountOf(part), 0);
  const written = amountOf(total);
  if (!Number.isFinite(right + written) || right === 0 || written === 0) return null;
  const margin = about ? 0.05 * right : 0.011 * parts.length;
  if (Math.abs(right - written) <= margin) return null;
  return {
    sum: parts.map((part) => part.trim()).join(" + "),
    right: showAmount(right, locale),
    written: showAmount(written, locale),
    gap: showAmount(Math.abs(right - written), locale),
    over: right > written,
  };
}
