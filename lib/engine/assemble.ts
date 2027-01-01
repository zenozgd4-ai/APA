import { asksForCode, detectTaskKind, namesSource } from "./detect";
import { markPlaces } from "./fields";
import { jobBrief, jobOf, readsOneText } from "./jobs";
import { detailsText, detailsTitle } from "./questions";
import { askedForm, askedLanguage, askedLimits, hasFigures, hasStrictFormat } from "./request";
import { isLight, lightRules, rulesAboutPerson, writtenRules } from "./rules";
import { onlyLinks } from "./sources";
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

/**
 * One step of a chain. It is kept apart from the task: read as part of it, a step that says
 * "write the result" turned a plan into a text to copy, without a single heading.
 */
export type StepText = {
  title: string;
  body: string;
  /** The output of the last step goes to the reader, not to a next step. */
  last: boolean;
};

export function assemblePrompt(spec: PromptSpec, step?: StepText): string {
  return assembleSections(spec, step)
    .map((block) => block.text)
    .join("\n\n");
}

export function assembleSections(spec: PromptSpec, step?: StepText): PromptSection[] {
  if (isLight(spec)) return lightSections(spec);
  const locale = spec.locale;
  const blocks: PromptSection[] = [];
  const add = (id: string, parts: PartId[], text: string) => {
    blocks.push({ id, parts, text });
  };
  const enabled = new Set(spec.techniques);
  const kind = detectTaskKind(spec.task);
  // What the task asks of its answer is for the last step. The others only prepare it.
  const lastStep = step?.last ?? false;
  const preparing = enabled.has("chaining") && !lastStep;

  if (enabled.has("role") && spec.role.trim()) {
    add("role", ["role"],section(tx(locale, "Role", "Rôle"), spec.role.trim()));
  }

  if (enabled.has("meta")) {
    add("meta", ["meta"],
      section(
        tx(locale, "Meta", "Méta"),
        tx(
          locale,
          "Silently work out the goal, reader and expected result. Write nothing about this step.",
          "Cernez en silence le but, le lecteur et le résultat attendu. N'écrivez rien de cette étape.",
        ),
      ),
    );
  }

  if (enabled.has("rag")) {
    const attached = spec.documents.filter((doc) => doc.body.trim());
    const docs = attached.filter((doc) => !onlyLinks(doc.body));
    const sites = attached.filter((doc) => onlyLinks(doc.body));
    if (docs.length > 0) {
      const body = docs
        .map(
          (doc, index) =>
            `### ${tx(locale, `Source ${index + 1}: `, `Source ${index + 1} : `)}${doc.title.trim() || tx(locale, "Untitled", "Sans titre")}\n<source>\n${doc.body.trim()}\n</source>`,
        )
        .join("\n\n");
      add("rag", ["rag"],
        section(
          tx(locale, "Sources", "Sources"),
          `${body}\n\n${sourceInstructions(spec, docs.length)}`,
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
          tx(locale, "Sources", "Sources"),
          tx(
            locale,
            "No document attached: use the text in the task, or say which document is missing.",
            "Aucun document joint : utilisez le texte de la tâche, ou dites quel document il manque.",
          ),
        ),
      );
    }
  }

  add("task", ["task"],
    section(
      tx(locale, "Task", "Tâche"),
      markPlaces(spec.task.trim()) || tx(locale, "[Write the task here]", "[Écrivez la tâche ici]"),
    ),
  );

  const details = detailsText(spec);
  if (details) add("details", ["task"], section(detailsTitle(locale), details));
  if (step) add("step", ["chaining"], section(step.title, step.body));
  const brief = preparing ? "" : jobBrief(spec);
  if (brief) {
    add("brief", ["structured"],
      section(tx(locale, "Good result", "Bon résultat"), brief),
    );
  }

  if (enabled.has("fewShot")) {
    const examples = spec.examples.filter(
      (example) => example.input.trim() && example.output.trim(),
    );
    // With nothing to show, a section about examples is only noise.
    if (examples.length > 0) {
      const body = [
        ...examples.map(
          (example, index) =>
            `${tx(locale, "Example", "Exemple")} ${index + 1}\n${tx(locale, "Input", "Entrée")}: ${example.input.trim()}\n${tx(locale, "Output", "Sortie")}: ${example.output.trim()}`,
        ),
        tx(
          locale,
          "Examples show form only: names, numbers and dates are made up, never reuse them. Missing information: write [phone]-style placeholder, or leave empty if the format requires.",
          "Exemples de forme seulement : noms, numéros et dates fictifs, ne les reprenez jamais. Information manquante : [téléphone] ou champ vide si le format l'exige.",
        ),
      ].join("\n\n");
      add("fewShot", ["fewShot"],
        section(tx(locale, "Examples", "Exemples"), body),
      );
    }
  }

  const reasoning: string[] = [];
  if (enabled.has("cot")) {
    reasoning.push(
      kind === "analysis"
        ? weighing(locale)
        : tx(
            locale,
            "Step by step: numbered, short steps, one idea or calculation each. Then the final result.",
            "Étape par étape : étapes numérotées et courtes, une idée ou un calcul chacune. Puis le résultat final.",
          ),
    );
    if (kind === "reasoning") reasoning.push(startingPoint(spec));
    // In an advice, a sum is a detail: four decimals and a line each would take it over.
    if (kind !== "analysis" && hasFigures(spec.task)) reasoning.push(exactFigures(locale));
  }
  if (enabled.has("tot")) {
    reasoning.push(
      tx(
        locale,
        `Explore ${spec.totBranches} paths: idea, strengths, weaknesses, score /10 each. Pick one and justify.`,
        `Explorez ${spec.totBranches} pistes : idée, forces, faiblesses, note /10 chacune. Retenez-en une et justifiez.`,
      ),
    );
  }
  if (enabled.has("selfConsistency")) {
    reasoning.push(
      tx(
        locale,
        `Produce ${spec.consistencyRuns} independent attempts; keep the most consistent answer, report agreement.`,
        `Produisez ${spec.consistencyRuns} essais indépendants ; gardez la réponse la plus cohérente, indiquez l'accord.`,
      ),
    );
  }
  if (reasoning.length > 0) {
    add("reasoning", REASONING.filter((id) => enabled.has(id)),
      section(tx(locale, "Reasoning", "Raisonnement"), reasoning.join("\n")),
    );
  }

  if (enabled.has("chaining")) {
    add("chaining", ["chaining"],
      section(
        tx(locale, "Chain", "Chaîne"),
        lastStep
          ? tx(
              locale,
              "Last step: give only its result, ready to use, without repeating earlier notes. Give what the original task asks, even if notes advise otherwise (mention that way in two sentences at most).\nBudget/schedule: write the sum under the list (1200 + 300 + 500 = 2000); if over, lower amounts and re-add.",
              "Dernière étape : donnez seulement son résultat, prêt à utiliser, sans recopier les notes. Donnez ce que la tâche d'origine demande, même si les notes conseillent autre chose (signalez cette voie en deux phrases au plus).\nBudget/planning : addition sous la liste (1200 + 300 + 500 = 2000) ; si dépassement, baissez des montants et refaites-la.",
            )
          : tx(
              locale,
              "One chain step: complete only it, output ready for the next step, no extra commentary. Keep the original goal; if blocked, say how to get past it, never swap goals.",
              "Une étape de chaîne : terminez-la seule, sortie prête pour la suivante, sans commentaire superflu. Gardez le but d'origine ; si obstacle, dites comment le lever, sans changer de but.",
            ),
      ),
    );
  }

  if (enabled.has("constraints")) {
    const rules = step || details ? rulesAboutPerson(spec) : writtenRules(spec);
    const stated = new Set(rules.map((rule) => rule.replace(/\.$/, "").toLowerCase()));
    const limits = preparing
      ? []
      : askedLimits(spec.task, kind).filter((limit) => !stated.has(limit.toLowerCase()));
    const lists = [
      limits.length > 0 &&
        `${tx(locale, "From the task, exactly:", "De la tâche, exactement :")}\n${limits.map((limit) => `- ${limit}`).join("\n")}`,
      rules.map((rule, index) => `${index + 1}. ${rule}`).join("\n"),
    ].filter(Boolean);
    if (lists.length > 0) {
      add("constraints", ["constraints"],
        section(tx(locale, "Constraints", "Contraintes"), lists.join("\n\n")),
      );
    }
  }

  if (enabled.has("structured")) {
    add("structured", ["structured"],
      section(
        tx(locale, "Format", "Format"),
        preparing ? notesOnly(locale) : formatInstructions(spec),
      ),
    );
  }

  return blocks;
}

