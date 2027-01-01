import type { Locale, TaskKind } from "./types";

/**
 * Reads what a task asks for in so many words: its limits, the shape of the answer, the fields to
 * fill. The engine repeats these instead of putting a general form in their place.
 */

const QUOTED = /«[^»]*»|“[^”]*”|"[^"]*"|\([^)]*\)/g;

const LIMIT = new RegExp(
  [
    // French
    "max(?:imum|i)?\\b|au plus\\b|pas plus\\b|(?:moins|plus) de \\d|au moins\\b|exactement\\b|uniquement\\b|seulement\\b|rien d'autre|jamais\\b",
    "(?:^|\\s)(?:sans|aucune?)\\s|(?:^|\\s)(?:ne\\s|n')[^,.;]{1,40}\\s(?:pas|plus|ni|jamais|aucune?)\\b",
    "(?:^|\\s)(?:termine|finis|commence|garde|mentionne|rappelle|contien|évite|respecte|arrondi)\\w*",
    "(?:^|\\s)(?:chacune?|chaque)\\s|(?:^|\\s)une? (?:seule? )?(?:ligne|phrase|mot|par ligne|paragraphe)",
    "par ordre\\b|dans l'ordre\\b|d(?:e la|u) (?:moins|plus) \\S+ (?:à la|au) (?:plus|moins)|vouvoiement|tutoiement|à la \\S+ personne",
    "sous (?:la )?forme|en tableau|un tableau|\\d+ (?:mots?|phrases?|lignes?|points?|paragraphes?|colonnes?|critères?|caractères?|étapes?|idées?|exemples?)\\b",
    // English
    "at (?:most|least)\\b|no more than|(?:fewer|less|more) than \\d|under \\d|exactly\\b|only\\b|nothing else|never\\b|(?:^|\\s)(?:without|none|no)\\s",
    "(?:do not|don't|does not|must not)\\s|(?:^|\\s)(?:end|finish|start|begin) with|(?:^|\\s)(?:keep|mention|include|avoid|contains?|round)\\s|(?:^|\\s)each\\s",
    "one (?:per line|line per|sentence|word|paragraph)|in (?:alphabetical|chronological|ascending|descending|the) order|in the form|(?:as|in|into) a table",
    "\\d+ (?:words?|sentences?|lines?|paragraphs?|columns?|characters?|steps?|ideas?|examples?|headlines?)\\b",
  ].join("|"),
  "i",
);

/** Where one limit ends and the next begins. A list such as "red, green or blue" stays whole. */
const NEXT_LIMIT =
  "(?=(?:sans|avec|pour|en|dans|par|ne|n'|du plus|du moins|de la|à la|une? (?:seule?|par|ligne|phrase)|rien|max\\w*|(?:moins|plus|pas plus) de|vouvoiement|tutoiement|ton|contien\\w*|termin\\w*|commenc\\w*|gard\\w*|mentionn\\w*|rappel\\w*|évit\\w*|écri\\w*|aucune?|without|with|for|in|no|not|none|do(?:es)? not|don't|each|one|end|start|keep|write|mention|include|avoid|contains?|under|at (?:most|least))(?![\\p{L}]))";
const BETWEEN_LIMITS = new RegExp(
  `,\\s+(?:(?:et|puis|and|then)\\s+)?${NEXT_LIMIT}|\\s+(?:et|and)\\s+(?=(?:ne|n'|sans|termin\\w*|contien\\w*|mentionn\\w*|rappel\\w*|gard\\w*|écri\\w*|do(?:es)? not|don't|contains?|end|keep|write|mention)(?![\\p{L}]))`,
  "iu",
);

