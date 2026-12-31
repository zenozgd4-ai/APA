import type { Locale } from "./types";

/** A sum in an answer whose total is not the right one. */
export type WrongSum = {
  sum: string;
  right: string;
  written: string;
  gap: string;
  /** The amounts make more than the total that was written. */
  over: boolean;
};

export const MONEY = "(?:€|\\$|£|%|eur(?:os?)?|usd|dollars?|dirhams?|dhs?|mad)";
export const NUMBER = `(?:[€$£]\\s?)?\\d(?:[\\d.,]|[ \\u00a0\\u202f](?=\\d{3}(?!\\d))){0,20}(?:\\s?${MONEY}(?!\\p{L}))?`;

/** "1 200", "1,200", "1.200", and "12,50": three digits after a mark make thousands. */
export function amountOf(text: string, decimalMark = false): number {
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

export function showAmount(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-US", {
    maximumFractionDigits: 2,
  }).format(value);
}