/** The request as it was written, then what helps, in a few plain sentences without headings. */
function lightSections(spec: PromptSpec): PromptSection[] {
  const details = detailsText(spec);
  const rules = lightRules(spec);
  const sections: PromptSection[] = [
    { id: "task", parts: ["task"], text: markPlaces(spec.task.trim()) },
  ];
  if (details) {
    const title = `${detailsTitle(spec.locale)}${tx(spec.locale, ":", " :")}`;
    sections.push({ id: "details", parts: ["task"], text: `${title}\n${details}` });
  }
  if (spec.techniques.includes("structured")) {
    const text =
      spec.outputFormat !== "markdown"
        ? shapeInstructions(spec)
        : jobBrief(spec)
          ? jobBrief(spec)
          : details
          ? answerForKnownCase(spec)
          : "";
    if (text) sections.push({ id: "structured", parts: ["structured"], text });
  }
  if (spec.techniques.includes("constraints") && rules.length > 0) {
    sections.push({ id: "constraints", parts: ["constraints"], text: rules.join("\n") });
  }
  return sections;
}

/** Someone who said what they want needs that text, not a choice of texts. */
function answerForKnownCase({ task, locale }: PromptSpec): string {
  // Told to be "ready to send", a business proposal came back as a short email.
  if (jobOf(task)) {
    return tx(
      locale,
      "Give the whole text, complete and ready to use.",
      "Donnez le texte entier, complet et prêt à l'emploi.",
    );
  }
  if (detectTaskKind(task) !== "writing") return "";
  return tx(locale, "Give a version that is ready to send.", "Donnez une version prête à envoyer.");
}

