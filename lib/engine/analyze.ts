import { TECHNIQUES } from "./techniques";
import type {
  Locale,
  PromptScore,
  PromptSpec,
  ScoreCheck,
  TaskKind,
  TechniqueId,
} from "./types";

const KIND_HINTS: Record<TaskKind, string[]> = {
  reasoning: [
    "solve",
    "calculate",
    "compute",
    "interest",
    "deposit",
    "compound",
    "prove",
    "equation",
    "logic",
    "puzzle",
    "résoudre",
    "calculer",
    "intérêt",
    "équation",
    "dépôt",
  ],
  analysis: [
    "analyze",
    "compare",
    "evaluate",
    "strategy",
    "tradeoff",
    "recommend",
    "analyser",
    "comparer",
    "évaluer",
    "recommander",
    "stratégie",
  ],
  extraction: [
    "extract",
    "parse",
    "fields",
    "schema",
    "classify",
    "extraire",
    "champs",
    "schéma",
  ],
  writing: [
    "write",
    "draft",
    "email",
    "essay",
    "rewrite",
    "écrire",
    "rédiger",
    "courriel",
    "essai",
  ],
  classification: [
    "classify",
    "label",
    "category",
    "sentiment",
    "classer",
    "catégorie",
    "étiquette",
  ],
  factual: [
    "what is",
    "when",
    "according",
    "document",
    "source",
    "selon",
    "quand",
    "où",
  ],
  general: [],
};

