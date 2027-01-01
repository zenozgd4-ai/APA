import { asksForCode, detectTaskKind, namesSource, reworksText } from "./detect";
import { jobOf, sortsNoText, type JobId } from "./jobs";
import { tx } from "./text";
import type { Locale, PromptSpec, TaskKind } from "./types";

type Wording = Record<Locale, string>;

/** What a short request leaves out, and only the person who asks can tell. */
export type Question = {
  id: string;
  /** Shown to the person. */
  ask: Wording;
  /** Written before the answer, in the prompt. */
  label: Wording;
};

const QUESTION = {
  situation: {
    id: "situation",
    ask: {
      en: "What is your situation, in a few words?",
      fr: "Quelle est votre situation, en quelques mots ?",
    },
    label: { en: "My situation", fr: "Ma situation" },
  },
  tried: {
    id: "tried",
    ask: {
      en: "What have you already tried or considered?",
      fr: "Qu'avez-vous déjà essayé ou envisagé ?",
    },
    label: { en: "Already tried or considered", fr: "Déjà essayé ou envisagé" },
  },
  matters: {
    id: "matters",
    ask: {
      en: "What matters most to you, or what do you want to avoid?",
      fr: "Qu'est-ce qui compte le plus pour vous, ou que voulez-vous éviter ?",
    },
    label: { en: "What matters most, or is to be avoided", fr: "Le plus important, ou à éviter" },
  },
  start: {
    id: "start",
    ask: {
      en: "Where do you start from (situation, level, budget)?",
      fr: "D'où partez-vous (situation, niveau, budget) ?",
    },
    label: { en: "Starting point", fr: "Point de départ" },
  },
  time: {
    id: "time",
    ask: {
      en: "By when, and how much time do you have?",
      fr: "Pour quand, et combien de temps avez-vous ?",
    },
    label: { en: "Time", fr: "Temps" },
  },
  limits: {
    id: "limits",
    ask: {
      en: "Which limits must be respected?",
      fr: "Quelles contraintes faut-il respecter ?",
    },
    label: { en: "Limits to respect", fr: "Contraintes à respecter" },
  },
  reader: {
    id: "reader",
    ask: {
      en: "Who is it for, and how do you know them?",
      fr: "À qui s'adresse ce texte, et quel est votre lien ?",
    },
    label: { en: "Who it is for", fr: "Pour qui" },
  },
  occasion: {
    id: "occasion",
    ask: {
      en: "Who is it for, or for which occasion?",
      fr: "Pour qui est ce texte, ou pour quelle occasion ?",
    },
    label: { en: "Reader or occasion", fr: "Lecteur ou occasion" },
  },
  facts: {
    id: "facts",
    ask: {
      en: "Which true facts should it include?",
      fr: "Quels faits vrais faut-il y mettre ?",
    },
    label: { en: "True facts to include", fr: "Faits vrais à y mettre" },
  },
  tone: {
    id: "tone",
    ask: { en: "Which tone, and which length?", fr: "Quel ton, et quelle longueur ?" },
    label: { en: "Tone and length", fr: "Ton et longueur" },
  },
  learner: {
    id: "learner",
    ask: {
      en: "Who is the explanation for, and what do they already know?",
      fr: "Pour qui est l'explication, et que sait déjà cette personne ?",
    },
    label: { en: "Who it is for, and what they know", fr: "Pour qui, et ce qui est déjà connu" },
  },
  tool: {
    id: "tool",
    ask: {
      en: "With which device, tool, or software?",
      fr: "Avec quel appareil, quel outil ou quel logiciel ?",
    },
    label: { en: "Device, tool, or software", fr: "Appareil, outil ou logiciel" },
  },
  purpose: {
    id: "purpose",
    ask: { en: "What will it be used for?", fr: "À quoi cela va-t-il servir ?" },
    label: { en: "What it is for", fr: "À quoi cela va servir" },
  },
  budget: {
    id: "budget",
    ask: { en: "What is your budget?", fr: "Quel est votre budget ?" },
    label: { en: "Budget", fr: "Budget" },
  },
  tastes: {
    id: "tastes",
    ask: {
      en: "Who is it for, and what do they like?",
      fr: "Pour qui est-ce, et qu'est-ce qui plaît ?",
    },
    label: { en: "Who it is for, and what they like", fr: "Pour qui, et ce qui plaît" },
  },
  means: {
    id: "means",
    ask: {
      en: "Which budget, time, or equipment do you have?",
      fr: "Quel budget, quel temps ou quel matériel avez-vous ?",
    },
    label: { en: "Budget, time, equipment", fr: "Budget, temps, matériel" },
  },
  avoid: {
    id: "avoid",
    ask: { en: "What should be avoided?", fr: "Que faut-il éviter ?" },
    label: { en: "To avoid", fr: "À éviter" },
  },
  business: {
    id: "business",
    ask: {
      en: "Which business is it for, and who are its customers?",
      fr: "Pour quelle activité, et qui sont les clients ?",
    },
    label: { en: "Business and customers", fr: "Activité et clients" },
  },
  knows: {
    id: "knows",
    ask: {
      en: "What must it know: prices, delays, opening hours, rules, usual requests?",
      fr: "Que doit-il savoir : prix, délais, horaires, règles, demandes courantes ?",
    },
    label: { en: "What it must know", fr: "Ce qu'il doit savoir" },
  },
  never: {
    id: "never",
    ask: {
      en: "What must it never do, and when does a person take over (which contact)?",
      fr: "Que ne doit-il jamais faire, et quand une personne prend-elle le relais (quel contact) ?",
    },
    label: { en: "Never do, and when a person takes over", fr: "Jamais, et relais par une personne" },
  },
  goal: {
    id: "goal",
    ask: {
      en: "Which result do you want, in figures, and by when?",
      fr: "Quel résultat voulez-vous, en chiffres, et pour quand ?",
    },
    label: { en: "Result wanted, and date", fr: "Résultat voulu, et date" },
  },
  resources: {
    id: "resources",
    ask: {
      en: "Which budget, people, and assets do you have, and what do you refuse to do?",
      fr: "Quel budget, quelles personnes et quels atouts avez-vous, et que refusez-vous de faire ?",
    },
    label: { en: "Means, assets, and refusals", fr: "Moyens, atouts et refus" },
  },
  decides: {
    id: "decides",
    ask: {
      en: "Who will read it, what must they do next, and what worries them?",
      fr: "Qui va le lire, que doit faire cette personne ensuite, et qu'est-ce qui l'inquiète ?",
    },
    label: { en: "Reader, next step, and worries", fr: "Lecteur, suite attendue et inquiétudes" },
  },
  content: {
    id: "content",
    ask: {
      en: "Which facts, figures, dates, and conditions must be in it?",
      fr: "Quels faits, chiffres, dates et conditions faut-il y mettre ?",
    },
    label: { en: "Facts, figures, dates, conditions", fr: "Faits, chiffres, dates, conditions" },
  },
  form: {
    id: "form",
    ask: {
      en: "Which length and tone, and what is to be avoided or left out?",
      fr: "Quelle longueur et quel ton, et que faut-il éviter ou exclure ?",
    },
    label: { en: "Length, tone, and what to avoid", fr: "Longueur, ton et choses à éviter" },
  },
  runs: {
    id: "runs",
    ask: {
      en: "Which language and version, where does it run, and what is allowed (libraries)?",
      fr: "Quel langage et quelle version, où le code tourne-t-il, et qu'est-ce qui est permis (bibliothèques) ?",
    },
    label: { en: "Language, place, and what is allowed", fr: "Langage, lieu et choses permises" },
  },
  data: {
    id: "data",
    ask: {
      en: "What comes in (names, formats, an example), and what must come out?",
      fr: "Qu'est-ce qui entre (noms, formats, un exemple), et que doit-il en sortir ?",
    },
    label: { en: "Input and expected output", fr: "Entrée et résultat attendu" },
  },
  edges: {
    id: "edges",
    ask: {
      en: "Which rules must it follow, and what about errors and special cases?",
      fr: "Quelles règles doit-il suivre, et que faire des erreurs et des cas particuliers ?",
    },
    label: { en: "Rules, errors, and special cases", fr: "Règles, erreurs et cas particuliers" },
  },
  labels: {
    id: "labels",
    ask: {
      en: "Which labels, and what does each one mean?",
      fr: "Quelles étiquettes, et que veut dire chacune ?",
    },
    label: { en: "Labels and their meaning", fr: "Étiquettes et leur sens" },
  },
  unsure: {
    id: "unsure",
    ask: {
      en: "What to do with a doubtful case, or one that fits nowhere?",
      fr: "Que faire d'un cas douteux, ou qui n'entre nulle part ?",
    },
    label: { en: "Doubtful cases", fr: "Cas douteux" },
  },
  fields: {
    id: "fields",
    ask: {
      en: "Which pieces of information exactly, and written how (dates, amounts, units)?",
      fr: "Quelles informations exactement, et écrites comment (dates, montants, unités) ?",
    },
    label: { en: "Information wanted, and its form", fr: "Informations voulues, et leur forme" },
  },
  missing: {
    id: "missing",
    ask: {
      en: "What to do when one is missing, or appears twice?",
      fr: "Que faire si l'une manque, ou apparaît deux fois ?",
    },
    label: { en: "When one is missing or repeated", fr: "Si l'une manque ou se répète" },
  },
} satisfies Record<string, Question>;