function notesOnly(locale: Locale): string {
  return tx(
    locale,
    "This step only, as short notes, one per line. The task's length and form apply at the chain's end, not here.",
    "Cette étape seulement, en notes courtes, une par ligne. Longueur et forme de la tâche vaudront à la fin de la chaîne.",
  );
}

function sourceInstructions(spec: PromptSpec, count: number): string {
  const { locale } = spec;
  const kind = detectTaskKind(spec.task);
  const lines = [
    tx(
      locale,
      "Rely on these sources first, read to the end: a later exception can change the answer.",
      "Appuyez-vous d'abord sur ces sources, lues jusqu'au bout : une exception plus loin peut changer la réponse.",
    ),
  ];
  // For a question on a document, the end of the prompt says it already.
  if (!answersFromDocuments(spec)) {
    lines.push(
      tx(
        locale,
        "If a point asked for is not in them, say so.",
        "Si un point demandé n'y figure pas, dites-le.",
      ),
    );
  }
  if (count > 1) {
    lines.push(
      tx(
        locale,
        "If two sources disagree, follow the most recent one and say so.",
        "Si deux sources se contredisent, suivez la plus récente et signalez-le.",
      ),
    );
  }
  // A message to send or a JSON object has no room for references.
  if (spec.outputFormat !== "json" && !["writing", "extraction", "classification"].includes(kind)) {
    lines.push(
      tx(
        locale,
        "Cite [Source 1] after each important fact.",
        "Citez [Source 1] après chaque fait important.",
      ),
    );
  }
  return lines.join(" ");
}

/** Most wrong results come from the start: a figure misread, or a condition left out. */
function startingPoint(spec: PromptSpec): string {
  return hasFigures(spec.task)
    ? tx(
        spec.locale,
        "First say what each figure stands for: before/after discount, per unit/total, per day/hour.",
        "Dites d'abord ce que représente chaque chiffre : avant/après remise, par unité/total, par jour/heure.",
      )
    : tx(
        spec.locale,
        "Start from the strictest condition; drop each possibility at the first condition it breaks.",
        "Partez de la condition la plus stricte ; écartez chaque possibilité dès qu'une condition casse.",
      );
}

/**
 * Numbered steps, as for a sum, filled an analysis and left its conclusion out. Held to two or
 * three points, models skipped the cause that mattered and picked a side too early.
 */