export function detectTaskKind(task: string): TaskKind {
  const text = task.toLowerCase();
  let best: TaskKind = "general";
  let bestScore = 0;
  (Object.keys(KIND_HINTS) as TaskKind[]).forEach((kind) => {
    const score = KIND_HINTS[kind].reduce(
      (sum, hint) => sum + (text.includes(hint.toLowerCase()) ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      best = kind;
      bestScore = score;
    }
  });
  return best;
}

export function recommendTechniques(spec: PromptSpec): TechniqueId[] {
  const kind = detectTaskKind(spec.task);
  const recommended = new Set<TechniqueId>(["role", "constraints"]);

  if (kind === "reasoning") {
    recommended.add("cot");
    recommended.add("selfConsistency");
    recommended.add("structured");
  }
  if (kind === "analysis") {
    recommended.add("cot");
    recommended.add("tot");
    recommended.add("chaining");
    recommended.add("structured");
  }
  if (kind === "extraction" || kind === "classification") {
    recommended.add("fewShot");
    recommended.add("structured");
  }
  if (kind === "writing") {
    recommended.add("fewShot");
    recommended.add("meta");
  }
  if (kind === "factual" || spec.documents.some((doc) => doc.body.trim())) {
    recommended.add("rag");
    recommended.add("constraints");
  }
  if (spec.task.trim().length > 280) {
    recommended.add("chaining");
    recommended.add("tot");
  }
  if (spec.examples.some((example) => example.input.trim() && example.output.trim())) {
    recommended.add("fewShot");
  }
  if (!spec.task.trim()) {
    recommended.add("meta");
  }
  return TECHNIQUES.map((technique) => technique.id).filter((id) =>
    recommended.has(id),
  );
}

function t(locale: Locale, en: string, fr: string): string {
  return locale === "fr" ? fr : en;
}

export function scorePrompt(spec: PromptSpec, assembled: string): PromptScore {
  const locale = spec.locale;
  const kind = detectTaskKind(spec.task);
  const recommended = recommendTechniques(spec);
  const checks: ScoreCheck[] = [
    {
      id: "task",
      label: t(locale, "Task is stated", "La tâche est formulée"),
      passed: spec.task.trim().length >= 12,
      weight: 16,
      hint: t(
        locale,
        "Write a full sentence that names the job and its scope.",
        "Écrivez une phrase complète qui nomme la tâche et son périmètre.",
      ),
    },
    {
      id: "role",
      label: t(locale, "Role is assigned", "Un rôle est attribué"),
      passed: spec.techniques.includes("role") && spec.role.trim().length >= 8,
      weight: 10,
      hint: t(
        locale,
        "Assign a professional role that matches the task.",
        "Attribuez un rôle professionnel qui correspond à la tâche.",
      ),
    },
    {
      id: "constraints",
      label: t(locale, "Guardrails are explicit", "Les garde-fous sont explicites"),
      passed:
        spec.techniques.includes("constraints") &&
        spec.constraints.filter((rule) => rule.trim()).length >= 2,
      weight: 14,
      hint: t(
        locale,
        "Add at least two rules that ban invention and name the source of truth.",
        "Ajoutez au moins deux règles qui interdisent l'invention et nomment la source de vérité.",
      ),
    },
    {
      id: "structure",
      label: t(locale, "Output is structured", "La sortie est structurée"),
      passed: spec.techniques.includes("structured") && spec.outputFormat !== "free",
      weight: 10,
      hint: t(
        locale,
        "Ask for Markdown, a table, or JSON so the result is easy to inspect.",
        "Demandez du Markdown, un tableau ou du JSON pour faciliter la relecture.",
      ),
    },
    {
      id: "reasoning",
      label: t(locale, "Reasoning is directed", "Le raisonnement est dirigé"),
      passed:
        kind === "writing" ||
        spec.techniques.includes("cot") ||
        spec.techniques.includes("tot") ||
        spec.techniques.includes("selfConsistency"),
      weight: 12,
      hint: t(
        locale,
        "For hard tasks, enable CoT, ToT, or self-consistency.",
        "Pour les tâches difficiles, activez CoT, ToT ou l'auto-cohérence.",
      ),
    },
    {
      id: "examples",
      label: t(locale, "Examples when needed", "Des exemples si besoin"),
      passed:
        !recommended.includes("fewShot") ||
        (spec.techniques.includes("fewShot") &&
          spec.examples.some((example) => example.input.trim() && example.output.trim())),
      weight: 10,
      hint: t(
        locale,
        "Add one complete example that shows the desired answer shape.",
        "Ajoutez un exemple complet qui montre la forme de réponse attendue.",
      ),
    },
    {
      id: "grounding",
      label: t(locale, "Grounded in sources", "Ancré dans les sources"),
      passed:
        !recommended.includes("rag") ||
        (spec.techniques.includes("rag") &&
          spec.documents.some((doc) => doc.body.trim().length > 20)),
      weight: 10,
      hint: t(
        locale,
        "Paste the document or data the model must rely on.",
        "Collez le document ou les données sur lesquels le modèle doit s'appuyer.",
      ),
    },
    {
      id: "coverage",
      label: t(locale, "Recommended techniques covered", "Techniques recommandées couvertes"),
      passed: recommended.every((id) => spec.techniques.includes(id)),
      weight: 10,
      hint: t(
        locale,
        "Enable the techniques the engine recommends for this task type.",
        "Activez les techniques que le moteur recommande pour ce type de tâche.",
      ),
    },
    {
      id: "length",
      label: t(locale, "Prompt is complete, not bloated", "Le prompt est complet, sans surcharge"),
      passed: assembled.trim().length >= 80 && assembled.trim().length <= 8000,
      weight: 8,
      hint: t(
        locale,
        "A prompt that is too short leaves the model guessing; one that is too long dilutes the task.",
        "Un prompt trop court laisse le modèle deviner ; un prompt trop long dilue la tâche.",
      ),
    },
  ];

  const earned = checks.reduce(
    (sum, check) => sum + (check.passed ? check.weight : 0),
    0,
  );
  const totalWeight = checks.reduce((sum, check) => sum + check.weight, 0);
  return {
    total: Math.round((earned / totalWeight) * 100),
    checks,
    kind,
  };
}

export function kindLabel(kind: TaskKind, locale: Locale): string {
  const labels: Record<TaskKind, Record<Locale, string>> = {
    reasoning: { en: "Reasoning", fr: "Raisonnement" },
    analysis: { en: "Analysis", fr: "Analyse" },
    extraction: { en: "Extraction", fr: "Extraction" },
    writing: { en: "Writing", fr: "Rédaction" },
    classification: { en: "Classification", fr: "Classification" },
    factual: { en: "Factual", fr: "Factuel" },
    general: { en: "General", fr: "Général" },
  };
  return labels[kind][locale];
}
