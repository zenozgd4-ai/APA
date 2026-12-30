import type { PromptSpec, SourceDoc } from "./types";

/**
 * Tells a source that holds something to read from a list of websites, and finds the pages a live
 * run may open. A list of sites is not a document, however official the sites are.
 */

const EMAIL = /[^\s<>()@]{1,64}@[^\s<>()@]{1,255}/g;
const FULL_ADDRESS = /(?:https?:\/\/|www\.)[^\s<>|)\]»"]+/gi;
/** "insee.fr", on its own. The character before it is kept: older Safari has no look-behind. */
const SHORT_ADDRESS =
  /(^|[^\p{L}\d._-])(?:[a-z\d-]+\.)+(?:com|org|net|info|eu|fr|be|ch|ca|lu|uk|us|de|es|it|pt|nl|ma|dz|tn|io|ai|gov|edu|int|dev|app)\b(?:\/[^\s<>|)\]»"]*)?/giu;
/** Stands for an address once it is found, so its own words and digits are not counted. */
const MARK = "\u0001";
const YEAR = /\b(?:19|20)\d\d\b/g;
/** A site's name, or a short heading. */
const NAME_WORDS = 8;
/** What a site offers. Longer than this is a passage with its reference. */
const DESCRIPTION_WORDS = 30;

function wordCount(text: string): number {
  return text.match(/\p{L}{2,}/gu)?.length ?? 0;
}

/** "INSEE (…): insee.fr — official statistics", a bare address, or a short heading above them. */
function pointsToSite(line: string): boolean {
  // What stands in brackets spells out a name; it does not make the line a passage.
  const text = line.replace(/\([^()]*\)/g, (group) => (group.includes(MARK) ? MARK : " "));
  const at = text.indexOf(MARK);
  if (at < 0) return wordCount(line) <= NAME_WORDS;
  const words = wordCount(text);
  if (words <= NAME_WORDS) return true;
  const before = text.slice(0, at);
  const listed = /[:|–—-]\s*$/.test(before) || /^[\s\u0001]*[:|–—-]/.test(text.slice(at));
  return listed && wordCount(before) <= NAME_WORDS && words <= DESCRIPTION_WORDS;
}

/** Errs on the side of the user: one line of real text, or one figure, makes it a document. */
export function onlyLinks(body: string): boolean {
  const text = body
    .replace(EMAIL, " ")
    .replace(FULL_ADDRESS, MARK)
    .replace(SHORT_ADDRESS, `$1${MARK}`)
    .replace(/\[\d+\]/g, " ")
    .replace(/^\s*(?:[-•*]|\d+[.)])\s+/gm, "");
  if (!text.includes(MARK)) return false;
  if (/\d/.test(text.replace(YEAR, " "))) return false;
  return text.split("\n").every(pointsToSite);
}

/** Is there text in this source for the model to read? */
export function hasPassage(body: string): boolean {
  return body.trim().length > 0 && !onlyLinks(body);
}

/** The longest prompt that can be run, in characters: about 100 pages. */
export const PROMPT_LIMIT = 340_000;
/** What the sources can take of it, all together. The rest is for the task and the parts. */
export const SOURCE_ROOM = 300_000;
/** Pages opened for one answer. */
export const MAX_PAGES = 5;
const MAX_ADDRESS = 2_000;
/** Parts of an address that still lead to a home page: "/fr/", "/index.html". */
const HOME_PART = /^(?:[a-z]{2}(?:[-_][a-z]{2})?|accueil|home|index)(?:\.\w+)?$/i;

type Found = { text: string; url: URL };

/** A named site on the usual port. Never a bare number, which could be a private machine. */
export function parseAddress(text: string): URL | null {
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    url.hash = "";
    const named = /^(?:[a-z\d-]+\.)+[a-z][a-z\d-]+$/.test(url.hostname);
    return named && !url.port && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function addressesIn(line: string, short: boolean): Found[] {
  const text = line.replace(EMAIL, " ");
  const found = [...text.matchAll(FULL_ADDRESS)].map((match) => match[0]);
  if (short) {
    const rest = text.replace(FULL_ADDRESS, " ");
    found.push(...[...rest.matchAll(SHORT_ADDRESS)].map((match) => match[0].slice(match[1].length)));
  }
  return found.flatMap((raw) => {
    const address = raw.replace(/[.,;:!?'’]+$/, "");
    const url = parseAddress(address);
    return url ? [{ text: address, url }] : [];
  });
}

function canOpen(url: URL): boolean {
  return url.href.length <= MAX_ADDRESS;
}

/** How far into the site an address leads. A home page, at 0, seldom holds the answer. */
function depth(url: URL): number {
  const parts = url.pathname.split("/").filter((part) => part && !HOME_PART.test(part));
  return parts.length + (url.search ? 1 : 0);
}

/** A list of links in which at least one leads to a page, not only to the front of a site. */
export function namesPage(body: string): boolean {
  return (
    onlyLinks(body) &&
    body
      .split("\n")
      .some((line) => addressesIn(line, true).some(({ url }) => canOpen(url) && depth(url) > 0))
  );
}

/** The pages a list of links leads to, in its own order. */
export function linkedPages(body: string): string[] {
  if (!onlyLinks(body)) return [];
  const pages = body
    .split("\n")
    .flatMap((line) => addressesIn(line, true))
    .filter(({ url }) => canOpen(url))
    .map(({ url }) => url.href);
  return [...new Set(pages)].slice(0, MAX_PAGES);
}

/** Characters that can still be added to the sources. */
export function sourceRoom(documents: SourceDoc[]): number {
  return SOURCE_ROOM - documents.reduce((sum, doc) => sum + doc.body.length, 0);
}

/** "https://www.insee.fr/" and "insee.fr" are the same page. */
function pageKey(address: string): string {
  return address
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/#.*$/, "")
    .replace(/\/$/, "")
    .toLowerCase();
}

/**
 * The pages to open for this prompt, and the ones that will not be. Every line of a list gets its
 * turn, starting with its most precise address. A link that comes with its passage is a reference:
 * the text is already there. In the task, "Booking.com" is a name, so only full addresses count.
 */
export function pagesToRead(spec: PromptSpec, prompt: string): { open: string[]; left: string[] } {
  const lines = [
    ...spec.task.split("\n").map((line) => addressesIn(line, false)),
    ...spec.documents
      .filter((doc) => onlyLinks(doc.body))
      .flatMap((doc) => doc.body.split("\n").map((line) => addressesIn(line, true))),
  ].map((found) =>
    found
      .filter(({ text }) => prompt.includes(text))
      .sort((a, b) => depth(b.url) - depth(a.url)),
  );

  const open: string[] = [];
  const left: string[] = [];
  const seen = new Set<string>();
  const longest = Math.max(0, ...lines.map((found) => found.length));
  for (let turn = 0; turn < longest; turn += 1) {
    for (const found of lines) {
      const url = found[turn]?.url;
      if (!url || seen.has(pageKey(url.href))) continue;
      seen.add(pageKey(url.href));
      (canOpen(url) && open.length < MAX_PAGES ? open : left).push(url.href);
    }
  }
  return { open, left };
}
