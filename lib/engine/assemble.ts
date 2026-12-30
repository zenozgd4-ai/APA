import { detectTaskKind, namesSource } from "./detect";
import { onlyLinks } from "./sources";
import { TECHNIQUE_MAP } from "./techniques";
import { tx } from "./text";
import type { PartId } from "./accents";
import type { Locale, PromptSpec, TechniqueId } from "./types";

export type PromptSection = {
  id: string;
  /** Parts of the engine that wrote this section. */
  parts: PartId[];
  text: string;
};

const REASONING: TechniqueId[] = ["cot", "tot", "selfConsistency"];

function section(title: string, body: string): string {
  return `## ${title}\n${body.trim()}`;
}

/** `lastStep` is for the step that ends a chain: its output goes to the reader, not to a next step. */
export function assemblePrompt(spec: PromptSpec, lastStep = false): string {
  return assembleSections(spec, lastStep)
    .map((block) => block.text)
    .join("\n\n");
}

export function assembleSections(spec: PromptSpec, lastStep = false): PromptSection[] {
  const locale = spec.locale;
  const blocks: PromptSection[] = [];
  const add = (id: string, parts: PartId[], text: string) => {
    blocks.push({ id, parts, text });
  };
  const enabled = new Set(spec.techniques);

  add("intro", [],
    tx(
      locale,
      "# Advanced engineered prompt\nTreat this as a directed task. Follow the sections below and do not cross the constraints.",
      "# Prompt avancé\nTraitez ceci comme une tâche dirigée. Suivez les sections ci-dessous et ne dépassez pas les contraintes.",
    ),
  );

  if (enabled.has("role") && spec.role.trim()) {
    add("role", ["role"],section(tx(locale, "Role", "Rôle"), spec.role.trim()));
  }

  if (enabled.has("meta")) {
    add("meta", ["meta"],
      section(
        tx(locale, "Meta-prompt", "Méta-prompt"),
        tx(
          locale,
          "First work out, silently, what the task really asks for: the goal, the reader and the expected result. Write nothing about this step.",
          "Cernez d'abord, en silence, ce que la tâche demande vraiment : le but, le lecteur et le résultat attendu. N'écrivez rien de cette étape.",
        ),
      ),
    );
  }

  add("task", ["task"],
    section(
      tx(locale, "Task", "Tâche"),
      spec.task.trim() || tx(locale, "[Write the task here]", "[Écrivez la tâche ici]"),
    ),
  );

  if (enabled.has("rag")) {
    const attached = spec.documents.filter((doc) => doc.body.trim());
    const docs = attached.filter((doc) => !onlyLinks(doc.body));
    const sites = attached.filter((doc) => onlyLinks(doc.body));
    if (docs.length > 0) {
      const body = docs
        .map(
          (doc, index) =>
            `### ${tx(locale, "Source", "Source")} ${index + 1}: ${doc.title.trim() || tx(locale, "Untitled", "Sans titre")}\n${doc.body.trim()}`,
        )
        .join("\n\n");
      add("rag", ["rag"],
        section(
          tx(locale, "Retrieved sources", "Sources récupérées"),
          `${body}\n\n${tx(
            locale,
            "Rely on these sources first. Cite the source number for every material claim. If a fact is not in the sources, say so.",
            "Appuyez-vous d'abord sur ces sources. Citez le numéro de source pour chaque affirmation importante. Si un fait n'y figure pas, dites-le.",
          )}`,
        ),
      );
    }
    if (sites.length > 0) {
      add("sites", ["rag"],
        section(
          tx(locale, "Pages to consult", "Pages à consulter"),
          `${sites.map((doc) => doc.body.trim()).join("\n\n")}\n\n${siteInstructions(spec)}`,
        ),
      );
    }
    if (attached.length === 0) {
      add("rag", ["rag"],
        section(
          tx(locale, "Retrieved sources", "Sources récupérées"),
          tx(
            locale,
            "No document is attached. If the task contains the text to use, rely on it. Otherwise, say which document is missing.",
            "Aucun document n'est joint. Si la tâche contient le texte à utiliser, appuyez-vous dessus. Sinon, dites quel document il manque.",
          ),
        ),
      );
    }
  }

  if (enabled.has("fewShot")) {
    const examples = spec.examples.filter(
      (example) => example.input.trim() && example.output.trim(),
    );
    const body =
      examples.length === 0
        ? tx(
            locale,
            "No examples were added yet. Follow the output shape in the output section.",
            "Aucun exemple n'a encore été ajouté. Suivez la forme de sortie indiquée dans la section de sortie.",
          )
        : examples
            .map(
              (example, index) =>
                `${tx(locale, "Example", "Exemple")} ${index + 1}\n${tx(locale, "Input", "Entrée")}: ${example.input.trim()}\n${tx(locale, "Output", "Sortie")}: ${example.output.trim()}`,
            )
            .join("\n\n") +
          "\n\n" +
          tx(
            locale,
            "These examples only show the form: their names, numbers, dates and amounts are made up. Never reuse them. If the task does not give a piece of information, write in its place that it is to be filled in, for example [phone], or leave the field empty if the format requires it.",
            "Ces exemples montrent seulement la forme : leurs noms, numéros, dates et montants sont fictifs. Ne les reprenez jamais. Si la tâche ne donne pas une information, écrivez à sa place qu'elle est à compléter, par exemple [téléphone], ou laissez le champ vide si le format l'exige.",
          );
    add("fewShot", ["fewShot"],section(tx(locale, "Pattern examples", "Exemples de forme"), body));
  }

  const reasoning: string[] = [];
  if (enabled.has("cot")) {
    reasoning.push(
      tx(
        locale,
        "Think step by step. Number the steps and keep them short: one idea or one calculation each, with no repetition. Then give the final result.",
        "Raisonnez étape par étape. Numérotez les étapes et gardez-les courtes : une idée ou un calcul chacune, sans répétition. Donnez ensuite le résultat final.",
      ),
    );
    if (hasFigures(spec)) reasoning.push(exactFigures(locale));
  }
  if (enabled.has("tot")) {
    reasoning.push(
      tx(
        locale,
        `Explore ${spec.totBranches} distinct reasoning paths. For each path: the idea, strengths, weaknesses, and a score out of 10. After comparing them, pick one path and justify the choice.`,
        `Explorez ${spec.totBranches} pistes de raisonnement distinctes. Pour chaque piste : l'idée, les forces, les faiblesses et une note sur 10. Après comparaison, retenez une piste et justifiez le choix.`,
      ),
    );
  }
  if (enabled.has("selfConsistency")) {
    reasoning.push(
      tx(
        locale,
        `Produce ${spec.consistencyRuns} independent attempts. Compare them, drop contradictions, keep the most consistent answer, and report the agreement level.`,
        `Produisez ${spec.consistencyRuns} essais indépendants. Comparez-les, écartez les contradictions, gardez la réponse la plus cohérente et indiquez le niveau d'accord.`,
      ),
    );
  }
  if (reasoning.length > 0) {
    add("reasoning", REASONING.filter((id) => enabled.has(id)),
      section(tx(locale, "Reasoning protocol", "Protocole de raisonnement"), reasoning.join("\n")),
    );
  }

  if (enabled.has("chaining")) {
    add("chaining", ["chaining"],
      section(
        tx(locale, "Chaining note", "Note de chaînage"),
        lastStep
          ? tx(
              locale,
              "This is the last step of a chain. Give only its result, ready to use. The notes from earlier steps are there to help you write it: do not repeat them.",
              "Ceci est la dernière étape d'une chaîne. Donnez seulement son résultat, prêt à utiliser. Les notes des étapes précédentes vous aident à l'écrire : ne les recopiez pas.",
            )
          : tx(
              locale,
              "This task is one step in a chain. Complete only this step, and return an output that can feed the next step without extra commentary.",
              "Cette tâche est une étape d'une chaîne. Terminez uniquement cette étape et renvoyez une sortie utilisable par l'étape suivante, sans commentaire superflu.",
            ),
      ),
    );
  }

  if (enabled.has("constraints")) {
    const rules = spec.constraints.map((rule) => rule.trim()).filter(Boolean);
    if (rules.length > 0) {
      add("constraints", ["constraints"],
        section(
          tx(locale, "Constraints and guardrails", "Contraintes et garde-fous"),
          rules.map((rule, index) => `${index + 1}. ${rule}`).join("\n"),
        ),
      );
    }
  }

  if (enabled.has("structured")) {
    add("structured", ["structured"],section(tx(locale, "Output format", "Format de sortie"), formatInstructions(spec)));
  }

  const used = spec.techniques
    .map((id) => TECHNIQUE_MAP[id]?.code)
    .filter(Boolean)
    .join(" · ");
  add("used", [],
    section(
      tx(locale, "Enabled techniques", "Techniques activées"),
      used || tx(locale, "No advanced techniques enabled.", "Aucune technique avancée n'est activée."),
    ),
  );

  return blocks;
}