function weighing(locale: Locale): string {
  return tx(
    locale,
    "First, what would change the answer here. Every serious option/cause, likeliest first, how to recognise or check each. Everyday words unless the request is technical.",
    "D'abord, ce qui ferait changer la réponse ici. Toutes les options/causes sérieuses, la plus probable d'abord, comment reconnaître ou vérifier chacune. Mots de tous les jours, sauf demande technique.",
  );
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
      "If you can open these pages, rely on them, address after each fact. If not, never guess: name the missing passage.",
      "Si vous pouvez ouvrir ces pages, appuyez-vous dessus, adresse après chaque fait. Sinon, ne devinez pas : dites quel passage il manque.",
    );
  }
  return tx(
    locale,
    'Addresses, not documents. If you can open them, read first, address after each fact. Rest from your knowledge: "to be checked" after each figure/recent fact not from a read page, naming the site to check.',
    "Des adresses, pas des documents. Si vous pouvez les ouvrir, lisez-les d'abord, adresse après chaque fait. Le reste de vos connaissances : « à vérifier » après chaque chiffre/fait récent hors page lue, en nommant le site à contrôler.",
  );
}

/**
 * The answer comes first and stays short. When steps are asked for it comes last instead:
 * a model that states a result before working it out has to guess it.
 */
function answerPlace(spec: PromptSpec): string {
  const { locale } = spec;
  // A note under a table can say what is uncertain: the shape below allows it.
  if (askedForm(spec.task) === "table" && spec.outputFormat === "table" && !needsWorking(spec)) {
    return tx(
      locale,
      "Start with the table, no introduction.",
      "Commencez par le tableau, sans introduction.",
    );
  }
  // A strict format in the task or details: anything more would break it.
  if (hasStrictFormat([spec.task, ...Object.values(spec.details ?? {})]) && !needsWorking(spec)) {
    return tx(
      locale,
      "Only what the task asks, in the strict format above: nothing before or after.",
      "Seulement ce que la tâche demande, au format strict ci-dessus : rien avant ni après.",
    );
  }
  if (askedForm(spec.task) !== null && !needsWorking(spec)) {
    return tx(
      locale,
      "Only what the task asks, in its form: no introduction, comment, or anything after.",
      "Seulement ce que la tâche demande, dans sa forme : ni introduction, ni commentaire, ni rien après.",
    );
  }
  if (answersFromDocuments(spec)) {
    return tx(
      locale,
      'Note applicable passages first, one line each, including exceptions/recent changes. Calculation next, one operation per line. End with "Answer:" covering every part; where the text is silent, say so.',
      "Relevez d'abord les passages applicables, une ligne chacun, exceptions/changements récents compris. Calcul ensuite, une opération par ligne. Terminez par « Réponse : » couvrant chaque partie ; où le texte se tait, dites-le.",
    );
  }
  if (detectTaskKind(spec.task) === "analysis" && spec.techniques.includes("cot")) {
    return tx(
      locale,
      'End with one short "Conclusion:" answering each question, what to do in order, who can help. Nothing after.',
      "Terminez par une courte « Conclusion : » répondant à chaque question, quoi faire dans l'ordre, qui peut aider. Rien après.",
    );
  }
  if (REASONING.some((id) => spec.techniques.includes(id))) {
    return tx(
      locale,
      'Short working, then end with "Answer:" and the final answer. Nothing after.',
      "Raisonnement court, puis « Réponse : » et la réponse finale. Rien après.",
    );
  }
  // A text is there to be copied: anything around it has to be deleted by hand.
  if (detectTaskKind(spec.task) === "writing") {
    return tx(
      locale,
      "Start with the requested text, ready to copy. Nothing before or after.",
      "Commencez par le texte demandé, prêt à copier. Rien avant ni après.",
    );
  }
  // Asked to stop there, models left out the advice that saves a beginner from trouble.
  if (detectTaskKind(spec.task) === "general" && !asksForCode(spec.task)) {
    return tx(
      locale,
      "Start with the answer, no introduction. Cover the request in detail, add tips preventing usual mistakes. No summary or offer of help.",
      "Commencez par la réponse, sans introduction. Traitez la demande en détail, ajoutez les conseils évitant les erreurs courantes. Ni résumé ni proposition de suite.",
    );
  }
  const first =
    detectTaskKind(spec.task) === "general"
      ? tx(
          locale,
          "Start with the answer, no introduction. Cover the request, then stop: no summary or offer of help.",
          "Commencez par la réponse, sans introduction. Traitez la demande, puis arrêtez-vous : ni résumé ni proposition de suite.",
        )
      : tx(
          locale,
          "Final answer first, no introduction. Short: only what helps understand or check it.",
          "Réponse finale d'abord, sans introduction. Court : seulement ce qui aide à comprendre ou vérifier.",
        );
  if (detectTaskKind(spec.task) === "general" || !hasFigures(spec.task)) return first;
  return `${first} ${tx(
    locale,
    "Calculation first if needed, one operation per line, round only the result.",
    "Calcul d'abord si besoin, une opération par ligne, arrondissez seulement le résultat.",
  )}`;
}

