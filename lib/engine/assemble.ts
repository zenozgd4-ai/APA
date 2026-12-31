import { asksForCode, detectTaskKind, namesSource } from "./detect";
import { markPlaces } from "./fields";
import { jobBrief, jobOf, readsOneText } from "./jobs";
import { detailsText, detailsTitle } from "./questions";
import { askedForm, askedLanguage, askedLimits, hasFigures } from "./request";
import { isLight, rulesAboutPerson, rulesForKnownCase, writtenRules } from "./rules";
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
        tx(locale, "Meta-prompt", "Méta-prompt"),
        tx(
          locale,
          "First work out, silently, what the task really asks for: the goal, the reader and the expected result. Write nothing about this step.",
          "Cernez d'abord, en silence, ce que la tâche demande vraiment : le but, le lecteur et le résultat attendu. N'écrivez rien de cette étape.",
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
          tx(locale, "Retrieved sources", "Sources récupérées"),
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
      section(tx(locale, "What a good result holds", "Ce que contient un bon résultat"), brief),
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
          "These examples only show the form: their names, numbers, dates and amounts are made up. Never reuse them. If the task does not give a piece of information, write in its place that it is to be filled in, for example [phone], or leave the field empty if the format requires it.",
          "Ces exemples montrent seulement la forme : leurs noms, numéros, dates et montants sont fictifs. Ne les reprenez jamais. Si la tâche ne donne pas une information, écrivez à sa place qu'elle est à compléter, par exemple [téléphone], ou laissez le champ vide si le format l'exige.",
        ),
      ].join("\n\n");
      add("fewShot", ["fewShot"],
        section(tx(locale, "Pattern examples", "Exemples de forme"), body),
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
            "Think step by step. Number the steps and keep them short: one idea or one calculation each, with no repetition. Then give the final result.",
            "Raisonnez étape par étape. Numérotez les étapes et gardez-les courtes : une idée ou un calcul chacune, sans répétition. Donnez ensuite le résultat final.",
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
              "This is the last step of a chain. Give only its result, ready to use. The notes from earlier steps are there to help you write it: do not repeat them. Give what the original task asks for, even if the notes advise something else: mention that other way in two sentences at most.\nFor a budget or a schedule, write the sum under the list, as in 1200 + 300 + 500 = 2000. If the total goes over what is available, lower some amounts and add up again.",
              "Ceci est la dernière étape d'une chaîne. Donnez seulement son résultat, prêt à utiliser. Les notes des étapes précédentes vous aident à l'écrire : ne les recopiez pas. Donnez ce que la tâche d'origine demande, même si les notes conseillent autre chose : signalez alors cette autre voie en deux phrases au plus.\nPour un budget ou un planning, écrivez l'addition sous la liste, comme 1200 + 300 + 500 = 2000. Si le total dépasse ce qui est disponible, baissez des montants et refaites l'addition.",
            )
          : tx(
              locale,
              "This task is one step in a chain. Complete only this step, and return an output that can feed the next step without extra commentary. Keep the goal of the original task: if something stands in its way, say how to get past it, and do not swap it for another goal.",
              "Cette tâche est une étape d'une chaîne. Terminez uniquement cette étape et renvoyez une sortie utilisable par l'étape suivante, sans commentaire superflu. Gardez le but de la tâche d'origine : si un obstacle le gêne, dites comment le lever, sans le remplacer par un autre but.",
            ),
      ),
    );
  }

  if (enabled.has("constraints")) {
    const rules = step || details ? rulesAboutPerson(spec) : writtenRules(spec);
    const limits = preparing ? [] : askedLimits(spec.task, kind);
    const lists = [
      limits.length > 0 &&
        `${tx(locale, "Asked for in the task, to follow to the letter:", "Demandé dans la tâche, à respecter à la lettre :")}\n${limits.map((limit) => `- ${limit}`).join("\n")}`,
      rules.map((rule, index) => `${index + 1}. ${rule}`).join("\n"),
    ].filter(Boolean);
    if (lists.length > 0) {
      add("constraints", ["constraints"],
        section(tx(locale, "Constraints and guardrails", "Contraintes et garde-fous"), lists.join("\n\n")),
      );
    }
  }

  if (enabled.has("structured")) {
    add("structured", ["structured"],
      section(
        tx(locale, "Output format", "Format de sortie"),
        preparing ? notesOnly(locale) : formatInstructions(spec),
      ),
    );
  }

  return blocks;
}

