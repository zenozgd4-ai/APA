/**
 * Tells a source that holds something to read from a list of websites. The model cannot open an
 * address, so a list of sites is not a document, however official the sites are.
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

/** Is there anything in this source for the model to read? */
export function hasPassage(body: string): boolean {
  return body.trim().length > 0 && !onlyLinks(body);
}
