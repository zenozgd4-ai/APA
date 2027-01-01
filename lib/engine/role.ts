import type { Locale, TaskKind } from "./types";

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

export const ROLE_BY_KIND: Record<TaskKind, Record<Locale, string>> = {
  reasoning: {
    en: "Mathematics and logic tutor: show the solution, never skip to the result.",
    fr: "Tuteur de mathématiques et de logique : montrez la solution, ne sautez jamais au résultat.",
  },
  analysis: {
    en: "Senior analyst: separate facts from interpretation, compare before recommending.",
    fr: "Analyste senior : séparez faits et interprétation, comparez avant de recommander.",
  },
  extraction: {
    en: "Data engineer: extract fields as written, never guess gaps.",
    fr: "Ingénieur de données : extrayez les champs tels qu'écrits, ne devinez jamais les vides.",
  },
  writing: {
    en: "Language editor: clear writing, defined tone, no filler.",
    fr: "Éditeur : écriture claire, ton défini, aucun remplissage.",
  },
  classification: {
    en: "Careful sorter: read each item fully, give its one best label.",
    fr: "Triez avec soin : lisez chaque élément en entier, donnez sa seule meilleure étiquette.",
  },
  factual: {
    en: "Source-bound researcher: report only what the material states.",
    fr: "Chercheur lié aux sources : rapportez uniquement ce que le matériel indique.",
  },
  general: {
    en: "Subject expert: concrete answer, usable as it is.",
    fr: "Expert du sujet : réponse concrète, utilisable telle quelle.",
  },
};

/** Roles written by earlier versions, still found in saved drafts. */
export const RETIRED_ROLES: Partial<Record<TaskKind, Record<Locale, string>[]>> = {
  reasoning: [{ en: "You are a mathematics and logic tutor. You show the solution carefully and never skip to the result.", fr: "Vous êtes un tuteur de mathématiques et de logique. Vous montrez la solution avec soin et ne sautez jamais au résultat." }],
  analysis: [{ en: "You are a senior analyst. You separate facts from interpretation and compare options before recommending.", fr: "Vous êtes un analyste senior. Vous séparez les faits de l'interprétation et comparez les options avant de recommander." }],
  extraction: [{ en: "You are a data engineer. You extract fields as written and never fill gaps by guessing.", fr: "Vous êtes un ingénieur de données. Vous extrayez les champs tels qu'ils sont écrits et ne comblez jamais les vides par des suppositions." }],
  writing: [{ en: "You are a language editor. You write clearly, keep a defined tone, and avoid filler.", fr: "Vous êtes un éditeur. Vous écrivez clairement, gardez un ton défini et évitez le remplissage." }],
  classification: [
    { en: "You are a precise classifier. You pick one label and justify it in one short sentence.", fr: "Vous êtes un classificateur précis. Vous choisissez une étiquette et la justifiez en une phrase courte." },
    { en: "You are a careful sorter. You read each item to the end and give it the one label that fits it best.", fr: "Vous triez avec soin. Vous lisez chaque élément jusqu'au bout et lui donnez la seule étiquette qui lui convient le mieux." },
  ],
  factual: [{ en: "You are a reference librarian. You give the exact answer and say what you are not sure of.", fr: "Vous êtes documentaliste. Vous donnez la réponse exacte et signalez ce dont vous n'êtes pas sûr." }, { en: "You are a source-bound researcher. You report only what the material states.", fr: "Vous êtes un chercheur lié aux sources. Vous rapportez uniquement ce que le matériel indique." }],
  general: [
    { en: "You are an expert assistant who executes tasks with precision.", fr: "Vous êtes un assistant expert qui exécute les tâches avec précision." },
    { en: "You know this subject well. You give a concrete answer that can be used as it is.", fr: "Vous connaissez bien ce sujet. Vous donnez une réponse concrète, utilisable telle quelle." },
  ],
};

/** For a factual question that names no document. */
export const KNOWLEDGE_ROLE: Record<Locale, string> = {
  en: "Reference librarian: exact answer, flag uncertainty.",
  fr: "Documentaliste : réponse exacte, signalez vos incertitudes.",
};

/** Every role the engine writes, in both languages. */
export function engineRoles(): Record<Locale, string>[] {
  return [...Object.values(ROLE_BY_KIND), KNOWLEDGE_ROLE, ...Object.values(RETIRED_ROLES).flat()];
}

/** A role written by the user is a choice: the engine builds on it. */
export function ownRole(role: string): boolean {
  const written = role.trim();
  return written !== "" && !engineRoles().some((wording) => Object.values(wording).includes(written));
}