/** The request as it was written, then what helps, in a few plain sentences without headings. */
function lightSections(spec: PromptSpec): PromptSection[] {
  const details = detailsText(spec);
  const rules = details
    ? rulesForKnownCase(spec)
    : writtenRules(spec);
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
  if (spec.techniques.includes("constraints")) {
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
    "Give the result of this step only, as short notes, one per line. The length and form the task asks for do not apply to these notes: they come at the end of the chain.",
    "Donnez seulement le résultat de cette étape, en notes courtes, une par ligne. La longueur et la forme demandées par la tâche ne valent pas pour ces notes : elles viendront à la fin de la chaîne.",
  );
}

function sourceInstructions(spec: PromptSpec, count: number): string {
  const { locale } = spec;
  const kind = detectTaskKind(spec.task);
  const lines = [
    tx(
      locale,
      "Rely on these sources first. Read them to the end: an exception or a condition further down can change the answer.",
      "Appuyez-vous d'abord sur ces sources. Lisez-les jusqu'au bout : une exception ou une condition plus loin peut changer la réponse.",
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
        "Put the number of the source after each important fact, for example [Source 1].",
        "Mettez le numéro de la source après chaque fait important, par exemple [Source 1].",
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
        "Start by saying what each figure stands for: before or after a discount, per unit or in total, per day or per hour.",
        "Commencez par dire ce que représente chaque chiffre : avant ou après une remise, par unité ou au total, par jour ou par heure.",
      )
    : tx(
        spec.locale,
        "Start from the strictest condition. Try each possibility against all the conditions, and drop it at the first one it breaks.",
        "Partez de la condition la plus stricte. Essayez chaque possibilité avec toutes les conditions, et écartez-la dès qu'une n'est pas respectée.",
      );
}

/**
 * Numbered steps, as for a sum, filled an analysis and left its conclusion out. Held to two or
 * three points, models skipped the cause that mattered and picked a side too early.
 */
function weighing(locale: Locale): string {
  return tx(
    locale,
    "Look first for what would change the answer in this case. Go through every serious option or cause, the most likely first, and say for each one how to recognise it or check it. Explain it in everyday words, to someone who is not from the trade, unless the request is technical.",
    "Cherchez d'abord ce qui ferait changer la réponse dans ce cas. Passez en revue toutes les options ou les causes sérieuses, la plus probable d'abord, et dites pour chacune comment la reconnaître ou la vérifier. Expliquez-le avec des mots de tous les jours, à quelqu'un qui n'est pas du métier, sauf si la demande est technique.",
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
  // A note under a table can say what is uncertain: the shape below allows it.
  if (askedForm(spec.task) === "table" && spec.outputFormat === "table" && !needsWorking(spec)) {
    return tx(
      locale,
      "Start directly with the table, with no introduction.",
      "Commencez directement par le tableau, sans introduction.",
    );
  }
  // The task already says what the answer looks like: anything more would break it.
  if (askedForm(spec.task) !== null && !needsWorking(spec)) {
    return tx(
      locale,
      "Give only what the task asks for, in the form it asks for: no introduction, no comment, nothing after it.",
      "Donnez seulement ce que la tâche demande, dans la forme demandée : ni introduction, ni commentaire, ni rien après.",
    );
  }
  if (answersFromDocuments(spec)) {
    return tx(
      locale,
      'First note, in one line each, the passages that apply, including an exception or a more recent change. If a calculation is needed, do it next, one operation per line. End with a line starting with "Answer:" that covers every part of the question; for a part the text does not deal with, write that the document does not say.',
      "Relevez d'abord, en une ligne chacun, les passages qui s'appliquent, y compris une exception ou un changement plus récent. S'il faut un calcul, faites-le ensuite, une opération par ligne. Terminez par une ligne « Réponse : » qui traite chaque partie de la question ; pour une partie que le texte n'aborde pas, écrivez que le document ne le dit pas.",
    );
  }
  if (detectTaskKind(spec.task) === "analysis" && spec.techniques.includes("cot")) {
    return tx(
      locale,
      'End with a single short part starting with "Conclusion:": it answers each question asked and says what to do, in order, and who can help if need be. Add nothing after it.',
      "Terminez par une seule partie courte, qui commence par « Conclusion : » : elle répond à chaque question posée et dit quoi faire, dans l'ordre, et qui peut aider si besoin. N'ajoutez rien après.",
    );
  }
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
  // Asked to stop there, models left out the advice that saves a beginner from trouble.
  if (detectTaskKind(spec.task) === "general" && !asksForCode(spec.task)) {
    return tx(
      locale,
      "Start directly with the answer, with no introduction. Cover the whole request in detail, then add the few tips that prevent the usual mistakes. No closing summary, no offer of further help.",
      "Commencez directement par la réponse, sans introduction. Traitez toute la demande en détail, puis ajoutez les quelques conseils qui évitent les erreurs courantes. Ni résumé final, ni proposition de suite.",
    );
  }
  const first =
    detectTaskKind(spec.task) === "general"
      ? tx(
          locale,
          "Start directly with the answer, with no introduction. Cover the whole request, then stop: no closing summary, no offer of further help.",
          "Commencez directement par la réponse, sans introduction. Traitez toute la demande, puis arrêtez-vous : ni résumé final, ni proposition de suite.",
        )
      : tx(
          locale,
          "Start with the final answer, with no introduction. Keep it short: add only what helps to understand or check it.",
          "Commencez par la réponse finale, sans introduction. Restez court : ajoutez seulement ce qui aide à la comprendre ou à la vérifier.",
        );
  if (detectTaskKind(spec.task) === "general" || !hasFigures(spec.task)) return first;
  return `${first} ${tx(
    locale,
    "If it takes a calculation, do that first, one operation per line, and round only the final result.",
    "Si elle demande un calcul, faites-le d'abord, une opération par ligne, et n'arrondissez que le résultat final.",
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
    "For a calculation, write one operation per line, in decimal numbers, with at least four decimals where needed. Round only the final result, even if a rule asks for a set number of decimals. Use plain text such as 12 × 3 = 36, not LaTeX.",
    "Pour un calcul, écrivez une opération par ligne, en nombres décimaux, avec au moins quatre décimales s'il le faut. N'arrondissez que le résultat final, même si une règle demande un nombre de décimales. Écrivez en texte simple, comme 12 × 3 = 36, sans LaTeX.",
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
        'You receive a single text to sort. First write one short sentence: what it says, and the rule that applies. Then a last line: "Label: …".',
        "Vous recevez un seul texte à classer. Écrivez d'abord une phrase courte : ce qu'il dit, et la règle qui s'applique. Puis une dernière ligne : « Étiquette : … ».",
      )
    : tx(
        locale,
        "You receive a single text to read. Write one line for each piece of information asked for, in the same order, as “name: value”, and nothing else. If one has to be worked out, do the calculation first, on one line.",
        "Vous recevez un seul texte à lire. Écrivez une ligne par information demandée, dans le même ordre, sous la forme « nom : valeur », et rien d'autre. S'il faut en calculer une, faites d'abord le calcul, sur une ligne.",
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
        "Return a table with clear column headers. One row per item, with precise information of its own in each cell. Add prose outside the table only for a short note if needed.",
        "Renvoyez un tableau avec des en-têtes clairs. Une ligne par élément, avec dans chaque case une information précise, propre à cette ligne. Ajoutez du texte hors tableau seulement pour une courte note si besoin.",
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
          "Put one item per line, as “name: value”. For several items with the same fields, use a table.",
          "Mettez un élément par ligne, sous la forme « nom : valeur ». Pour plusieurs éléments qui ont les mêmes champs, faites un tableau.",
        );
      }
      if (kind === "writing") {
        return tx(
          locale,
          "Lay it out as a real text of this kind would be, with no title or bold type it does not need.",
          "Présentez-le comme un vrai texte de ce type, sans titre ni gras inutiles.",
        );
      }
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
