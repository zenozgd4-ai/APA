import type { Locale } from "./types";
import { tx } from "./text";

/** A sum written out in an answer, "1000 + 1500 = 2300", whose total is not the right one. */
export type WrongSum = {
  sum: string;
  right: string;
  written: string;
  gap: string;
  /** The amounts make more than the total that was written. */
  over: boolean;
};

const MONEY = "(?:€|\\$|£|%|eur(?:os?)?|usd|dollars?|dirhams?|dhs?|mad)";
const NUMBER = `(?:[€$£]\\s?)?\\d(?:[\\d.,]|[ \\u00a0\\u202f](?=\\d{3}(?!\\d))){0,20}(?:\\s?${MONEY}(?!\\p{L}))?`;
/** The total, right after the "=" sign. */
const TOTAL = new RegExp(`^\\s*(${NUMBER})`, "iu");
/** The last amount before that sign, with the few words in brackets that name it. */
const LAST_AMOUNT = new RegExp(`(?<![\\d.,])(${NUMBER})\\s?(?:\\([^()]{1,60}\\))?\\s*$`, "iu");
const LAST_SIGN = /(?:(\+)|\s([-–−])(?=\s))\s*$/;
/** An amount and its name are shorter than this: a long line is read piece by piece. */
const REACH = 110;
const MAX_TERMS = 40;
const MAX_SHOWN = 5;

/**
 * Models write a total with assurance and get it wrong: seven amounts that make 9,000 were given
 * as 8,000. An addition is checked here, not by asking the model again.
 */
export function wrongSums(text: string, locale: Locale): WrongSum[] {
  const found = new Map<string, WrongSum>();
  for (const line of text.replace(/\*\*|__|`|\\/g, "").split("\n")) {
    for (let at = line.indexOf("="); at !== -1; at = line.indexOf("=", at + 1)) {
      const wrong = wrongSumAt(line, at, locale);
      if (wrong) found.set(`${wrong.sum}=${wrong.written}`, wrong);
      if (found.size === MAX_SHOWN) return [...found.values()];
    }
  }
  return [...found.values()];
}

function wrongSumAt(line: string, equals: number, locale: Locale): WrongSum | null {
  const total = line.slice(equals + 1, equals + 1 + REACH).match(TOTAL);
  if (!total) return null;
  const after = line.slice(equals + 1 + total[0].length).trimStart();
  // Followed by another sign, it is part of a longer calculation or of a range.
  if (/^(?:[-–−+×*/÷^]|x\s?\d)/u.test(after)) return null;

  const terms: { text: string; minus: boolean }[] = [];
  let start = equals;
  let minus = false;
  while (terms.length < MAX_TERMS) {
    const amount = line.slice(Math.max(0, start - REACH), start).match(LAST_AMOUNT);
    if (!amount) return null;
    start -= amount[0].length;
    terms.unshift({ text: amount[1], minus: false });
    const sign = line.slice(Math.max(0, start - 6), start).match(LAST_SIGN);
    // At the start of a line, a dash opens an item of a list.
    if (!sign || !line.slice(0, start - sign[0].length).trim()) break;
    minus = !sign[1];
    terms[0].minus = minus;
    start -= sign[0].length;
  }
  const before = line.slice(0, start).trimEnd();
  if (terms.length < 2 || /[-–−×x*/÷(^~≈\d]$/u.test(before.replace(/^\s*[-*•]$/, ""))) return null;
  if (/[~≈]/.test(line.slice(start, equals + 6))) return null;
  const percents = [...terms.map((term) => term.text), total[1]].map((part) => part.includes("%"));
  if (new Set(percents).size > 1) return null;

  const add = (read: (part: string) => number) =>
    terms.reduce((sum, term) => sum + (term.minus ? -1 : 1) * read(term.text), 0);
  const cents = /[.,]\d{1,2}(?!\d)/.test(line.slice(start, equals + 1 + total[0].length));
  const margin = cents ? 0.011 * terms.length : 0.001;
  const holds = (read: (part: string) => number) => Math.abs(add(read) - read(total[1])) <= margin;
  // "0.125 + 12.5 = 12.625": the point can also be a decimal one.
  if (holds(amountOf) || holds((part) => amountOf(part, true))) return null;
  const right = add(amountOf);
  if (!Number.isFinite(right)) return null;
  return {
    sum: line.slice(start, equals).trim().replace(/\s+/g, " "),
    right: show(right, locale),
    written: show(amountOf(total[1]), locale),
    gap: show(Math.abs(right - amountOf(total[1])), locale),
    over: right > amountOf(total[1]),
  };
}

/**
 * Asks a model to correct its own answer, with the right totals given. The gap is given too: a
 * small model asked to "lower some amounts" moved them around and reached the same wrong total.
 */
export function correctionPrompt(prompt: string, answer: string, sums: WrongSum[], locale: Locale) {
  const list = sums
    .map(({ sum, right, written, gap, over }) =>
      over
        ? tx(
            locale,
            `- ${sum} makes ${right}, not ${written}: ${gap} too much. If ${written} is the most that can be spent, take ${gap} off a single amount, one that is large enough, and leave the others as they are. If not, write ${right}.`,
            `- ${sum} font ${right}, et non ${written} : ${gap} de trop. Si ${written} est le maximum à dépenser, enlevez ${gap} à un seul montant, assez grand pour cela, et laissez les autres tels quels. Sinon, écrivez ${right}.`,
          )
        : tx(
            locale,
            `- ${sum} makes ${right}, not ${written}: write ${right}. ${gap} is left over; correct what the answer says about it.`,
            `- ${sum} font ${right}, et non ${written} : écrivez ${right}. Il reste ${gap} ; corrigez ce que la réponse en dit.`,
          ),
    )
    .join("\n");
  return tx(
    locale,
    `${prompt}\n\n## Answer to correct\n<answer>\n${answer.trim()}\n</answer>\n\nThis answer holds wrong sums:\n${list}\n\nGive the whole answer again with right sums, and the same amounts everywhere. Change nothing else, and say nothing about the correction.`,
    `${prompt}\n\n## Réponse à corriger\n<reponse>\n${answer.trim()}\n</reponse>\n\nCette réponse contient des additions fausses :\n${list}\n\nRedonnez toute la réponse avec des additions justes, et les mêmes montants partout. Ne changez rien d'autre, et ne parlez pas de la correction.`,
  );
}

/** "1 200", "1,200", "1.200", and "12,50": three digits after a mark make thousands. */
function amountOf(text: string, decimalMark = false): number {
  const digits = text.replace(/[^\d.,]/g, "").replace(/[.,]+$/, "");
  const mark = Math.max(digits.lastIndexOf("."), digits.lastIndexOf(","));
  if (mark === -1) return Number(digits);
  const both = digits.includes(".") && digits.includes(",");
  const tail = digits.length - mark - 1;
  const repeated = digits.indexOf(digits[mark]) !== mark;
  const decimal =
    !repeated && (both || tail !== 3 || decimalMark || /^0[.,]/.test(digits));
  const whole = decimal ? digits.slice(0, mark) : digits;
  const plain = whole.replace(/[.,]/g, "");
  return Number(decimal ? `${plain}.${digits.slice(mark + 1)}` : plain);
}

function show(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-US", {
    maximumFractionDigits: 2,
  }).format(value);
}
