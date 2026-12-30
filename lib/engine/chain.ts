import { assemblePrompt } from "./assemble";
import { cloneSpec } from "./spec";
import { tx } from "./text";
import type { AssembledChainStep, ChainStep, Locale, PromptSpec } from "./types";

export function defaultChain(locale: Locale): ChainStep[] {
  if (locale === "fr") {
    return [
      {
        id: "step-extract",
        title: "Extraire",
        instruction:
          "Extrayez les faits, les contraintes et les questions ouvertes du matériel source. N'analysez pas encore.",
      },
      {
        id: "step-analyze",
        title: "Analyser",
        instruction:
          "En vous appuyant uniquement sur les faits extraits à l'étape précédente, comparez les options et identifiez la conclusion la plus solide.",
      },
      {
        id: "step-deliver",
        title: "Livrer",
        instruction:
          "Rédigez la recommandation finale à partir de l'analyse précédente. Gardez-la structurée et citez les faits qui l'appuient.",
      },
    ];
  }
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

export function assembleChain(
  spec: PromptSpec,
  steps: ChainStep[],
): AssembledChainStep[] {
  return steps.map((step, index) => {
    const stepSpec = cloneSpec(spec);
    stepSpec.techniques = Array.from(new Set([...stepSpec.techniques, "chaining"]));
    const previous =
      index === 0
        ? tx(
            spec.locale,
            "This is the first step. Use the original task and sources.",
            "Ceci est la première étape. Utilisez la tâche et les sources d'origine.",
          )
        : tx(
            spec.locale,
            `The input to this step is the output of the previous step "${steps[index - 1]?.title ?? ""}". Use it as given.`,
            `L'entrée de cette étape est la sortie de l'étape précédente « ${steps[index - 1]?.title ?? ""} ». Utilisez-la telle quelle.`,
          );

    stepSpec.task = [
      spec.task.trim(),
      "",
      tx(
        spec.locale,
        `Step ${index + 1}: ${step.title}`,
        `Étape ${index + 1} : ${step.title}`,
      ),
      step.instruction.trim(),
      previous,
      index === 0
        ? ""
        : tx(
            spec.locale,
            "Place the previous step output inside the block:\n<<<PREVIOUS_OUTPUT>>>",
            "Placez la sortie de l'étape précédente dans le bloc :\n<<<PREVIOUS_OUTPUT>>>",
          ),
    ]
      .filter((line) => line !== "")
      .join("\n");

    return {
      ...step,
      prompt: assemblePrompt(stepSpec),
    };
  });
}

const PREVIOUS_OUTPUT = "<<<PREVIOUS_OUTPUT>>>";

export function fillPreviousOutput(prompt: string, output: string): string {
  // A function, because "$&" and "$$" in a plain replacement string are rewritten.
  return prompt.replace(PREVIOUS_OUTPUT, () => output);
}
