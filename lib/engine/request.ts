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

/** Field names from a list as written: "vendor_name, invoice date and total_eur". */
export function fieldNamesFrom(list: string): string[] {
  const cleaned = list
    .replace(/\([^)]*\)/g, " ")
    .split(/\s+(?:from|dans|depuis|à partir de|in the|from the)\s+/i)[0];
  const items = cleaned
    .split(/,\s*(?:(?:et|and|ou|or)\s+)?|\s+(?:et|and)\s+/)
    .map((item) => item.trim().replace(ARTICLE, "").replace(/["'`]/g, "").trim())
    .filter(Boolean);
  // Longer items are sentences, not the names of fields.
  if (items.length < 2 || items.length > 12) return [];
  if (items.some((item) => item.split(/\s+/).length > 4)) return [];
  return [...new Set(items.map(fieldName))].filter(Boolean);
}

const EXTRACT_VERB =
  "(?:extract|retrieve|pull|return|extrai\\w*|extray\\w*|relev\\w*|renvoy\\w*|r[ée]cup[èe]r\\w*)";

/**
 * The fields named in the task: "the fields name, company and city",
 * "extract vendor_name, invoice_date and total_eur from the invoice",
 * "extract: the date, the total". The names asked for are kept as written
 * (snake_case stays snake_case) instead of a general schema hiding them.
 */
export function askedFields(task: string): string[] {
  const text = requestPart(task).replaceAll("’", "'");
  const list =
    text.match(new RegExp(`${FIELD_WORDS}(?:\\s+(?:suivante?s|ci-dessous))?\\s*:?\\s+([^.:;\\n]+)`, "i"))?.[1] ??
    text.match(
      new RegExp(
        `\\b${EXTRACT_VERB}\\b\\s*:?\\s+(?:the\\s+|les?\\s+|la\\s+)?([^.:;\\n]+?)(?=\\s+(?:from|dans|depuis|à partir de|in)\\b|[.:;\\n]|$)`,
        "i",
      ),
    )?.[1] ??
    text.match(/:\s*([^.:;\n]+,[^.:;\n]+)/)?.[1];
  if (!list || !list.includes(",")) return [];
  return fieldNamesFrom(list);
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

/* ---------- Strict format constraints, in the task or the details ---------- */

/**
 * A strict shape buried in the details ("exactly 3 bullet points, 8 words
 * maximum each, no introduction") was sent as written and models broke it.
 * These patterns read it in French, English and Arabic and turn it into
 * explicit rules for the Rules piece. Only known wordings are caught.
 */

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const NUM_WORDS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six_: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  "واحد": 1, "واحدة": 1, "اثنان": 2, "اثنين": 2, "ثلاثة": 3, "ثلاث": 3, "أربعة": 4, "أربع": 4,
  "خمسة": 5, "خمس": 5, "ستة": 6, "ست": 6, "سبعة": 7, "سبع": 7, "ثمانية": 8, "ثماني": 8,
  "تسعة": 9, "تسع": 9, "عشرة": 10, "عشر": 10,
};
const NUM = `(?:[\\d\\u0660-\\u0669]+|${Object.keys(NUM_WORDS).map((w) => w.replace("_", "")).join("|")})`;

function numValue(raw: string): number {
  const western = raw.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
  return /^\d+$/.test(western) ? Number(western) : (NUM_WORDS[western.toLowerCase()] ?? NUM_WORDS[`${western.toLowerCase()}_`] ?? 0);
}

type Unit = "points" | "lines" | "sentences" | "words" | "paragraphs" | "characters" | "items";
const UNIT_WORDS: [Unit, string][] = [
  ["points", "points?|puces?|bullet points?|bullets?|نقاط|نقطة"],
  ["lines", "lignes?|lines?|أسطر|سطر|سطور"],
  ["sentences", "phrases?|sentences?|جمل|جملة"],
  ["words", "mots?|words?|كلمات|كلمة"],
  ["paragraphs", "paragraphes?|paragraphs?|فقرات|فقرة"],
  ["characters", "caractères?|characters?|أحرف|حرف"],
  ["items", "éléments?|items?|عناصر|عنصر"],
];
const UNIT = `(?:${UNIT_WORDS.map(([, w]) => w).join("|")})`;
function unitOf(word: string): Unit {
  const w = word.toLowerCase();
  return UNIT_WORDS.find(([, words]) => new RegExp(`^(?:${words})$`, "i").test(w))?.[0] ?? "items";
}
const UNIT_LABEL: Record<Unit, Record<Locale, string>> = {
  points: { en: "bullet points", fr: "points" },
  lines: { en: "lines", fr: "lignes" },
  sentences: { en: "sentences", fr: "phrases" },
  words: { en: "words", fr: "mots" },
  paragraphs: { en: "paragraphs", fr: "paragraphes" },
  characters: { en: "characters", fr: "caractères" },
  items: { en: "items", fr: "éléments" },
};
const EACH: Record<Locale, string> = { en: "each", fr: "chacun" };

const EXACT_BEFORE = "(?:exactement|exactly|بالضبط|تمامًا|تماما)";
const MAX_BEFORE = "(?:au maximum|max(?:imum)?|at most|no more than|pas plus de|كحد أقصى|بحد أقصى|على الأكثر)";
const MAX_AFTER = "(?:maximum|max|at most|كحد أقصى|بحد أقصى|على الأكثر)";
const MIN_BEFORE = "(?:au minimum|min(?:imum)?|at least|no fewer than|no less than|pas moins de|كحد أدنى|بحد أدنى|على الأقل)";
const MIN_AFTER = "(?:minimum|min|at least|كحد أدنى|بحد أدنى|على الأقل)";
const PER_ITEM = "(?:chacun(?:e)?|chaque|each|per (?:point|line|item|bullet)|لكل\\s+\\S+|في كل\\s+\\S+)";

type StrictKind = "exact" | "max" | "min";
type Strict = { kind: StrictKind; n: number; unit: Unit; perItem: boolean };

function strictLabel({ kind, n, unit, perItem }: Strict, locale: Locale): string {
  const label = UNIT_LABEL[unit][locale];
  if (locale === "fr") {
    if (kind === "exact") return `Exactement ${n} ${label}.`;
    if (kind === "max") return `${n} ${label} maximum${perItem ? ` ${EACH.fr}` : ""}.`;
    return `${n} ${label} minimum${perItem ? ` ${EACH.fr}` : ""}.`;
  }
  if (kind === "exact") return `Exactly ${n} ${label}.`;
  if (kind === "max") return `At most ${n} ${label}${perItem ? ` ${EACH.en}` : ""}.`;
  return `At least ${n} ${label}${perItem ? ` ${EACH.en}` : ""}.`;
}

/** Every strict shape constraint in the texts, structured. */
function strictConstraints(texts: string[]): Strict[] {
  const found: Strict[] = [];
  const add = (item: Strict) => {
    if (item.n > 0 && !found.some((x) => x.kind === item.kind && x.n === item.n && x.unit === item.unit && x.perItem === item.perItem)) found.push(item);
  };
  for (const raw of texts) {
    if (!raw?.trim()) continue;
    const text = ` ${raw.replaceAll("’", "'").toLowerCase()} `;
    for (const m of text.matchAll(new RegExp(`(?:${EXACT_BEFORE}\\s+)?(${NUM})\\s+(${UNIT})(?![\\p{L}])`, "giu"))) {
      const [whole, n, unitWord] = m;
      const before = text.slice(Math.max(0, m.index - 30), m.index);
      const after = text.slice(m.index + whole.length);
      const exact = new RegExp(EXACT_BEFORE, "iu").test(whole) ||
        new RegExp(`^\\s*(?:${EXACT_BEFORE})`, "iu").test(after);
      const unit = unitOf(unitWord);
      const near = text.slice(Math.max(0, m.index - 30), m.index + whole.length + 60);
      const perItem = new RegExp(PER_ITEM, "iu").test(near);
      const isMax = new RegExp(`${MAX_BEFORE}\\s*$`, "iu").test(before) ||
        new RegExp(`^\\s*(?:${MAX_AFTER})`, "iu").test(after);
      const isMin = new RegExp(`${MIN_BEFORE}\\s*$`, "iu").test(before) ||
        new RegExp(`^\\s*(?:${MIN_AFTER})`, "iu").test(after);
      if (isMax) add({ kind: "max", n: numValue(n), unit, perItem });
      else if (isMin) add({ kind: "min", n: numValue(n), unit, perItem });
      else if (exact || unit === "points") add({ kind: "exact", n: numValue(n), unit, perItem: false });
    }
    // One sentence / one line, said in words.
    if (/(?:en|in)\s+(?:une?\s+seule?|one|a single)\s+(phrase|sentence|ligne|line)(?![\p{L}])/iu.test(text) ||
        /(?:في\s+)?(?:جملة|سطر)\s+واحد(?:ة)?(?![\p{L}])/u.test(text)) {
      add({ kind: "exact", n: 1, unit: /ligne|line|سطر/iu.test(text) ? "lines" : "sentences", perItem: false });
    }
  }
  return found;
}

/** Explicit rules for every strict format constraint found in the texts. */
export function strictFormatRules(texts: string[], locale: Locale): string[] {
  const rules: string[] = [];
  const add = (rule: string) => { if (!rules.includes(rule)) rules.push(rule); };
  for (const item of strictConstraints(texts)) {
    // "One single sentence" reads better than "Exactly 1 sentences".
    if (item.kind === "exact" && item.n === 1 && (item.unit === "sentences" || item.unit === "lines")) {
      add(locale === "fr"
        ? `Une seule ${item.unit === "lines" ? "ligne" : "phrase"}.`
        : `One single ${item.unit === "lines" ? "line" : "sentence"}.`);
    } else add(strictLabel(item, locale));
  }
  for (const raw of texts) {
    if (!raw?.trim()) continue;
    const text = ` ${raw.replaceAll("’", "'").toLowerCase()} `;
    // No introduction / conclusion.
    const noIntro = /(?:sans|no|without|دون|بلا|بدون)\s+(?:introduction|intro|préambule|مقدمة)/iu.test(text);
    const noOutro = /(?:sans|no|without|دون|بلا|بدون|ni|or|أو|ولا)\s+(?:conclusion|خاتمة)/iu.test(text) && noIntro;
    if (noIntro) {
      add(locale === "fr"
        ? `Sans introduction${noOutro ? " ni conclusion" : ""}.`
        : `No introduction${noOutro ? " or conclusion" : ""}.`);
    }
  }
  return rules;
}

/** True when the texts set a strict format the model must be told as a rule. */
export function hasStrictFormat(texts: string[]): boolean {
  return strictFormatRules(texts, "en").length > 0;
}

/**
 * Constraints that cannot all hold at once: "exactly 3 bullet points and
 * exactly 5", "at most 20 words and at least 200". Scored 100 before, the
 * model had to break one of them. Only known wordings, as with strict format.
 */
export function contradictoryConstraints(texts: string[], locale: Locale): string[] {
  const out: string[] = [];
  const add = (en: string, fr: string) => {
    const text = locale === "fr" ? fr : en;
    if (!out.includes(text)) out.push(text);
  };
  const items = strictConstraints(texts);
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const [a, b] = [items[i], items[j]];
      if (a.unit !== b.unit || a.perItem !== b.perItem) continue;
      const pair = (x: Strict, y: Strict) =>
        (x.kind === "exact" && y.kind === "exact" && x.n !== y.n) ||
        (x.kind === "exact" && y.kind === "max" && x.n > y.n) ||
        (x.kind === "exact" && y.kind === "min" && x.n < y.n) ||
        (x.kind === "min" && y.kind === "max" && x.n > y.n);
      const clash = pair(a, b) || pair(b, a);
      if (clash) {
        add(
          `“${strictLabel(a, "en")}” and “${strictLabel(b, "en")}” cannot both hold.`,
          `« ${strictLabel(a, "fr")} » et « ${strictLabel(b, "fr")} » sont incompatibles.`,
        );
      }
    }
  }
  const joined = ` ${texts.join("\n").replaceAll("’", "'").toLowerCase()} `;
  const pairs: [RegExp, RegExp, string, string][] = [
    [
      /(?:sans|no|without|دون|بدون)\s+(?:introduction|intro|préambule|مقدمة)/iu,
      /(?:commenc\w*|start\w*|begin\w*|ouvrez|open\w*|ابدأ)\b[^.;\n]{0,40}(?:introduction|intro|préambule|مقدمة)/iu,
      "No introduction, yet start with an introduction.",
      "Sans introduction, mais commencer par une introduction.",
    ],
    [
      /(?:sans|no|without|دون|بدون)\s+(?:conclusion|خاتمة)/iu,
      /(?:termin\w*|finis\w*|end\w*|finish\w*|close\w*|اختم|انهِ)\b[^.;\n]{0,40}(?:conclusion|خاتمة)/iu,
      "No conclusion, yet end with a conclusion.",
      "Sans conclusion, mais terminer par une conclusion.",
    ],
    [
      /\b(?:vouvoiement|formal tone|ton formel|formally)\b/iu,
      /\b(?:tutoiement|informal tone|ton informel|informally)\b/iu,
      "Both a formal and an informal tone are asked for.",
      "Un ton formel et un ton informel sont demandés à la fois.",
    ],
    [
      /(?:only|uniquement|seulement|فقط)[^.;\n]{0,20}\bjson\b|\bjson\b[^.;\n]{0,20}(?:only|uniquement|seulement)/iu,
      /(?:as|in|into|en|dans un|sous forme de)\s+(?:a\s+|un\s+)?(?:table|tableau)\b|(?:only|uniquement|seulement)[^.;\n]{0,20}(?:table|tableau)/iu,
      "Only JSON, yet also a table.",
      "Uniquement du JSON, mais aussi un tableau.",
    ],
  ];
  for (const [one, other, en, fr] of pairs) {
    if (one.test(joined) && other.test(joined)) add(en, fr);
  }
  return out;
}
