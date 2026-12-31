import { plainRequest } from "./analyze";
import { asksForCode, asksToTranslate, detectTaskKind, reworksText } from "./detect";
import { askedForm, hasFigures } from "./request";
import { RETIRED_RULES, defaultConstraints } from "./techniques";
import type { Locale, PromptSpec, TaskKind } from "./types";

type Wording = Record<Locale, string>;

const RULE = {
  stayWithText: {
    en: "Answer only from the text provided. If a point is not in it, say so in one sentence instead of guessing.",
    fr: "Répondez uniquement à partir du texte fourni. Si un point n'y figure pas, dites-le en une phrase au lieu de deviner.",
  },
  exactAnswer: {
    en: "Give the exact answer asked for: the name, the date, or the figure with its unit.",
    fr: "Donnez la réponse exacte demandée : le nom, la date ou le chiffre avec son unité.",
  },
  noInvention: {
    en: "Do not invent facts, figures, names, or quotes. If you are not sure of something, say so where it appears.",
    fr: "N'inventez ni fait, ni chiffre, ni nom, ni citation. Si vous n'êtes pas sûr d'un point, dites-le à cet endroit.",
  },
  noFalseFact: {
    en: "Do not invent any fact: no made-up figure, reference, or quote. If you are not sure of a point, say so in a few words.",
    fr: "N'inventez aucun fait : ni chiffre, ni référence, ni citation. Si vous n'êtes pas sûr d'un point, dites-le en quelques mots.",
  },
  concrete: {
    en: "Be concrete: steps, orders of magnitude, and examples that fit the situation described. Leave out advice that would suit anyone.",
    fr: "Soyez concret : étapes, ordres de grandeur et exemples adaptés à la situation décrite. Écartez les conseils valables pour tout le monde.",
  },
  goalMet: {
    en: "Reach the goal asked for with the figures given: budget, time, distance, number of people. Before you answer, check that quantities are realistic and that totals add up.",
    fr: "Atteignez le but demandé avec les chiffres donnés : budget, durée, distance, nombre de personnes. Avant de répondre, vérifiez que les quantités sont réalistes et que les totaux sont justes.",
  },
  usualCase: {
    en: "If the request leaves something open, take the most common case and say which in one line, instead of asking questions.",
    fr: "Si la demande laisse un point ouvert, prenez le cas le plus courant et dites-le en une ligne, au lieu de poser des questions.",
  },
  namedReader: {
    en: "Speak directly to the person named in the request: words they use, one image from daily life, and examples they may really come across.",
    fr: "Parlez directement à la personne citée dans la demande : ses mots, une image de la vie courante et des exemples qu'elle peut vraiment rencontrer.",
  },
  severalIdeas: {
    en: "Give several ideas that are really different, each with enough detail to carry it out.",
    fr: "Donnez plusieurs idées vraiment différentes, chacune avec assez de détails pour la réaliser.",
  },
  wellChosen: {
    en: "Choose what suits the situation described best, not the first thing that comes to mind.",
    fr: "Choisissez ce qui convient le mieux à la situation décrite, pas la première idée venue.",
  },
  dependsOn: {
    en: "If the answer depends on something the request does not say, give the answer for each case: “if…, then…”. Otherwise, take a clear position.",
    fr: "Si la réponse dépend d'un point que la demande ne précise pas, donnez la réponse pour chaque cas : « si…, alors… ». Sinon, prenez une position claire.",
  },
  upToDate: {
    en: "Do not invent any figure, rule, or reference. For a law, a rate, or a price, say that it may have changed and where to check it. If you are not sure of a point, say so in a few words.",
    fr: "N'inventez ni chiffre, ni règle, ni référence. Pour une loi, un taux ou un prix, dites que cela a pu changer et où le vérifier. Si vous n'êtes pas sûr d'un point, dites-le en quelques mots.",
  },
  leaveBlank: {
    en: "Use only the information given and invent none. If a detail the text cannot do without is missing or uncertain, leave it to be filled in, in square brackets.",
    fr: "Utilisez seulement les informations données, sans en inventer. S'il manque un détail indispensable ou s'il est incertain, laissez-le à compléter entre crochets.",
  },
  plainWords: {
    en: "Choose the tone that suits the reader and serves the purpose of the text. Write as a real person would: concrete words, natural sentences, no filler.",
    fr: "Choisissez le ton qui convient au lecteur et qui sert le but du texte. Écrivez comme une vraie personne : mots concrets, phrases naturelles, aucun remplissage.",
  },
  faithful: {
    en: "Stay true to the text given: add nothing, distort nothing, invent nothing. If you are not sure of a passage, keep its original idea.",
    fr: "Restez fidèle au texte donné : n'ajoutez, ne déformez et n'inventez rien. Si vous n'êtes pas sûr d'un passage, gardez son idée d'origine.",
  },
  otherLanguage: {
    en: "Write the result in the language asked for, except for what the task asks to keep as it is. Keep the meaning, the tone, and the figures, and invent nothing. If a word is uncertain, take its most common meaning.",
    fr: "Écrivez le résultat dans la langue demandée, sauf ce que la tâche demande de garder tel quel. Gardez le sens, le ton et les chiffres, sans rien inventer. Si un mot est incertain, prenez son sens le plus courant.",
  },
  natural: {
    en: "The result must read as if it had been written that way from the start, for its reader.",
    fr: "Le résultat doit se lire comme s'il avait été écrit ainsi dès le départ, pour son lecteur.",
  },
  realCode: {
    en: "Do not invent a function or a library. If you are not sure that one exists, say so.",
    fr: "N'inventez ni fonction ni bibliothèque. Si vous n'êtes pas sûr qu'elle existe, dites-le.",
  },
  completeCode: {
    en: "Give complete code that works as it is, including for empty, missing, or duplicate values. Add one short example of use.",
    fr: "Donnez un code complet, qui marche tel quel, y compris pour une valeur vide, absente ou en double. Ajoutez un court exemple d'utilisation.",
  },
  asWritten: {
    en: "Copy each value as it is written. Do not work out or invent one that is missing.",
    fr: "Relevez chaque valeur telle qu'elle est écrite. Ne déduisez pas et n'inventez pas celle qui manque.",
  },
  markMissing: {
    en: "If a value is missing or uncertain, say so in its place: null in JSON, “not given” elsewhere.",
    fr: "Si une valeur manque ou est incertaine, signalez-le à sa place : null en JSON, « non indiqué » ailleurs.",
  },
  oneLabel: {
    en: "Give each item one label only, taken from the labels provided. Do not invent others.",
    fr: "Donnez une seule étiquette à chaque élément, parmi celles fournies. N'en inventez pas d'autre.",
  },
  mainPoint: {
    en: "If you are not sure between two labels, go by the main point of the message.",
    fr: "Si vous n'êtes pas sûr entre deux étiquettes, suivez l'idée principale du message.",
  },
  allGivens: {
    en: "Use every figure and condition given, with its unit. Do not invent any; if one is missing or uncertain, say so.",
    fr: "Utilisez toutes les données et conditions de l'énoncé, avec leur unité. N'en inventez pas ; s'il en manque une ou si elle est incertaine, dites-le.",
  },
  checkResult: {
    en: "Before the final answer, work backwards: start from your result and check that it leads to every figure and condition given.",
    fr: "Avant la réponse finale, refaites le chemin à l'envers : partez de votre résultat et vérifiez qu'il redonne chaque chiffre et chaque condition de l'énoncé.",
  },
} satisfies Record<string, Wording>;

