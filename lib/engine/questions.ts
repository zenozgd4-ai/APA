import { asksForCode, detectTaskKind, namesSource, reworksText } from "./detect";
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
} satisfies Record<string, Question>;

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

/** The id of the field that holds the answer. */
export function questionField(id: string): string {
  return `field-question-${id}`;
}

/** The answers that go with the task as it is now, one per line. */
export function detailLines(spec: PromptSpec): string[] {
  if (!spec.details) return [];
  return questionsFor(spec.task).flatMap(({ id, label }) => {
    const answer = spec.details?.[id]?.trim().replace(/\s+/g, " ");
    if (!answer) return [];
    return [`- ${label[spec.locale]}${spec.locale === "fr" ? " :" : ":"} ${answer}`];
  });
}

/** What the prompt says of the person's case, or nothing when no question was answered. */
export function detailsText(spec: PromptSpec): string {
  const lines = detailLines(spec);
  if (lines.length === 0) return "";
  return `${lines.join("\n")}\n\n${tx(
    spec.locale,
    "Take all of this into account in the answer.",
    "Tenez compte de tout cela dans la réponse.",
  )}`;
}

export function detailsTitle(locale: Locale): string {
  return tx(locale, "What you need to know", "Ce qu'il faut savoir");
}

/** Changes the task. Answers given for another request must not follow it. */
export function withTask(spec: PromptSpec, task: string): PromptSpec {
  if (!spec.details || sameRequest(spec.task, task)) return { ...spec, task };
  return { ...spec, task, details: undefined };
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
