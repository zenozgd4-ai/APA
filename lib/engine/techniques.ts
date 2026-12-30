import type { Locale, TechniqueId } from "./types";

export type Technique = {
  id: TechniqueId;
  code: string;
  name: Record<Locale, string>;
  summary: Record<Locale, string>;
  when: Record<Locale, string>;
  example: Record<Locale, string>;
};

export const TECHNIQUES: Technique[] = [
  {
    id: "cot",
    code: "CoT",
    name: { en: "Chain-of-Thought", fr: "Raisonnement pas à pas" },
    summary: {
      en: "Asks the model to show its reasoning before the final answer.",
      fr: "Demande au modèle d'exposer son raisonnement avant la réponse finale.",
    },
    when: {
      en: "Math, logic, and multi-step analysis.",
      fr: "Calcul, logique et analyse en plusieurs étapes.",
    },
    example: {
      en: "Solve this problem step by step and explain each step.",
      fr: "Résolvez ce problème étape par étape et expliquez chaque étape.",
    },
  },
  {
    id: "fewShot",
    code: "Few-shot",
    name: { en: "Few-Shot Prompting", fr: "Prompt avec exemples" },
    summary: {
      en: "Shows concrete input/output examples before the real question.",
      fr: "Montre des exemples concrets d'entrée et de sortie avant la vraie question.",
    },
    when: {
      en: "When style, labels, or output shape must stay consistent.",
      fr: "Quand le style, les labels ou la forme de sortie doivent rester stables.",
    },
    example: {
      en: "Example 1: input … output … then the real question.",
      fr: "Exemple 1 : entrée … sortie … puis la vraie question.",
    },
  },
  {
    id: "role",
    code: "Role",
    name: { en: "Role Prompting", fr: "Attribution de rôle" },
    summary: {
      en: "Opens the prompt by assigning a clear expert role.",
      fr: "Ouvre le prompt en attribuant un rôle d'expert clair.",
    },
    when: {
      en: "Specialized work that needs a professional lens.",
      fr: "Travail spécialisé qui demande un regard professionnel.",
    },
    example: {
      en: "You are a macroeconomist. Analyze the current situation…",
      fr: "Vous êtes macroéconomiste. Analysez la situation actuelle…",
    },
  },
  {
    id: "chaining",
    code: "Chain",
    name: { en: "Prompt Chaining", fr: "Chaînage de prompts" },
    summary: {
      en: "Splits a hard task into sequential prompts, each feeding the next.",
      fr: "Découpe une tâche difficile en prompts successifs, chacun alimentant le suivant.",
    },
    when: {
      en: "When this prompt is one step of a chain. The Chains page adds it for you.",
      fr: "Quand ce prompt est une étape d'une chaîne. La page Chaînes l'ajoute pour vous.",
    },
    example: {
      en: "First extract facts, then analyze, then write the recommendation.",
      fr: "D'abord extraire les faits, puis analyser, puis rédiger la recommandation.",
    },
  },
  {
    id: "tot",
    code: "ToT",
    name: { en: "Tree of Thoughts", fr: "Arbre de pensées" },
    summary: {
      en: "Explores several reasoning paths, scores them, then picks the best.",
      fr: "Explore plusieurs pistes de raisonnement, les note, puis retient la meilleure.",
    },
    when: {
      en: "Complex decisions with more than one plausible path.",
      fr: "Décisions complexes avec plusieurs pistes plausibles.",
    },
    example: {
      en: "Propose 3 paths, score each, then commit to the strongest.",
      fr: "Proposez 3 pistes, notez chacune, puis retenez la plus solide.",
    },
  },
  {
    id: "selfConsistency",
    code: "SC",
    name: { en: "Self-Consistency", fr: "Auto-cohérence" },
    summary: {
      en: "Generates several answers and keeps the most consistent one.",
      fr: "Produit plusieurs réponses et conserve la plus cohérente.",
    },
    when: {
      en: "When reliability matters more than a single fast reply.",
      fr: "Quand la fiabilité compte plus qu'une réponse unique et rapide.",
    },
    example: {
      en: "Answer independently 5 times, then keep the most consistent result.",
      fr: "Répondez 5 fois de façon indépendante, puis gardez le résultat le plus cohérent.",
    },
  },
  {
    id: "constraints",
    code: "Guard",
    name: { en: "Constraints & Guardrails", fr: "Contraintes et garde-fous" },
    summary: {
      en: "Sets explicit rules for what the answer may and may not do.",
      fr: "Fixe des règles explicites sur ce que la réponse peut ou ne peut pas faire.",
    },
    when: {
      en: "Any task that needs accuracy or a ban on invention.",
      fr: "Toute tâche qui exige de la précision ou interdit l'invention.",
    },
    example: {
      en: "Answer only from the given information. If unsure, say you do not know.",
      fr: "Répondez uniquement à partir des informations fournies. En cas de doute, dites que vous ne savez pas.",
    },
  },
  {
    id: "structured",
    code: "Schema",
    name: { en: "Structured Output", fr: "Sortie structurée" },
    summary: {
      en: "Forces a fixed shape such as JSON, a table, or a list.",
      fr: "Impose une forme fixe comme du JSON, un tableau ou une liste.",
    },
    when: {
      en: "When the result will be parsed, compared, or stored.",
      fr: "Quand le résultat sera analysé, comparé ou stocké.",
    },
    example: {
      en: "Return a JSON object with only the specified fields.",
      fr: "Renvoyez un objet JSON avec uniquement les champs demandés.",
    },
  },
  {
    id: "meta",
    code: "Meta",
    name: { en: "Meta-Prompting", fr: "Méta-prompt" },
    summary: {
      en: "Asks the model to refine the prompt before answering.",
      fr: "Demande au modèle d'améliorer le prompt avant de répondre.",
    },
    when: {
      en: "When the task is vague and needs a sharper formulation.",
      fr: "Quand la tâche est vague et doit être reformulée.",
    },
    example: {
      en: "Before answering, propose a better wording of this question, then answer it.",
      fr: "Avant de répondre, proposez une meilleure formulation de cette question, puis répondez.",
    },
  },
  {
    id: "rag",
    code: "RAG",
    name: { en: "RAG-style Prompting", fr: "Prompt ancré sur des sources" },
    summary: {
      en: "Places source documents inside the prompt so the model grounds on them.",
      fr: "Place des documents sources dans le prompt pour que le modèle s'y appuie.",
    },
    when: {
      en: "When the answer must follow supplied material, not general knowledge.",
      fr: "Quand la réponse doit suivre le matériel fourni, pas les connaissances générales.",
    },
    example: {
      en: "Use only the documents below, and cite the source title for each claim.",
      fr: "Utilisez uniquement les documents ci-dessous, et citez le titre de la source pour chaque affirmation.",
    },
  },
];

export const TECHNIQUE_MAP = Object.fromEntries(
  TECHNIQUES.map((technique) => [technique.id, technique]),
) as Record<TechniqueId, Technique>;

/** Older default rules that made models refuse plain questions. Saved prompts may still hold them. */
export const RETIRED_RULES: Record<Locale, string> = {
  en: "Answer only from the information provided in this prompt.",
  fr: "Répondez uniquement à partir des informations fournies dans ce prompt.",
};

export function defaultConstraints(locale: Locale): string[] {
  if (locale === "fr") {
    return [
      "Si un texte ou un document est fourni, répondez uniquement à partir de lui. Sinon, utilisez vos connaissances.",
      "N'inventez pas de faits, de chiffres, de noms ou de citations.",
      "Si vous n'êtes pas sûr, dites : je ne sais pas.",
      "Séparez les faits des inférences.",
    ];
  }
  return [
    "If a text or document is provided, answer only from it. Otherwise, use your own knowledge.",
    "Do not invent facts, numbers, names, or citations.",
    "If you are not sure, say: I do not know.",
    "Separate facts from inferences.",
  ];
}
