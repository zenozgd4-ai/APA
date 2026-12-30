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

export function assemblePrompt(spec: PromptSpec): string {
  return assembleSections(spec)
    .map((block) => block.text)
    .join("\n\n");
}

export function assembleSections(spec: PromptSpec): PromptSection[] {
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
          "Before the final answer: restate the task in the clearest form, list missing assumptions, then answer using the improved wording.",
          "Avant la réponse finale : reformulez la tâche le plus clairement possible, listez les hypothèses manquantes, puis répondez selon la formulation améliorée.",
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
    const docs = spec.documents.filter((doc) => doc.body.trim());
    const body =
      docs.length === 0
        ? tx(
            locale,
            "No source documents are attached yet. Do not rely on unverified general knowledge.",
            "Aucun document source n'est encore joint. Ne vous appuyez pas sur des connaissances générales non vérifiées.",
          )
        : docs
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
            .join("\n\n");
    add("fewShot", ["fewShot"],section(tx(locale, "Pattern examples", "Exemples de forme"), body));
  }

  const reasoning: string[] = [];
  if (enabled.has("cot")) {
    reasoning.push(
      tx(
        locale,
        "Think step by step. Number the steps, explain why each step follows, then give the final result in its own section.",
        "Raisonnez étape par étape. Numérotez les étapes, expliquez pourquoi chacune suit, puis donnez le résultat final dans une section séparée.",
      ),
    );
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
        tx(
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

function formatInstructions(spec: PromptSpec): string {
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
        "Return a numbered list. Each item is one complete sentence. Put the conclusion in the last item.",
        "Renvoyez une liste numérotée. Chaque élément est une phrase complète. Placez la conclusion dans le dernier élément.",
      );
    case "markdown":
      return tx(
        locale,
        "Return Markdown: a result heading, then sections, then a conclusion. Keep headings short.",
        "Renvoyez du Markdown : un titre de résultat, puis des sections, puis une conclusion. Gardez des titres courts.",
      );
    default:
      return tx(locale, "Answer in clear, direct prose.", "Répondez en prose claire et directe.");
  }
}

export function assembleNaive(task: string, locale: Locale): string {
  return task.trim() || tx(locale, "[Task]", "[Tâche]");
}