/**
 * Taken for documents, bare addresses made models answer "I do not know": there was nothing in
 * them to read. The same prompt also goes to tools that cannot open a page, so it covers both.
 */
function siteInstructions(spec: PromptSpec): string {
  const { locale } = spec;
  if (namesSource(spec.task)) {
    return tx(
      locale,
      "If you can open these pages, rely on them and give the page address after each fact taken from it. If you cannot open them, do not guess what they say: name the passage that is missing.",
      "Si vous pouvez ouvrir ces pages, appuyez-vous dessus et donnez l'adresse de la page après chaque fait qui en vient. Si vous ne pouvez pas les ouvrir, ne devinez pas leur contenu : dites quel passage il manque.",
    );
  }
  return tx(
    locale,
    'These are addresses, not provided documents. If you can open these pages, read them first and give the page address after each fact taken from it. Fill in the rest from your own knowledge: write "to be checked" after each figure or recent fact that does not come from a page you read, and say which of these sites to check it on.',
    "Ce sont des adresses, pas des documents fournis. Si vous pouvez ouvrir ces pages, lisez-les d'abord et donnez l'adresse de la page après chaque fait qui en vient. Complétez avec vos connaissances : écrivez « à vérifier » après chaque chiffre ou fait récent qui ne vient pas d'une page lue, et dites sur lequel de ces sites le contrôler.",
  );
}

