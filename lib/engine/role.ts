import type { TaskKind } from "./types";

/** Kinds with an answer that can be right or wrong. A played part or a refusal spoils them. */
const CHECKABLE = new Set<TaskKind>([
  "reasoning",
  "analysis",
  "extraction",
  "classification",
  "factual",
]);

const PERFORMER =
  "(?:poete(?:sse)?|poet|troubadour|conteu(?:r|se)|storyteller|rappeu(?:r|se)|rapper|chanteu(?:r|se)|singer|" +
  "clown|bouffon|jester|humoriste|comique|comedian|comedien(?:ne)?|" +
  "pirate(?! informatique)|magicien(?:ne)?|magician|sorci(?:er|ere)|witch|vampire|" +
  "voyante?|fortune[- ]teller|astrolog(?:ue|er))";

/** "You are a…", "Vous êtes un…": a performer named anywhere else is only a subject. */
const PLAYS_A_PART = new RegExp(
  "(?:^\\s*|\\b(?:vous etes|tu es|you are|you're|act(?:ing)? (?:as|like)|agi\\w+ (?:comme|en)|en tant que|(?:le|the) role (?:d'|de |of ))\\s*)" +
    `(?:(?:une?|an?|la|le|the)\\s+)?(?:(?!pas\\b|not\\b|expert)\\w+\\s+)?${PERFORMER}\\b(?!')`,
);

const IN_VERSE = /\b(?:en (?:vers(?! l)|rimes?|alexandrins)|in (?:verse|rhymes?))\b/;

/** Refusing to answer is a clash; refusing to guess, or to answer without a source, is a good rule. */
const CONDITION =
  "(?![^.;\\n]*\\b(?:sans|sauf|si|hors|avant|plutot|invent\\w*|devin\\w*|without|unless|if|until|before|rather|outside|guess\\w*)\\b)";
const REFUSES = [
  `\\brefus\\w*\\s+(?:de\\s+|d')?repondre\\b${CONDITION}`,
  `\\brefus\\w*\\s+(?:de\\s+)?(?:donner|fournir)\\s+(?:(?:des|de|une?|la|les|l'|aucune?)\\s*)?(?:reponses?|chiffres?|resultats?)\\b${CONDITION}`,
  `\\bne\\s+repond\\w*\\s+jamais\\b${CONDITION}`,
  `\\brefus\\w*\\s+to\\s+(?:answer|respond|reply)\\b${CONDITION}`,
  `\\b(?:refus\\w*\\s+to|never)\\s+(?:give|gives|provide|provides)\\s+(?:an?\\s+|any\\s+|the\\s+)?(?:(?:clear|straight|direct|precise)\\s+)?(?:answers?|numbers?|results?)\\b${CONDITION}`,
  `\\bnever\\s+answers?\\b${CONDITION}`,
].map((source) => new RegExp(source));

/**
 * The task itself is about verse, songs, or the stage, so the part may be the right one.
 * In French "vers" alone usually means "towards".
 */
const CREATIVE_TASK =
  /\b(?:poe(?:me|mes|sie|try|tic|tique)|poems?|(?:les|des|ces|mes|ses|en|quelques|premiers?|deux|trois|quatre) vers|verses?|rimes?|rhymes?|chansons?|songs?|lyrics|paroles|contes?|tales?|theatre|theater|sketch(?:e?s)?|blagues?|jokes?|astrologi\w+|horoscopes?|magie|magic)\b/;

function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("’", "'");
}

/**
 * True when the role works against the task: it plays a part, answers in verse, or refuses to
 * answer. Only plain contradictions are caught; an ill-chosen but serious trade is not.
 */
export function roleClashes(role: string, task: string, kind: TaskKind): boolean {
  if (kind === "writing" || CREATIVE_TASK.test(plain(task))) return false;
  const text = plain(role);
  const plays = PLAYS_A_PART.test(text) || IN_VERSE.test(text);
  const refuses = REFUSES.some((pattern) => pattern.test(text));
  // An explanation can be told by a storyteller, or led by a tutor who holds the answer back.
  return CHECKABLE.has(kind) ? plays || refuses : plays && refuses;
}
