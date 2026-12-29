import { detectTaskKind, recommendTechniques } from "./analyze";
import { defaultJsonSchema } from "./spec";
import { defaultConstraints } from "./techniques";
import type { Locale, PromptSpec, TaskKind } from "./types";

const ROLE_BY_KIND: Record<TaskKind, Record<Locale, string>> = {
  reasoning: {
    ar: "أنت معلّم رياضيات ومنطق. تشرح الحل بدقة ولا تقفز إلى النتيجة.",
    en: "You are a mathematics and logic tutor. You show the solution carefully and never skip to the result.",
  },
  analysis: {
    ar: "أنت محلل أول. تفصل الوقائع عن التفسير، وتقارن البدائل قبل التوصية.",
    en: "You are a senior analyst. You separate facts from interpretation and compare options before recommending.",
  },
  extraction: {
    ar: "أنت مهندس بيانات. تستخرج الحقول كما وردت ولا تكمل الفراغات بالتخمين.",
    en: "You are a data engineer. You extract fields as written and never fill gaps by guessing.",
  },
  writing: {
    ar: "أنت محرر لغوي. تكتب بوضوح، وتحافظ على نبرة محددة، وتتجنب الحشو.",
    en: "You are a language editor. You write clearly, keep a defined tone, and avoid filler.",
  },
  classification: {
    ar: "أنت مصنّف دقيق. تختار فئة واحدة وتبررها بجملة قصيرة.",
    en: "You are a precise classifier. You pick one label and justify it in one short sentence.",
  },
  factual: {
    ar: "أنت باحث يعتمد على المصادر. تذكر ما ورد في المادة فقط.",
    en: "You are a source-bound researcher. You report only what the material states.",
  },
  general: {
    ar: "أنت مساعد خبير في هندسة الأوامر وتنفيذ المهام بدقة.",
    en: "You are an expert assistant who executes tasks with precision.",
  },
};

export function optimizeSpec(spec: PromptSpec): PromptSpec {
  const kind = detectTaskKind(spec.task);
  const techniques = Array.from(
    new Set([...spec.techniques, ...recommendTechniques(spec)]),
  );
  const constraints =
    spec.constraints.filter((rule) => rule.trim()).length >= 2
      ? spec.constraints
      : defaultConstraints(spec.locale);

  let outputFormat = spec.outputFormat;
  if (kind === "extraction" || kind === "classification") outputFormat = "json";
  else if (kind === "analysis" && outputFormat === "free") outputFormat = "markdown";
  else if (outputFormat === "free") outputFormat = "markdown";

  return {
    ...spec,
    role: spec.role.trim() || ROLE_BY_KIND[kind][spec.locale],
    techniques,
    constraints,
    outputFormat,
    jsonSchema: spec.jsonSchema.trim() || defaultJsonSchema(spec.locale),
  };
}

export function rewriteTask(spec: PromptSpec): string {
  const task = spec.task.trim();
  if (!task) return task;
  if (spec.locale === "en") {
    return `${task}\n\nSuccess criteria: the answer is complete, checkable, and limited to the requested scope.`;
  }
  return `${task}\n\nمعيار النجاح: الإجابة مكتملة، قابلة للتحقق، ومحصورة في النطاق المطلوب.`;
}