/** Asked to answer first, models guessed before they had read the exception further down. */
function answersFromDocuments(spec: PromptSpec): boolean {
  return (
    detectTaskKind(spec.task) === "factual" &&
    spec.techniques.includes("rag") &&
    spec.documents.some((doc) => doc.body.trim() && !onlyLinks(doc.body))
  );
}

/** The steps of a sum are written out even when the answer has a set form. */
function needsWorking(spec: PromptSpec): boolean {
  return (
    detectTaskKind(spec.task) === "reasoning" &&
    REASONING.some((id) => spec.techniques.includes(id))
  );
}

/**
 * Rounding a unit price before multiplying it is enough to miss the right total, and models
 * asked for exact values switched to fractions, which they added up wrongly.
 */
function exactFigures(locale: Locale): string {
  return tx(
    locale,
    "Calculation: one operation per line, decimals (four where needed), round only the result. Plain text (12 × 3 = 36), no LaTeX.",
    "Calcul : une opération par ligne, décimales (quatre si besoin), arrondissez seulement le résultat. Texte simple (12 × 3 = 36), sans LaTeX.",
  );
}

function formatInstructions(spec: PromptSpec): string {
  if (spec.outputFormat === "markdown" && askedForm(spec.task) === null && readsOneText(spec.task)) {
    return oneTextInstructions(spec);
  }
  const shape = shapeInstructions(spec);
  // Valid JSON has no room for a sentence before or after it.
  if (spec.outputFormat === "json") return shape;
  const language = detectTaskKind(spec.task) === "writing" ? askedLanguage(spec.task) : null;
  return [answerPlace(spec), shape, language].filter(Boolean).join("\n");
}

/**
 * Asked for "one item per line", small models made up other customers to fill the list. Asked for
 * the label alone, they picked it before they had weighed the rules.
 */
function oneTextInstructions({ task, locale }: PromptSpec): string {
  return detectTaskKind(task) === "classification"
    ? tx(
        locale,
        'One text to sort: one short sentence (what it says, rule that applies), then "Label: …".',
        "Un seul texte à classer : une phrase courte (ce qu'il dit, règle applicable), puis « Étiquette : … ».",
      )
    : tx(
        locale,
        "One text to read: one “name: value” line per item asked, same order, nothing else. Calculation first on one line if needed.",
        "Un seul texte à lire : une ligne « nom : valeur » par information demandée, même ordre, rien d'autre. Calcul d'abord sur une ligne si besoin.",
      );
}

function shapeInstructions(spec: PromptSpec): string {
  const locale = spec.locale;
  if (spec.outputFormat === "markdown" && askedForm(spec.task) === "own") {
    return tx(
      locale,
      "Add no title and no other formatting than the one asked for.",
      "N'ajoutez ni titre ni autre mise en forme que celle demandée.",
    );
  }
  const kind = detectTaskKind(spec.task);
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
        "Table, clear headers, one row per item, precise cell contents. Prose outside only as a short note if needed.",
        "Tableau, en-têtes clairs, une ligne par élément, cases précises. Texte hors tableau seulement en courte note si besoin.",
      );
    case "list":
      return tx(
        locale,
        "Return a numbered list. Each item is one complete sentence.",
        "Renvoyez une liste numérotée. Chaque élément est une phrase complète.",
      );
    case "markdown":
      if (kind === "extraction" || kind === "classification") {
        return tx(
          locale,
          "One “name: value” per line; table if several items share fields.",
          "Un « nom : valeur » par ligne ; tableau si plusieurs éléments partagent les champs.",
        );
      }
      if (kind === "writing") {
        return tx(
          locale,
          "Lay out as a real text of this kind, no unneeded title or bold.",
          "Présentez-le comme un vrai texte de ce type, sans titre ni gras inutiles.",
        );
      }
      return tx(
        locale,
        "Markdown; short headings only for several parts.",
        "Markdown ; titres courts seulement si plusieurs parties.",
      );
    default:
      return tx(locale, "Answer in clear, direct prose.", "Répondez en prose claire et directe.");
  }
}

export function assembleNaive(task: string, locale: Locale): string {
  return task.trim() || tx(locale, "[Task]", "[Tâche]");
}