/** For a short request sent almost as it is: written as the person who asks would say it. */
const LIGHT = {
  mySituation: {
    en: "Fit the answer to my situation, and leave out advice that does not work or carries a risk.",
    fr: "Adaptez la réponse à ma situation, et écartez les conseils qui ne marchent pas ou présentent un risque.",
  },
  realFigures: {
    en: "Check that quantities are realistic and that totals add up.",
    fr: "Vérifiez que les quantités sont réalistes et que les totaux sont justes.",
  },
  eachCase: {
    en: "If it depends on my situation, give the answer for each case.",
    fr: "Si cela dépend de ma situation, donnez la réponse pour chaque cas.",
  },
  sayUnsure: {
    en: "Do not invent anything: if you are not sure of a point, or if a figure or a rule may have changed, say so where it appears.",
    fr: "N'inventez rien : si vous n'êtes pas sûr d'un point, ou si un chiffre ou une règle a pu changer, dites-le à cet endroit.",
  },
  myBlanks: {
    en: "Invent nothing about my situation: leave in square brackets what is missing or uncertain.",
    fr: "N'inventez rien sur ma situation : laissez entre crochets ce qui manque ou reste incertain.",
  },
  nothingElse: {
    en: "Do not invent anything else about my situation.",
    fr: "N'inventez rien d'autre sur ma situation.",
  },
  // Without it, these sentences came back as headings in the answer.
  unsaid: {
    en: "Follow these instructions without mentioning them.",
    fr: "Suivez ces consignes sans en parler.",
  },
} satisfies Record<string, Wording>;

/** "Explain to my mother", "explique à un enfant de 8 ans": the answer is for that person. */
const PEOPLE =
  "(?:enfants?|ados?|adolescente?s?|élèves?|étudiante?s?|débutante?s?|novices?|clients?|clientes?|patiente?s?|personnes?|adultes?|collègues?|parents?|amie?s?|voisine?s?|seniors?|child|children|kids?|teens?|teenagers?|students?|beginners?|customers?|patients?|persons?|adults?|colleagues?|friends?|neighbou?rs?|(?:\\d+|\\p{L}+)[- ]year[- ]old)";