/** In a problem or a question, only a sentence like this one is about the answer. */
const ABOUT_THE_ANSWER = /^(?:répond|donne|arrondi|écri|présent|answer|reply|give|round|write|show)/i;
const GIVES_FACTS: TaskKind[] = ["reasoning", "factual", "extraction"];
/** "My bill went up without any change": the situation, not a limit. "My text must…" sets one. */
const SITUATION = /^(?:mon|ma|mes|notre|nos|my|our|on (?:me|nous|m'))\s(?!.*(?<!\p{L})(?:doi(?:t|vent)|devra(?:it)?|must|should|has to|have to|needs? to)(?!\p{L}))/iu;

const NUMBER_WORDS =
  "deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|quinze|vingt|two|three|four|five|seven|eight|nine|ten|twelve|fifteen|twenty";
/** "Three slogans", "10 names": how many are wanted. "9 h" or "4 people" is about something else. */
const COUNT = new RegExp(
  `(?<![\\p{L}\\d])(?:\\d+|${NUMBER_WORDS})\\s+(?!(?:heures?|jours?|ans|mois|semaines?|minutes?|personnes?|adultes|élèves|convives|amis|joueurs|euros?|dollars?|kilos|grammes|litres|mètres|kilomètres|fois|invités|enfants|adults|students|friends|players|hours?|days?|years?|months?|weeks?|minutes?|people|persons?|times|guests|children)(?!\\p{L}))\\p{L}{3,}[sx](?!\\p{L})`,
  "iu",
);

/** Too many reminders would be a second copy of the task. */
const MAX_LIMITS = 8;

/** What is asked, without the text to work on that follows it. */
function requestPart(task: string): string {
  const parts = task.trim().split(/\n\s*\n/);
  const kept: string[] = [];
  let material = false;
  for (const part of parts) {
    const listed = /^\s*(?:\d+[.)]|[-*•])\s/.test(part);
    if (!material && !listed) kept.push(part);
    // "Summarize this text:" and what follows is the text.
    material = part.trimEnd().endsWith(":") || (material && !LIMIT.test(part));
  }
  return kept.join("\n");
}

/** Runs `split` on the text with its quotes and brackets out of reach. */
function outsideQuotes(text: string, split: (masked: string) => string[]): string[] {
  const held: string[] = [];
  const masked = text.replace(QUOTED, (quote) => `\u0001${held.push(quote) - 1}\u0002`);
  return split(masked).map((piece) =>
    piece.replace(/\u0001(\d+)\u0002/g, (_, index) => held[Number(index)]),
  );
}

/** The limits set in the task, one by one, in the user's own words. */
export function askedLimits(task: string, kind: TaskKind): string[] {
  const request = requestPart(task).replaceAll("’", "'");
  // With a text to work on in between, the request itself is far from the end: it is said again.
  const farAway = task.trim().length - request.length > 60;
  const sentences = outsideQuotes(request, (text) => text.split(/(?<=[.!?;])\s+|\n+/));
  const limits = sentences
    .map((sentence) => sentence.trim())
    .filter((sentence) => farAway || LIMIT.test(sentence) || COUNT.test(sentence))
    .filter((sentence) => !sentence.endsWith("?"))
    .filter((sentence) => farAway || !SITUATION.test(sentence))
    .filter((sentence) => !GIVES_FACTS.includes(kind) || ABOUT_THE_ANSWER.test(sentence))
    .flatMap((sentence) => outsideQuotes(sentence, (text) => text.split(BETWEEN_LIMITS)))
    .map((limit) => limit.trim().replace(/[\s.;:,]+$/, ""))
    .filter((limit) => limit.length > 2);
  const whole = task.trim().replace(/[\s.;:,]+$/, "");
  return [...new Set(limits)]
    // Quoted material is what to work on, not a limit: repeating it doubles the prompt.
    .map((limit) => limit.replace(QUOTED, " ").replace(/\bQuestions?\s*:\s*\d*\s*$/i, "").replace(/\s+/g, " ").replace(/[\s.;:,]+$/, "").trim())
    .filter((limit) => limit.length > 2 && limit !== whole)
    // The task sits just above: a long limit is already read there. Only when the
    // request is far from the end is repeating it worth its tokens.
    .filter((limit) => farAway || limit.length <= 90)
    .slice(0, MAX_LIMITS)
    .map((limit) => limit[0].toLocaleUpperCase() + limit.slice(1));
}

/** Said in the language itself: told in French to write in English, small models kept to French. */
const LANGUAGES: [name: RegExp, order: string][] = [
  [/anglais|english/, "Write the text in English."],
  [/fran[cç]ais|french/, "Écrivez le texte en français."],
  [/espagnol|spanish/, "Escribe el texto en español."],
  [/allemand|german/, "Schreiben Sie den Text auf Deutsch."],
  [/italien|italian/, "Scrivi il testo in italiano."],
  [/portugais|portuguese/, "Escreva o texto em português."],
  [/n[ée]erlandais|dutch/, "Schrijf de tekst in het Nederlands."],
  [/arabe|arabic/, "اكتب النص باللغة العربية."],
];

const LANGUAGE = `(${LANGUAGES.map(([name]) => name.source).join("|")})(?!\\p{L})`;
const INTO = "(?:en|vers l[e']|in|into|to)";
const WANTED_LANGUAGE = new RegExp(
  `(?:^|[\\s(])${INTO}\\s*(?<=[\\s'])${LANGUAGE}(?:\\s*(?:,|et|and|ou|or)\\s*(?:${INTO}\\s+)?${LANGUAGE})?`,
  "u",
);

/** The order to write in the language a text is wanted in, or null when the task names none. */
export function askedLanguage(task: string): string | null {
  const text = requestPart(task).replaceAll("’", "'").replace(QUOTED, " ").toLowerCase();
  const [, wanted, other] = text.match(WANTED_LANGUAGE) ?? [];
  // "Into English and Spanish" names two: neither order would be right.
  if (!wanted || other) return null;
  return LANGUAGES.find(([name]) => name.test(wanted))?.[1] ?? null;
}

/** A task with figures may hide a sum, even when it reads like a plain question. */
export function hasFigures(task: string): boolean {
  return (task.match(/\d+/g)?.length ?? 0) >= 2;
}

export type AskedForm = "json" | "table" | "own";

/** "Un tableau" alone may be a painting, so the words before it have to ask for one. */
const TABLE =
  /(?:^|[\s(])(?:en|dans un|sous (?:la )?forme (?:de|d'un)|(?:fai[st]\w*|cré\w+|dress\w+|prépar\w+|donn\w+|constru\w+|génèr\w+|veux|voudrais|avec)(?:-(?:moi|nous))? un) (?:petit )?tableau(?! (?:de bord|noir|périodique|blanc))(?=$|[\s,.;:!?)])|\b(?:as|in|into|make|build|create|draw|give|want)(?: me)? an? (?:\w+ )?table\b(?! (?:tennis|lamp))/;

/** The shape the task sets for its answer. "own" is a shape described in words. */
export function askedForm(task: string): AskedForm | null {
  const text = requestPart(task).replaceAll("’", "'").toLowerCase();
  if (/\bjson\b/.test(text)) return "json";
  if (TABLE.test(text)) return "table";
  const own =
    /\bune ligne par\b|\bune? par ligne\b|\bone (?:line per|per line)\b|\bsous la forme\b|\bin the form\b|rien d'autre|nothing else|\ben (?:une?|deux|trois|\d+) (?:seule )?(?:phrases?|mots?|lignes?|points?)|\bin (?:one|two|three|\d+) (?:sentences?|words?|lines?)|(?:\d+|une seule|exactement \S+|exactly \S+) (?:phrases?|sentences?)\b/;
  return own.test(text) ? "own" : null;
}

const FIELD_WORDS = "(?:champs?|informations?|donn[ée]es|colonnes?|cl[ée]s|fields?|keys|columns?|details)";
const ARTICLE = /^(?:l[ea]s?|l'|une?|des|du|son|sa|ses|the|an?|its|their)\s*(?=\S)/i;
const SMALL_WORDS = /^(?:d[eu]s?|la|le|les|l|d|of|the)$/;

function fieldName(words: string): string {
  return words
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((word) => word && !SMALL_WORDS.test(word))
    .join("_");
}

/** The fields named in the task: "the fields name, company and city", "extract: the date, the total". */
export function askedFields(task: string): string[] {
  const text = requestPart(task).replaceAll("’", "'");
  const list =
    text.match(new RegExp(`${FIELD_WORDS}(?:\\s+(?:suivante?s|ci-dessous))?\\s*:?\\s+([^.:;\\n]+)`, "i"))?.[1] ??
    text.match(/:\s*([^.:;\n]+,[^.:;\n]+)/)?.[1];
  if (!list) return [];
  const items = list
    .split(/,\s*(?:(?:et|and|ou|or)\s+)?|\s+(?:et|and)\s+/)
    .map((item) => item.trim().replace(ARTICLE, "").trim())
    .filter(Boolean);
  // Longer items are sentences, not the names of fields.
  if (items.length < 2 || items.length > 12) return [];
  if (items.some((item) => item.split(/\s+/).length > 4)) return [];
  return [...new Set(items.map(fieldName))].filter(Boolean);
}

type FieldKind = "string" | "number" | "boolean";

const FIELD_VALUE: Record<FieldKind, Record<Locale, string>> = {
  string: { en: "string, or null if absent", fr: "texte, ou null si absent" },
  number: { en: "number, or null if absent", fr: "nombre, ou null si absent" },
  boolean: { en: "boolean, or null if absent", fr: "booléen, ou null si absent" },
};

/**
 * A field whose name measures something holds a number, not text:
 * "total_eur" written as string made models answer "70 EUR" instead of 70.
 * Dates, phone numbers and codes stay text, as they are written.
 */
const NUMBER_FIELD =
  /(?:^|_)(?:total|amount|price|cost|sum|balance|quantity|qty|count|number|age|year|rate|percent|percentage|score|weight|height|length|width|distance|duration|salary|income|revenue|profit|margin|discount|tax|vat|montant|prix|cout|somme|solde|quantite|nombre|annee|taux|pourcentage|poids|taille|longueur|largeur|duree|salaire|revenu|benefice|marge|remise|eur|usd|gbp|euros?|dollars?)(?:_|$)/;
const BOOLEAN_FIELD = /^(?:is|has|can|est|a|actif|active|enabled|paid|paye)(?:_|$)/;

function fieldKind(field: string): FieldKind {
  if (BOOLEAN_FIELD.test(field)) return "boolean";
  if (NUMBER_FIELD.test(field)) return "number";
  return "string";
}

export function fieldsSchema(fields: string[], locale: Locale): string {
  return `{\n${fields
    .map((field) => `  "${field}": "${FIELD_VALUE[fieldKind(field)][locale]}"`)
    .join(",\n")}\n}`;
}

const ALL_FIELD_VALUES = Object.values(FIELD_VALUE).flatMap((byLocale) =>
  Object.values(byLocale),
);

/** True for a schema written by `fieldsSchema`, in either language. */
export function isFieldsSchema(schema: string): boolean {
  const lines = schema.trim().split("\n").slice(1, -1);
  return (
    lines.length > 0 &&
    lines.every((line) =>
      ALL_FIELD_VALUES.some((value) => line.replace(/,$/, "").endsWith(`"${value}"`)),
    )
  );
}

export function translateFields(schema: string, locale: Locale): string {
  let text = schema;
  for (const byLocale of Object.values(FIELD_VALUE)) {
    for (const value of Object.values(byLocale)) {
      text = text.replaceAll(`"${value}"`, `"${FIELD_VALUE[
        (Object.keys(FIELD_VALUE) as FieldKind[]).find(
          (kind) => FIELD_VALUE[kind] === byLocale,
        ) as FieldKind
      ][locale]}"`);
    }
  }
  return text;
}