const JOB_QUESTIONS: Record<JobId, Question[]> = {
  assistant: [QUESTION.business, QUESTION.knows, QUESTION.never],
  strategy: [QUESTION.business, QUESTION.goal, QUESTION.resources],
  document: [QUESTION.decides, QUESTION.content, QUESTION.form],
  content: [QUESTION.decides, QUESTION.content, QUESTION.form],
  code: [QUESTION.runs, QUESTION.data, QUESTION.edges],
};

const OPEN_KINDS: TaskKind[] = ["general", "analysis", "writing"];
/** A long request has already said most of it. */
const LONG_REQUEST = 60;

const PICKS =
  /(?<!\p{L})(?:quel(?:le)?s?\s[^.?!]{0,60}(?:acheter|choisir|prendre)|(?:which|what)\s[^.?!]{0,60}(?:buy|get|choose|pick))(?!\p{L})/iu;
const EXPLAINS =
  /(?<!\p{L})(?:expliqu\p{L}*|explain(?:ing)?|c'est quoi|comment (?:fonctionne|marche)\p{L}*|how do(?:es)?\s[^.?!]{1,60}\swork)(?!\p{L})/iu;
/** "Explique comment faire", unlike "comment ça marche". */
const SHOWS_HOW = /(?<!\p{L})(?:comment (?:\p{L}+er|\p{L}+ir|\p{L}+re)|how to)(?!\p{L})/iu;
const IDEAS = /(?<!\p{L})(?:id[ée]es?|ideas?)(?!\p{L})/iu;
const NAMES = /(?<!\p{L})(?:noms?|titres?|slogans?|names?|titles?)(?!\p{L})/iu;
/** Texts sent to someone the person knows, with facts only the person has. */
const PERSONAL_TEXT =
  /(?<!\p{L})(?:messages?|sms|textos?|(?:e-?)?mails?|courriels?|lettres?|letters?|annonces?|ads?|listings?|posts?|publications?|discours|speech(?:es)?|toasts?|invitations?|excuses?|apolog\p{L}+|r[ée]clamations?|complaints?|cv|resumes?|bio(?:graphie|graphy)?|profils?|profiles?|avis|reviews?|remerciements?|thank[- ]you|condol[ée]ances|condolences|cartes?|cards?|v(?:œ|oe)ux)(?!\p{L})/iu;
const PLANS =
  /(?<!\p{L})(?:pr[ée]par\p{L}*|prepar\p{L}*|organi[sz]\p{L}*|planifi\p{L}*|plan(?:ning|s)?|programmes?|programs?|menus?|voyages?|vacances|trips?|travel|schedules?|routines?|apprendre|learn\p{L}*|commencer|d[ée]buter|start\p{L}*|lancer|launch\p{L}*|budget)(?!\p{L})/iu;
/** The person speaks of their own case, or asks how to do something. */
const OWN_CASE =
  /(?<!\p{L})(?:je|j'\p{L}+|m[aeo]n?|mes|m'\p{L}+|nous|nos|notre|comment|i|i'm|my|me|we|our|how (?:do|can|to|should))(?!\p{L})/iu;
const DECIDES = /(?<!\p{L})(?:que faire|should|what to do)(?!\p{L})/iu;
/** "Aide-moi", "tell me": the person asks for something, and says nothing of their case. */
const ASKING = /(?<!\p{L})(?:\p{L}+-(?:moi|nous)|(?:tell|give|show|help) (?:me|us))(?!\p{L})/giu;

/** Two or three questions that suit the task, or none when it does not depend on who asks. */
export function questionsFor(task: string): Question[] {
  const text = task.trim().replaceAll("’", "'");
  const kind = detectTaskKind(text);
  const job = jobOf(text);
  if (job && text.split(/\s+/).length <= LONG_REQUEST && !namesSource(text)) {
    return JOB_QUESTIONS[job];
  }
  if (sortsNoText(text)) {
    return kind === "classification"
      ? [QUESTION.labels, QUESTION.unsure]
      : [QUESTION.fields, QUESTION.missing];
  }
  if (
    text === "" ||
    !OPEN_KINDS.includes(kind) ||
    text.split(/\s+/).length > LONG_REQUEST ||
    namesSource(text) ||
    asksForCode(text) ||
    reworksText(text)
  ) {
    return [];
  }
  if (kind === "writing") {
    return PERSONAL_TEXT.test(text)
      ? [QUESTION.reader, QUESTION.facts, QUESTION.tone]
      : [QUESTION.occasion, QUESTION.tone];
  }
  const ownCase = OWN_CASE.test(text.replace(ASKING, ""));
  if (PICKS.test(text)) return [QUESTION.purpose, QUESTION.budget, QUESTION.matters];
  if (kind === "analysis") {
    return ownCase || DECIDES.test(text)
      ? [QUESTION.situation, QUESTION.tried, QUESTION.matters]
      : [QUESTION.situation, QUESTION.matters];
  }
  if (EXPLAINS.test(text)) {
    // Not told which phone it was, a model explained the wrong one.
    return SHOWS_HOW.test(text)
      ? [QUESTION.learner, QUESTION.tool]
      : [QUESTION.learner, QUESTION.purpose];
  }
  if (IDEAS.test(text)) {
    return NAMES.test(text)
      ? [QUESTION.tastes, QUESTION.avoid]
      : [QUESTION.tastes, QUESTION.means, QUESTION.avoid];
  }
  if (PLANS.test(text)) return [QUESTION.start, QUESTION.time, QUESTION.limits];
  // "Tell me a joke", "list the planets": the answer is the same for everyone.
  return ownCase ? [QUESTION.situation, QUESTION.tried, QUESTION.matters] : [];
}

/** Work holds more facts than a few words: prices, delays, rules. */
export function asksAtLength(task: string): boolean {
  return jobOf(task) !== null || sortsNoText(task);
}

/** The id of the field that holds the answer. */
export function questionField(id: string): string {
  return `field-question-${id}`;
}

/** The answers that go with the task as it is now, one per line. */
export function detailLines(spec: PromptSpec): string[] {
  if (!spec.details) return [];
  // Where the answer has room for a list of prices, one per line, it stays a list.
  const lineBreak = asksAtLength(spec.task) ? tx(spec.locale, "; ", " ; ") : " ";
  const clean = (value?: string) =>
    value?.trim().replace(/\s*\n\s*/g, lineBreak).replace(/\s+/g, " ") ?? "";
  const line = (label: string, answer: string) =>
    `- ${label}${spec.locale === "fr" ? " :" : ":"} ${answer}`;
  const asked = questionsFor(spec.task);
  const known = new Set(asked.map(({ id }) => id));
  const lines: string[] = [];
  // Supplied context is the case itself (for extraction, often the text to
  // read): it must reach the prompt even when no question matches it.
  const context = clean(spec.details.context);
  if (context) lines.push(line(tx(spec.locale, "Context", "Contexte"), context));
  for (const { id, label } of asked) {
    const answer = clean(spec.details[id]);
    if (answer) lines.push(line(label[spec.locale], answer));
  }
  // Anything else the caller supplied (fields wanted, limits, …) is kept
  // under its own name instead of being silently dropped.
  for (const [id, value] of Object.entries(spec.details)) {
    if (id === "context" || known.has(id)) continue;
    const answer = clean(value);
    if (!answer) continue;
    const label =
      id === "fields"
        ? tx(spec.locale, "Fields wanted", "Champs voulus")
        : id.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());
    lines.push(line(label, answer));
  }
  return lines;
}

/** What the prompt says of the person's case, or nothing when no question was answered. */
export function detailsText(spec: PromptSpec): string {
  const lines = detailLines(spec);
  if (lines.length === 0) return "";
  return lines.join("\n");
}

export function detailsTitle(locale: Locale): string {
  return tx(locale, "Details", "Détails");
}

/** Changes the task. Answers and values given for another request must not follow it. */
export function withTask(spec: PromptSpec, task: string): PromptSpec {
  if ((!spec.details && !spec.cases) || sameRequest(spec.task, task)) return { ...spec, task };
  return { ...spec, task, details: undefined, cases: undefined };
}

function sameRequest(before: string, after: string): boolean {
  const [a, b] = [before.trim(), after.trim()];
  const shorter = Math.min(a.length, b.length);
  if (shorter === 0) return false;
  let start = 0;
  while (start < shorter && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < shorter - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  return (start + end) * 2 >= shorter;
}