/**
 * The answer comes first and stays short. When steps are asked for it comes last instead:
 * a model that states a result before working it out has to guess it.
 */
function answerPlace(spec: PromptSpec): string {
  const { locale } = spec;
  if (REASONING.some((id) => spec.techniques.includes(id))) {
    return tx(
      locale,
      'Keep the working short, then end with a line starting with "Answer:" that gives the final answer. Add nothing after it.',
      "Gardez le raisonnement court, puis terminez par une ligne « Réponse : » qui donne la réponse finale. N'ajoutez rien après.",
    );
  }
  // A text is there to be copied: anything around it has to be deleted by hand.
  if (detectTaskKind(spec.task) === "writing") {
    return tx(
      locale,
      "Start directly with the requested text, ready to copy. Write nothing else, before or after.",
      "Commencez directement par le texte demandé, prêt à copier. N'écrivez rien d'autre, ni avant ni après.",
    );
  }
  const first = tx(
    locale,
    "Start with the final answer, with no introduction. Keep it short: add only what helps to understand or check it.",
    "Commencez par la réponse finale, sans introduction. Restez court : ajoutez seulement ce qui aide à la comprendre ou à la vérifier.",
  );
  if (!hasFigures(spec)) return first;
  return `${first} ${tx(
    locale,
    "If it takes a calculation, do that first, one operation per line, and round only the final result.",
    "Si elle demande un calcul, faites-le d'abord, une opération par ligne, et n'arrondissez que le résultat final.",
  )}`;
}

/** A task with figures may hide a sum, even when it reads like a plain question. */
function hasFigures(spec: PromptSpec): boolean {
  return (spec.task.match(/\d+/g)?.length ?? 0) >= 2;
}

/**
 * Rounding a unit price before multiplying it is enough to miss the right total, and models
 * asked for exact values switched to fractions, which they added up wrongly.
 */
function exactFigures(locale: Locale): string {
  return tx(
    locale,
    "For a calculation, write one operation per line, in decimal numbers, with at least four decimals where needed. Round only the final result, even if a rule asks for a set number of decimals.",
    "Pour un calcul, écrivez une opération par ligne, en nombres décimaux, avec au moins quatre décimales s'il le faut. N'arrondissez que le résultat final, même si une règle demande un nombre de décimales.",
  );
}

function formatInstructions(spec: PromptSpec): string {
  const shape = shapeInstructions(spec);
  // Valid JSON has no room for a sentence before or after it.
  return spec.outputFormat === "json" ? shape : `${answerPlace(spec)}\n${shape}`;
}

function shapeInstructions(spec: PromptSpec): string {
  const locale = spec.locale;
  switch (spec.outputFormat) {
    case "json":
      return tx(
        locale,
        `Return only valid JSON, with no preface and no Markdown. Follow this schema:\n${spec.jsonSchema.trim()}`,
        `Renvoyez uniquement du JSON valide, sans préambule ni Markdown. Suivez ce schéma :\n${spec.jsonSchema.trim()}`,
      );
    case "table":
      return tx(
        locale,
        "Return a table with clear column headers. One row per item. Add prose outside the table only for a short note if needed.",
        "Renvoyez un tableau avec des en-têtes clairs. Une ligne par élément. Ajoutez du texte hors tableau seulement pour une courte note si besoin.",
      );
    case "list":
      return tx(
        locale,
        "Return a numbered list. Each item is one complete sentence.",
        "Renvoyez une liste numérotée. Chaque élément est une phrase complète.",
      );
    case "markdown":
      return tx(
        locale,
        "Write in Markdown. Use short headings only if the answer has several parts.",
        "Écrivez en Markdown. Mettez des titres courts seulement si la réponse a plusieurs parties.",
      );
    default:
      return tx(locale, "Answer in clear, direct prose.", "Répondez en prose claire et directe.");
  }
}

export function assembleNaive(task: string, locale: Locale): string {
  return task.trim() || tx(locale, "[Task]", "[Tâche]");
}
