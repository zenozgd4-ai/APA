import { assemblePrompt } from "./assemble";
import { detailsText, detailsTitle } from "./questions";
import { namesSource } from "./detect";
import { withAllParts } from "./optimize";
import { cloneSpec } from "./spec";
import { tx } from "./text";
import type { AssembledChainStep, ChainStep, Locale, PromptSpec } from "./types";

const PREVIOUS_OUTPUT = "<<<PREVIOUS_OUTPUT>>>";

export function defaultChain(locale: Locale): ChainStep[] {
  if (locale === "fr") {
    return [
      {
        id: "step-extract",
        title: "Extraire",
        instruction:
          "Relevez les faits, les contraintes et les questions ouvertes dans la tâche ci-dessus, et dans les sources s'il y en a. N'analysez pas encore.",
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
          "Rédigez le résultat demandé par la tâche, en vous appuyant sur l'analyse précédente. Si c'est une recommandation, citez les faits qui l'appuient.",
      },
    ];
  }
  return [
    {
      id: "step-extract",
      title: "Extract",
      instruction:
        "List the facts, constraints, and open questions found in the task above, and in the sources if there are any. Do not analyze yet.",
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
        "Write the result the task asks for, based on the previous analysis. If it is a recommendation, cite the facts that support it.",
    },
  ];
}

/** Earlier wordings of the first step: whoever changed another step has them saved. */
const RETIRED_INSTRUCTIONS = [
  "Extract the facts, constraints, and open questions from the source material. Do not analyze yet.",
  "Extrayez les faits, les contraintes et les questions ouvertes du matériel source. N'analysez pas encore.",
];

/** Brings a saved step up to date, unless the visitor wrote it. */
export function renewStep(step: ChainStep, locale: Locale): ChainStep {
  return RETIRED_INSTRUCTIONS.includes(step.instruction.trim())
    ? { ...step, instruction: defaultChain(locale)[0].instruction }
    : step;
}

export function assembleChain(
  current: PromptSpec,
  steps: ChainStep[],
): AssembledChainStep[] {
  const spec = withAllParts(current);
  const details = detailsText(spec);
  return steps.map((step, index) => {
    const stepSpec = cloneSpec(spec);
    stepSpec.techniques = Array.from(new Set([...stepSpec.techniques, "chaining"]));
    const previous =
      index === 0
        ? firstStepNote(spec)
        : tx(
            spec.locale,
            `Here is the output of the previous step, to work from:\n<previous_step>\n${PREVIOUS_OUTPUT}\n</previous_step>`,
            `Voici la sortie de l'étape précédente, comme base de travail :\n<etape_precedente>\n${PREVIOUS_OUTPUT}\n</etape_precedente>`,
          );

    // With the text of the step in it, the task no longer calls for the same questions.
    stepSpec.details = undefined;
    stepSpec.task = [
      spec.task.trim(),
      details && `${detailsTitle(spec.locale)}${tx(spec.locale, ":", " :")}\n${details}`,
      "",
      tx(
        spec.locale,
        `Step ${index + 1}: ${step.title}`,
        `Étape ${index + 1} : ${step.title}`,
      ),
      step.instruction.trim(),
      previous,
    ]
      .filter((line) => line !== "")
      .join("\n");

    return {
      ...step,
      prompt: assemblePrompt(stepSpec, index === steps.length - 1),
    };
  });
}

/**
 * Sent to look for "sources" when none was given, models asked for a document in place of working,
 * and every later step then repeated that something was missing.
 */
function firstStepNote(spec: PromptSpec): string {
  if (spec.documents.some((doc) => doc.body.trim()) || namesSource(spec.task)) {
    return tx(
      spec.locale,
      "This is the first step. Use the original task and sources.",
      "Ceci est la première étape. Utilisez la tâche et les sources d'origine.",
    );
  }
  return tx(
    spec.locale,
    "This is the first step. Everything you have is in this message: do not ask for another document.",
    "Ceci est la première étape. Tout ce que vous avez est dans ce message : ne réclamez pas d'autre document.",
  );
}

export function fillPreviousOutput(prompt: string, output: string): string {
  // A function, because "$&" and "$$" in a plain replacement string are rewritten.
  return prompt.replace(PREVIOUS_OUTPUT, () => output);
}