const NAMED_READER = new RegExp(
  `(?<!\\p{L})(?:expliqu\\p{L}*|explain(?:ing)?)(?:(?!\\s(?:comment|pourquoi|how|why)\\s)[^.?!]){0,80}?\\s(?:à|to)\\s(?:(?:m[aeo]n?|mes|my)\\s\\p{L}|(?:une?|des|an?)\\s(?:\\p{L}+\\s)?${PEOPLE}(?!\\p{L}))`,
  "iu",
);

const RULES_BY_KIND: Record<TaskKind, Wording[]> = {
  reasoning: [RULE.allGivens, RULE.checkResult],
  analysis: [RULE.upToDate, RULE.concrete, RULE.dependsOn],
  extraction: [RULE.asWritten, RULE.markMissing],
  classification: [RULE.oneLabel, RULE.mainPoint],
  writing: [RULE.leaveBlank, RULE.plainWords],
  factual: [RULE.exactAnswer, RULE.noInvention],
  general: [RULE.noFalseFact, RULE.concrete, RULE.usualCase],
};

const IDEAS = /(?<!\p{L})(?:id[ée]es?|ideas?)(?!\p{L})/iu;

function lightRulesOf(task: string, kind: TaskKind): Wording[] {
  if (kind === "writing") return [LIGHT.myBlanks, LIGHT.unsaid];
  if (kind === "analysis") return [LIGHT.eachCase, LIGHT.sayUnsure, LIGHT.unsaid];
  return [
    NAMED_READER.test(task) ? RULE.namedReader : LIGHT.mySituation,
    ...(IDEAS.test(task) ? [RULE.severalIdeas] : []),
    ...(hasFigures(task) ? [LIGHT.realFigures] : []),
    LIGHT.sayUnsure,
    LIGHT.unsaid,
  ];
}

function rulesOf(spec: PromptSpec, kind: TaskKind): Wording[] {
  if (kind === "writing" && reworksText(spec.task)) {
    return [asksToTranslate(spec.task) ? RULE.otherLanguage : RULE.faithful, RULE.natural];
  }
  if (kind === "general") {
    if (asksForCode(spec.task)) return [RULE.realCode, RULE.completeCode];
    // "In one sentence" leaves no room for steps, examples, or a remark.
    if (askedForm(spec.task) === "own") return [RULE.noFalseFact, RULE.wellChosen];
    return [
      RULE.noFalseFact,
      ...(hasFigures(spec.task) ? [RULE.goalMet] : []),
      NAMED_READER.test(spec.task) ? RULE.namedReader : RULE.concrete,
      IDEAS.test(spec.task) ? RULE.severalIdeas : RULE.usualCase,
    ];
  }
  return RULES_BY_KIND[kind];
}

/** The rules that help this task. The others only lengthen the prompt, or work against it. */
export function rulesFor(spec: PromptSpec, light = true): string[] {
  const kind = detectTaskKind(spec.task);
  if (light && plainRequest(spec)) {
    return lightRulesOf(spec.task, kind).map((rule) => rule[spec.locale]);
  }
  const rules = rulesOf(spec, kind);
  const withText =
    ["factual", "analysis", "general"].includes(kind) &&
    spec.documents.some((doc) => doc.body.trim());
  return (withText ? [RULE.stayWithText, ...rules] : rules).map((rule) => rule[spec.locale]);
}

/**
 * Once the person has described their case, one rule is enough: the others made the answers
 * stiffer, with blanks to fill in, and judged worse. The visitor's own rules stay.
 */
export function rulesForKnownCase(spec: PromptSpec): string[] {
  const ours = engineRules().flatMap((rule) => [rule.en, rule.fr]);
  const own = spec.constraints.map((rule) => rule.trim()).filter((rule) => rule && !ours.includes(rule));
  return [...own, LIGHT.nothingElse[spec.locale]];
}

/** Every rule the engine writes, in both languages. */
export function engineRules(): Wording[] {
  const [en, fr] = [defaultConstraints("en"), defaultConstraints("fr")];
  return [
    ...en.map((rule, index) => ({ en: rule, fr: fr[index] })),
    RETIRED_RULES,
    ...Object.values(RULE),
    ...Object.values(LIGHT),
  ];
}

/** Was this prompt optimized as a short request, and left without any other part since? */
export function isLight(spec: PromptSpec): boolean {
  const own = Object.values(LIGHT).flatMap((rule: Wording) => Object.values(rule));
  return (
    spec.techniques.every((id) => id === "constraints" || id === "structured") &&
    spec.constraints.some((rule) => own.includes(rule.trim())) &&
    plainRequest(spec)
  );
}
