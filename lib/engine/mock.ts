import { detectTaskKind } from "./analyze";
import { tx } from "./text";
import type { PromptSpec } from "./types";

export function mockRun(spec: PromptSpec, assembled: string): string {
  const locale = spec.locale;
  const kind = detectTaskKind(spec.task);
  const sample = tx(locale, "Local sample", "Exemple local");

  if (spec.techniques.includes("structured") && spec.outputFormat === "json") {
    if (locale === "fr") {
      return JSON.stringify(
        {
          mode: sample,
          tache: spec.task.slice(0, 180),
          type: kind,
          reponse:
            "Ceci est un résultat d'exemple qui montre la forme de sortie structurée. Connectez une clé de modèle réelle pour une réponse en direct.",
          confiance: "basse",
          preuves: spec.documents.map((doc) => doc.title).filter(Boolean),
          inconnues: ["Aucun modèle externe n'a été appelé pendant cette exécution"],
        },
        null,
        2,
      );
    }
    return JSON.stringify(
      {
        mode: sample,
        task: spec.task.slice(0, 180),
        kind,
        answer:
          "This is a sample result that shows the structured output shape. Connect a real model key for a live answer.",
        confidence: "low",
        evidence: spec.documents.map((doc) => doc.title).filter(Boolean),
        unknowns: ["No external model was called in this run"],
      },
      null,
      2,
    );
  }

  const lines: string[] = [];
  lines.push(`## ${sample}`);
  lines.push(
    tx(
      locale,
      "No external model was called. This simulation shows how the engineered prompt steers the answer.",
      "Aucun modèle externe n'a été appelé. Cette simulation montre comment le prompt avancé oriente la réponse.",
    ),
  );

  if (spec.techniques.includes("meta")) {
    lines.push(tx(locale, "### Improved wording", "### Formulation améliorée"));
    lines.push(
      spec.task.trim() || tx(locale, "The task is empty.", "La tâche est vide."),
    );
  }

  if (spec.techniques.includes("cot")) {
    lines.push(tx(locale, "### Steps", "### Étapes"));
    lines.push(
      tx(
        locale,
        "1. Name the ask and its scope.\n2. Collect givens from the task and sources.\n3. Carry out the solution or analysis.\n4. Recheck the constraints before the conclusion.",
        "1. Nommer la demande et son périmètre.\n2. Recueillir les données de la tâche et des sources.\n3. Réaliser la solution ou l'analyse.\n4. Revérifier les contraintes avant la conclusion.",
      ),
    );
  }

  if (spec.techniques.includes("tot")) {
    lines.push(tx(locale, "### Paths", "### Pistes"));
    for (let i = 1; i <= spec.totBranches; i += 1) {
      lines.push(
        tx(
          locale,
          `- Path ${i}: an alternative reading of the task, sample score ${6 + (i % 3)}/10.`,
          `- Piste ${i} : une lecture alternative de la tâche, note d'exemple ${6 + (i % 3)}/10.`,
        ),
      );
    }
  }

  if (spec.techniques.includes("selfConsistency")) {
    lines.push(tx(locale, "### Consistency", "### Cohérence"));
    lines.push(
      tx(
        locale,
        `${spec.consistencyRuns} sample attempts were compared. Sample agreement: ${spec.consistencyRuns - 1}/${spec.consistencyRuns}.`,
        `${spec.consistencyRuns} essais d'exemple ont été comparés. Accord de l'exemple : ${spec.consistencyRuns - 1}/${spec.consistencyRuns}.`,
      ),
    );
  }

  if (spec.techniques.includes("rag") && spec.documents.length > 0) {
    lines.push(tx(locale, "### From sources", "### D'après les sources"));
    lines.push(
      spec.documents
        .map(
          (doc) =>
            `- ${doc.title || tx(locale, "Source", "Source")}: ${doc.body.slice(0, 140)}`,
        )
        .join("\n"),
    );
  }

  lines.push(tx(locale, "### Conclusion", "### Conclusion"));
  lines.push(
    tx(
      locale,
      "The prompt is ready for a live run. Check the quality score, then copy it or run it after adding a model key.",
      "Le prompt est prêt pour une exécution réelle. Vérifiez le score de qualité, puis copiez-le ou exécutez-le après avoir ajouté une clé de modèle.",
    ),
  );
  lines.push("");
  lines.push(
    `${tx(locale, "Assembled prompt length: ", "Longueur du prompt assemblé : ")}${assembled.length}`,
  );

  return lines.join("\n");
}
