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
    "احسب",
    "حل",
    "مسألة",
    "برهن",
    "لماذا",
    "خطوة",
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
  ],
  analysis: [
    "حلل",
    "قارن",
    "قيّم",
    "استراتيجية",
    "analyze",
    "compare",
    "evaluate",
    "strategy",
    "tradeoff",
    "recommend",
  ],
  extraction: [
    "استخرج",
    "صنّف",
    "جدول",
    "json",
    "حقول",
    "extract",
    "parse",
    "fields",
    "schema",
    "classify",
  ],
  writing: [
    "اكتب",
    "صغ",
    "رسالة",
    "مقال",
    "write",
    "draft",
    "email",
    "essay",
    "rewrite",
  ],
  classification: [
    "صنّف",
    "فئة",
    "نوع",
    "classify",
    "label",
    "category",
    "sentiment",
  ],
  factual: [
    "ما هو",
    "متى",
    "أين",
    "وثيقة",
    "مصدر",
    "what is",
    "when",
    "according",
    "document",
    "source",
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

function t(locale: Locale, ar: string, en: string): string {
  return locale === "ar" ? ar : en;
}

export function scorePrompt(spec: PromptSpec, assembled: string): PromptScore {
  const locale = spec.locale;
  const kind = detectTaskKind(spec.task);
  const recommended = recommendTechniques(spec);
  const checks: ScoreCheck[] = [
    {
      id: "task",
      label: t(locale, "المهمة واضحة", "Task is stated"),
      passed: spec.task.trim().length >= 12,
      weight: 16,
      hint: t(
        locale,
        "اكتب المهمة بجملة كاملة تحدد المطلوب والنطاق.",
        "Write a full sentence that names the job and its scope.",
      ),
    },
    {
      id: "role",
      label: t(locale, "دور محدد", "Role is assigned"),
      passed: spec.techniques.includes("role") && spec.role.trim().length >= 8,
      weight: 10,
      hint: t(
        locale,
        "عيّن دوراً مهنياً يطابق المهمة.",
        "Assign a professional role that matches the task.",
      ),
    },
    {
      id: "constraints",
      label: t(locale, "قيود صريحة", "Guardrails are explicit"),
      passed:
        spec.techniques.includes("constraints") &&
        spec.constraints.filter((rule) => rule.trim()).length >= 2,
      weight: 14,
      hint: t(
        locale,
        "أضف قاعدتين على الأقل تمنعان الاختلاق وتحددان مصدر الإجابة.",
        "Add at least two rules that ban invention and name the source of truth.",
      ),
    },
    {
      id: "structure",
      label: t(locale, "إخراج منظم", "Output is structured"),
      passed: spec.techniques.includes("structured") && spec.outputFormat !== "free",
      weight: 10,
      hint: t(
        locale,
        "اطلب Markdown أو جدولاً أو JSON حتى تسهل مراجعة النتيجة.",
        "Ask for Markdown, a table, or JSON so the result is easy to inspect.",
      ),
    },
    {
      id: "reasoning",
      label: t(locale, "توجيه لطريقة التفكير", "Reasoning is directed"),
      passed:
        kind === "writing" ||
        spec.techniques.includes("cot") ||
        spec.techniques.includes("tot") ||
        spec.techniques.includes("selfConsistency"),
      weight: 12,
      hint: t(
        locale,
        "للمهام المعقدة فعّل CoT أو ToT أو الاتساق الذاتي.",
        "For hard tasks, enable CoT, ToT, or self-consistency.",
      ),
    },
    {
      id: "examples",
      label: t(locale, "أمثلة عند الحاجة", "Examples when needed"),
      passed:
        !recommended.includes("fewShot") ||
        (spec.techniques.includes("fewShot") &&
          spec.examples.some((example) => example.input.trim() && example.output.trim())),
      weight: 10,
      hint: t(
        locale,
        "أضف مثالاً مكتملاً يوضح شكل الإجابة المطلوب.",
        "Add one complete example that shows the desired answer shape.",
      ),
    },
    {
      id: "grounding",
      label: t(locale, "تأريض بالمصادر", "Grounded in sources"),
      passed:
        !recommended.includes("rag") ||
        (spec.techniques.includes("rag") &&
          spec.documents.some((doc) => doc.body.trim().length > 20)),
      weight: 10,
      hint: t(
        locale,
        "ألصق الوثيقة أو البيانات التي يجب أن يعتمد عليها النموذج.",
        "Paste the document or data the model must rely on.",
      ),
    },
    {
      id: "coverage",
      label: t(locale, "تغطية التقنيات الموصى بها", "Recommended techniques covered"),
      passed: recommended.every((id) => spec.techniques.includes(id)),
      weight: 10,
      hint: t(
        locale,
        "فعّل التقنيات التي يقترحها المحرك لنوع هذه المهمة.",
        "Enable the techniques the engine recommends for this task type.",
      ),
    },
    {
      id: "length",
      label: t(locale, "الأمر مكتمل وغير مفرط", "Prompt is complete, not bloated"),
      passed: assembled.trim().length >= 80 && assembled.trim().length <= 8000,
      weight: 8,
      hint: t(
        locale,
        "الأمر القصير جداً يترك النموذج يخمّن، والطويل جداً يشتته.",
        "A prompt that is too short leaves the model guessing; one that is too long dilutes the task.",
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
    reasoning: { ar: "استدلال", en: "Reasoning" },
    analysis: { ar: "تحليل", en: "Analysis" },
    extraction: { ar: "استخراج", en: "Extraction" },
    writing: { ar: "كتابة", en: "Writing" },
    classification: { ar: "تصنيف", en: "Classification" },
    factual: { ar: "وقائع", en: "Factual" },
    general: { ar: "عامة", en: "General" },
  };
  return labels[kind][locale];
}
