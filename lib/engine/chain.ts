import { assemblePrompt } from "./assemble";
import { cloneSpec } from "./spec";
import type { AssembledChainStep, ChainStep, Locale, PromptSpec } from "./types";

export function defaultChain(locale: Locale): ChainStep[] {
  if (locale === "en") {
    return [
      {
        id: "step-extract",
        title: "Extract",
        instruction:
          "Extract the facts, constraints, and open questions from the source material. Do not analyze yet.",
      },
      {
        id: "step-analyze",
        title: "Analyze",
        instruction:
          "Using only the extracted facts from the previous step, compare the options and identify the strongest conclusion.",
      },
      {
        id: "step-deliver",
        title: "Deliver",
        instruction:
          "Write the final recommendation from the previous analysis. Keep it structured and cite the supporting facts.",
      },
    ];
  }
  return [
    {
      id: "step-extract",
      title: "استخراج",
      instruction:
        "استخرج الوقائع والقيود والأسئلة المفتوحة من المادة. لا تحلّل بعد.",
    },
    {
      id: "step-analyze",
      title: "تحليل",
      instruction:
        "اعتماداً فقط على وقائع الخطوة السابقة، قارن البدائل وحدّد أقوى استنتاج.",
    },
    {
      id: "step-deliver",
      title: "تسليم",
      instruction:
        "اكتب التوصية النهائية من التحليل السابق. اجعلها منظمة واذكر الوقائع الداعمة.",
    },
  ];
}

export function assembleChain(
  spec: PromptSpec,
  steps: ChainStep[],
): AssembledChainStep[] {
  return steps.map((step, index) => {
    const stepSpec = cloneSpec(spec);
    stepSpec.techniques = Array.from(new Set([...stepSpec.techniques, "chaining"]));
    const previous =
      index === 0
        ? spec.locale === "ar"
          ? "هذه الخطوة الأولى. استخدم المهمة والمصادر الأصلية."
          : "This is the first step. Use the original task and sources."
        : spec.locale === "ar"
          ? `مدخل هذه الخطوة هو ناتج الخطوة السابقة «${steps[index - 1]?.title ?? ""}». استخدمه كما هو.`
          : `The input to this step is the output of the previous step "${steps[index - 1]?.title ?? ""}". Use it as given.`;

    stepSpec.task = [
      spec.task.trim(),
      "",
      spec.locale === "ar" ? `الخطوة ${index + 1}: ${step.title}` : `Step ${index + 1}: ${step.title}`,
      step.instruction.trim(),
      previous,
      index === 0
        ? ""
        : spec.locale === "ar"
          ? "ضع ناتج الخطوة السابقة داخل الكتلة:\n<<<PREVIOUS_OUTPUT>>>"
          : "Place the previous step output inside the block:\n<<<PREVIOUS_OUTPUT>>>",
    ]
      .filter((line) => line !== "")
      .join("\n");

    return {
      ...step,
      prompt: assemblePrompt(stepSpec),
    };
  });
}
