import type { PartId } from "./accents";
import { detectTaskKind, recommendTechniques } from "./analyze";
import { fittingFormat, fittingSchema, ownTask, suggestedRole } from "./optimize";
import { roleClashes } from "./role";
import { detailLines, questionField, questionsFor } from "./questions";
import { hasPassage, namesPage, onlyLinks, PROMPT_LIMIT } from "./sources";
import { createId } from "./spec";
import { contradictoryConstraints } from "./request";
import { engineRules, isLight, rulesFor, sentAsWritten, strictRules } from "./rules";
import { TECHNIQUES, TECHNIQUE_MAP } from "./techniques";
import { tx } from "./text";
import type {
  GaugeId,
  PromptScore,
  PromptSpec,
  Repair,
  ScoreCheck,
  TechniqueId,
} from "./types";

const LIGHT_TOKENS = 40;
const HEAVY_TOKENS = 1_500;
const SPARE_PARTS = 2;
/** These ask for the work several times over, so the answer grows far more than the prompt. */
const REPEATED_WORK: TechniqueId[] = ["tot", "selfConsistency"];
/** A prompt without a task cannot work, however many parts it has. */
const NO_TASK_CAP = 20;

const GAUGE_WEIGHT: Record<GaugeId, number> = {
  clarity: 0.35,
  assembly: 0.25,
  reliability: 0.25,
  load: 0.15,
};

const ACTION_STEMS = [
  // English
  "analy", "answer", "build", "calculat", "check", "choose", "classif", "compar", "comput",
  "convert", "correct", "creat", "debug", "decid", "defin", "describ", "design", "determin", "draft", "estimat", "evaluat", "explain",
  "extract", "find", "fix", "generat", "give", "help", "identif", "improv", "interpret", "list", "make", "organi", "outlin", "plan", "predict", "prepar", "propos", "provid", "rank", "recommend",
  "review", "rewrit", "show", "simplif", "solv", "sort", "suggest", "summari", "teach", "tell", "translat", "writ",
  // French
  "aide", "calcule", "chois", "classe", "conço", "concev", "constru", "corrig", "crée", "décri", "donne", "écri",
  "évalu", "expliqu", "extrai", "extray", "génér", "planifi", "prépar", "rédig", "répond", "résou",
  "résum", "tradui", "trouv", "vérifi", "amélior", "défini", "détermin", "fais", "faites",
  "identifi", "indiqu", "montr", "optimis", "organis", "présent", "simplifi", "transform",
  "reformul", "réécri", "synthétis", "racont", "recommand", "démontr", "récupér", "récupèr", "catégoris", "prioris", "complét", "complèt",
  // French typed without accents
  "amelior", "decri", "ecri", "evalue", "genere", "recuper", "redig", "reecri", "repond", "resou", "synthetis", "verifi",
];

/** These are also everyday nouns or adjectives, so they only count where a command would stand. */
const OPENING_ACTION = new RegExp(
  "(?:^|[.!?:;,\\n]\\s*|(?:please|can you|could you|veuillez|merci de|peux-tu|pouvez-vous|je veux|je voudrais)\\s+)(?:" +
    [
      // English
      "adapt", "add", "advise", "assess", "assign", "audit", "categori[sz]e", "compose", "craft", "deduce", "edit", "get", "group", "imagine", "label", "name",
      "parse", "prioriti[sz]e", "proofread", "prove", "pull", "put", "rephrase", "research", "shorten", "study", "tag", "turn",
      // French
      "adapte[rz]?", "ajoute[rz]?", "attribue[rz]?", "audite[rz]?", "cite[rz]?", "compose[rz]?", "conseille[rz]?", "continue[rz]?", "critique[rz]?",
      "déduis", "déduire", "diagnostique[rz]?", "dis", "dites", "dresse[rz]?", "[eé]tiquette[rz]?", "[eé]tudie[rz]?", "imagine[rz]?", "invente[rz]?", "mets", "mettez", "mettre",
      "note[rz]?", "paraphrase[rz]?", "prouve[rz]?", "raccourcis", "raccourcir", "range[rz]?", "recense[rz]?", "regroupe[rz]?", "rel[eè]ve[rz]?", "rep[eè]re[rz]?", "resume[rz]?", "trie[rz]?",
    ].join("|") +
    ")(?!\\p{L})",
  "u",
);

const UNKNOWN_RULE = /not know|n't know|unsure|not sure|uncertain|uncertainty|sais pas|pas sûr|incertain|incertitude/i;
const INVENTION_RULE = /invent|fabricat|make up|made[- ]up|only from|uniquement|provided|fourni/i;

export type PartState = "working" | "optional" | "empty" | "needed" | "off";

function rules(spec: PromptSpec): string[] {
  return spec.constraints.map((rule) => rule.trim()).filter(Boolean);
}

/** A fitted part only works once it has something inside. */
export function isFilled(spec: PromptSpec, id: PartId): boolean {
  switch (id) {
    case "task":
      return ownTask(spec.task).length >= 12;
    case "role":
      return spec.role.trim().length >= 8;
    case "rag":
      return spec.documents.some(
        (doc) => (doc.body.trim().length > 20 && hasPassage(doc.body)) || namesPage(doc.body),
      );
    case "fewShot":
      return spec.examples.some((example) => example.input.trim() && example.output.trim());
    case "constraints":
      return rules(spec).length >= 2 || isLight(spec);
    case "structured":
      return spec.outputFormat !== "free";
    default:
      return true;
  }
}

export function partStates(spec: PromptSpec): Record<PartId, PartState> {
  const needed = new Set(recommendTechniques(spec));
  const states = { task: isFilled(spec, "task") ? "working" : "empty" } as Record<
    PartId,
    PartState
  >;
  for (const { id } of TECHNIQUES) {
    if (!spec.techniques.includes(id)) states[id] = needed.has(id) ? "needed" : "off";
    else if (!isFilled(spec, id)) states[id] = "empty";
    else states[id] = needed.has(id) ? "working" : "optional";
  }
  return states;
}

type Fix = Pick<Repair, "patch" | "focus">;

/** Fits a part and puts something useful, or an open field, inside it. */
function fitPart(spec: PromptSpec, id: TechniqueId): Fix {
  const patch: Partial<PromptSpec> = {
    techniques: Array.from(new Set([...spec.techniques, id])),
  };
  if (isFilled(spec, id)) return { patch };
  switch (id) {
    case "role":
      return { patch: { ...patch, role: suggestedRole(spec) }, focus: "field-role" };
    case "constraints":
      return { patch: { ...patch, constraints: rulesFor(spec) } };
    case "structured":
      return {
        patch: {
          ...patch,
          outputFormat: fittingFormat(spec),
          jsonSchema: fittingSchema(spec),
        },
      };
    case "rag":
      return {
        patch: {
          ...patch,
          documents: spec.documents.length
            ? spec.documents
            : [{ id: createId(), title: "", body: "" }],
        },
        focus: "field-rag",
      };
    case "fewShot":
      return {
        patch: {
          ...patch,
          examples: spec.examples.length
            ? spec.examples
            : [{ id: createId(), input: "", output: "" }],
        },
        focus: "field-fewShot",
      };
    default:
      return { patch };
  }
}

function addRule(spec: PromptSpec, rule: string): Fix {
  return { patch: { constraints: [...rules(spec), rule] } };
}

export function scorePrompt(spec: PromptSpec, assembled: string): PromptScore {
  const { locale } = spec;
  const say = (en: string, fr: string) => tx(locale, en, fr);
  const kind = detectTaskKind(spec.task);
  const states = partStates(spec);
  const needed = recommendTechniques(spec);
  const task = ownTask(spec.task);
  const words = task.split(/\s+/).filter(Boolean);
  const tokens = Math.ceil(assembled.trim().length / 4);
  // An attached document is there to be read: its length does not make the instructions heavy.
  const attached = spec.techniques.includes("rag")
    ? spec.documents.reduce((sum, doc) => sum + doc.body.trim().length, 0)
    : 0;
  const written = tokens - Math.floor(attached / 4);
  const asked = questionsFor(task);
  const bare = sentAsWritten(spec);
  // The engine adds nothing until one question is answered: that is the one thing to repair.
  const unanswered = bare && asked.length > 0;

  const checks: ScoreCheck[] = [];
  const repairs = new Map<string, Omit<Repair, "gain">>();
  const inspect = (check: ScoreCheck, repair: () => Omit<Repair, "id" | "gauge" | "gain">) => {
    // A request that needs no answer, such as "list the planets", needs no guardrail either.
    if (bare && !unanswered && check.gauge === "reliability") return;
    checks.push(check);
    if (!check.passed && !repairs.has(check.repair)) {
      repairs.set(check.repair, { id: check.repair, gauge: check.gauge, ...repair() });
    }
  };

  /* ---------- Clarity: is the request itself precise? ---------- */
  const stated = isFilled(spec, "task");
  inspect(
    {
      id: "task",
      gauge: "clarity",
      label: say("The task is written", "La tâche est écrite"),
      passed: stated,
      weight: stated ? 35 : 75,
      repair: "task",
    },
    () => ({
      title: say("Write the task", "Écrire la tâche"),
      hint: say(
        "The engine cannot start without it. One full sentence is enough.",
        "Le moteur ne peut pas démarrer sans elle. Une phrase complète suffit.",
      ),
      action: say("Write it", "L'écrire"),
      focus: "task",
    }),
  );
  if (stated) {
    const lower = task.toLowerCase().split(/[^\p{L}]+/u);
    inspect(
      {
        id: "action",
        gauge: "clarity",
        label: say("The task asks for one clear action", "La tâche demande une action claire"),
        passed:
          task.includes("?") ||
          // The verb list covers English and French only.
          !/\p{Script=Latin}/u.test(task) ||
          lower.some((word) => ACTION_STEMS.some((stem) => word.startsWith(stem))) ||
          OPENING_ACTION.test(task.trim().toLowerCase()),
        weight: 15,
        repair: "action",
      },
      () => ({
        title: say("Name the action", "Nommer l'action"),
        hint: say(
          "Start with a verb such as compare, extract, or write.",
          "Commencez par un verbe comme comparer, extraire ou rédiger.",
        ),
        action: say("Edit the task", "Modifier la tâche"),
        focus: "task",
      }),
    );
    inspect(
      {
        id: "detail",
        gauge: "clarity",
        label: say("The task gives details", "La tâche donne des détails"),
        // A question with one answer is complete as it is.
        passed:
          !unanswered &&
          (kind === "factual" ||
            words.length >= 12 ||
            /\d/.test(task) ||
            detailLines(spec).length > 0),
        weight: 25,
        repair: "detail",
      },
      () => ({
        title: unanswered
          ? say("Describe your case", "Décrire votre cas")
          : say("Add details to the task", "Préciser la tâche"),
        hint: unanswered
          ? say(
              "Without it, your request goes to the model as you wrote it. Answer one short question under the task and the engine builds on it.",
              "Sans cela, votre demande part telle quelle. Répondez à une petite question sous la tâche : le moteur s'en sert pour adapter la réponse.",
            )
          : say(
              asked.length > 0
                ? "Answer the short questions under the task: the answer will suit your case."
                : "Say who it is for, the scope, and what the answer must contain.",
              asked.length > 0
                ? "Répondez aux petites questions sous la tâche : la réponse sera faite pour votre cas."
                : "Dites pour qui, sur quel périmètre, et ce que la réponse doit contenir.",
            ),
        action:
          asked.length > 0 ? say("Answer", "Répondre") : say("Edit the task", "Modifier la tâche"),
        focus: asked.length > 0 ? questionField(asked[0].id) : "task",
      }),
    );
  }
  inspect(
    {
      id: "format",
      gauge: "clarity",
      label: say("The answer has a set format", "La réponse a un format défini"),
      passed: spec.techniques.includes("structured") && isFilled(spec, "structured"),
      weight: 25,
      repair: "part:structured",
    },
    () => ({
      title: say("Set the answer format", "Définir le format de réponse"),
      hint: say(
        "Without a format, each run can come back in a different shape.",
        "Sans format, chaque exécution peut revenir sous une forme différente.",
      ),
      action: say("Set it", "Le définir"),
      ...fitPart(spec, "structured"),
    }),
  );
  if (spec.techniques.includes("role") && isFilled(spec, "role")) {
    const clash = roleClashes(spec.role, task, kind);
    inspect(
      {
        id: "role-fit",
        gauge: "clarity",
        label: say("The role suits the task", "Le rôle convient à la tâche"),
        passed: !clash,
        // Costs points only when it fails, so a normal role changes nothing.
        weight: clash ? 60 : 0,
        repair: "role:clash",
      },
      () => ({
        title: say("The role works against the task", "Le rôle contredit la tâche"),
        hint: say(
          "It plays a part or refuses to answer, while this task needs an exact answer.",
          "Il joue un personnage ou refuse de répondre, alors que cette tâche demande une réponse exacte.",
        ),
        action: say("Use a fitting role", "Mettre un rôle adapté"),
        patch: { role: suggestedRole(spec) },
        focus: "field-role",
      }),
    );
  }

  /* ---------- Assembly: are the right parts fitted, with something inside? ---------- */
  const linksOnly =
    states.rag === "empty" && spec.documents.some((doc) => onlyLinks(doc.body));
  const linksRepair = {
    title: say("The sources are only links", "Les sources ne sont que des liens"),
    hint: say(
      "A home page seldom holds the answer. Give the address of the exact page or document, or paste the useful passage.",
      "Une page d'accueil contient rarement la réponse. Donnez l'adresse de la page ou du document précis, ou collez le passage utile.",
    ),
    action: say("Edit the source", "Modifier la source"),
    focus: "field-rag",
  };
  for (const { id } of TECHNIQUES) {
    const state = states[id];
    const required = needed.includes(id);
    if (!required && state !== "empty") continue;
    const name = TECHNIQUE_MAP[id].name[locale];
    inspect(
      {
        id: `part:${id}`,
        gauge: "assembly",
        label: say(`${name} works`, `${name} : en marche`),
        passed: state === "working",
        weight: required ? 20 : 10,
        repair: required ? `part:${id}` : `spare:${id}`,
      },
      () =>
        id === "rag" && linksOnly
          ? linksRepair
          : required
            ? {
                title:
                  state === "empty"
                    ? say(`Fill the part: ${name}`, `Remplir la pièce : ${name}`)
                    : say(`Fit the part: ${name}`, `Monter la pièce : ${name}`),
                hint:
                  state === "empty"
                    ? say(
                        "It is fitted but has nothing inside, so it does not work.",
                        "Elle est montée mais ne contient rien, donc elle ne fonctionne pas.",
                      )
                    : TECHNIQUE_MAP[id].summary[locale],
                action:
                  state === "empty" ? say("Fill it", "La remplir") : say("Fit it", "La monter"),
                ...fitPart(spec, id),
              }
            : {
                title: say(`Empty part: ${name}`, `Pièce vide : ${name}`),
                hint: say(
                  "This task does not need it. Take it off, or fill it in its settings.",
                  "Cette tâche n'en a pas besoin. Retirez-la, ou remplissez-la dans ses réglages.",
                ),
                action: say("Take it off", "La retirer"),
                patch: { techniques: spec.techniques.filter((item) => item !== id) },
              },
    );
  }

  if (spec.techniques.includes("chaining")) {
    inspect(
      {
        id: "whole",
        gauge: "assembly",
        label: say("The whole task is asked for", "La tâche est demandée en entier"),
        passed: false,
        weight: 20,
        repair: "whole",
      },
      () => ({
        title: say("Only one step is asked for", "Une seule étape est demandée"),
        hint: say(
          "Chaining tells the model not to finish the task. Keep it only if you paste this prompt into a chain.",
          "Le chaînage dit au modèle de ne pas finir la tâche. Gardez-le seulement si vous collez ce prompt dans une chaîne.",
        ),
        action: say("Take it off", "Le retirer"),
        patch: { techniques: spec.techniques.filter((id) => id !== "chaining") },
      }),
    );
  }

  /* ---------- Strict format: said in the task/details, told as a rule? ---------- */
  const strict = strictRules(spec);
  if (strict.length > 0) {
    inspect(
      {
        id: "strict-format",
        gauge: "reliability",
        label: say("The strict format is an explicit rule", "Le format strict est une règle explicite"),
        passed:
          spec.techniques.includes("constraints") &&
          strict.every((rule) => assembled.includes(rule)),
        weight: 30,
        repair: "rule:strict-format",
      },
      () => ({
        title: say("State the strict format as a rule", "Énoncer le format strict en règle"),
        hint: say(
          "Buried in the details, models break it. As a rule, they follow it.",
          "Enfoui dans les détails, les modèles le cassent. En règle, ils le suivent.",
        ),
        action: say("Add the rule", "Ajouter la règle"),
        patch: {
          techniques: Array.from(new Set([...spec.techniques, "constraints" as TechniqueId])),
          constraints: [...rules(spec), ...strict.filter((rule) => !rules(spec).includes(rule))],
        },
      }),
    );
  }

  /* ---------- Contradictions: constraints that cannot all hold ---------- */
  const ours = new Set(engineRules().flatMap((rule) => [rule.en, rule.fr]));
  const clashes = contradictoryConstraints(
    [task, ...Object.values(spec.details ?? {}), ...rules(spec).filter((rule) => !ours.has(rule))],
    locale,
  );
  if (clashes.length > 0) {
    inspect(
      {
        id: "contradictions",
        gauge: "clarity",
        label: say("No contradictory constraints", "Aucune contrainte contradictoire"),
        passed: false,
        weight: 80,
        repair: "rule:contradiction",
      },
      () => ({
        title: say("Contradictory constraints", "Contraintes contradictoires"),
        hint: `${clashes.join(" ")} ${say(
          "Choose which one stands: the model would have to break the other.",
          "Choisissez celle qui tient : le modèle devrait casser l'autre.",
        )}`,
        action: say("Edit the task", "Modifier la tâche"),
        focus: "task",
      }),
    );
  }

  /* ---------- Reliability: what stops the model from making things up? ---------- */
  const guarded =
    !unanswered && spec.techniques.includes("constraints") && isFilled(spec, "constraints");
  const guardRepair = () => ({
    title: say("Add guardrails", "Ajouter des garde-fous"),
    hint: say(
      "Two rules or more: stay with the facts given, and admit what is unknown.",
      "Au moins deux règles : s'en tenir aux faits fournis et admettre ce qui est inconnu.",
    ),
    action: say("Add them", "Les ajouter"),
    ...fitPart(spec, "constraints"),
  });
  // One rule is enough for a light prompt. More did not make its answers any better.
  const light = isLight(spec);
  inspect(
    {
      id: "guard",
      gauge: "reliability",
      label: say("Guardrails are in place", "Les garde-fous sont en place"),
      passed: guarded,
      weight: 30,
      repair: unanswered ? "detail" : "part:constraints",
    },
    guardRepair,
  );
  inspect(
    {
      id: "unknown",
      gauge: "reliability",
      label: say("The model may say it does not know", "Le modèle peut dire qu'il ne sait pas"),
      passed: guarded && (light || rules(spec).some((rule) => UNKNOWN_RULE.test(rule))),
      weight: 25,
      repair: unanswered ? "detail" : guarded ? "rule:unknown" : "part:constraints",
    },
    () => ({
      title: say("Let the model say it does not know", "Autoriser « je ne sais pas »"),
      hint: say(
        "Without this rule, the model fills gaps with guesses.",
        "Sans cette règle, le modèle comble les vides par des suppositions.",
      ),
      action: say("Add the rule", "Ajouter la règle"),
      ...addRule(
        spec,
        say("If you are not sure, say: I do not know.", "Si vous n'êtes pas sûr, dites : je ne sais pas."),
      ),
    }),
  );
  inspect(
    {
      id: "invention",
      gauge: "reliability",
      label: say("Invention is ruled out", "L'invention est exclue"),
      passed: guarded && (light || rules(spec).some((rule) => INVENTION_RULE.test(rule))),
      weight: 25,
      repair: unanswered ? "detail" : guarded ? "rule:invention" : "part:constraints",
    },
    () => ({
      title: say("Rule out invention", "Exclure l'invention"),
      hint: say(
        "Ban made-up facts, numbers, names, and citations.",
        "Interdisez les faits, chiffres, noms et citations inventés.",
      ),
      action: say("Add the rule", "Ajouter la règle"),
      ...addRule(
        spec,
        say(
          "Do not invent facts, numbers, names, or citations.",
          "N'inventez pas de faits, de chiffres, de noms ou de citations.",
        ),
      ),
    }),
  );
  if (needed.includes("rag")) {
    const pageOnly =
      states.rag === "working" && !spec.documents.some((doc) => hasPassage(doc.body));
    inspect(
      {
        id: "sources",
        gauge: "reliability",
        label: say("Sources are attached", "Les sources sont jointes"),
        passed: states.rag === "working" && !pageOnly,
        weight: 20,
        repair: pageOnly ? "passage" : "part:rag",
      },
      () => ({
        title: say("Read the link before you run", "Lire le lien avant d'exécuter"),
        hint: say(
          "Some sites refuse to be read. Press “Read the link” to see what the model will get. Its text then goes with the prompt wherever you copy it.",
          "Certains sites refusent la lecture. « Lire le lien » montre ce que le modèle recevra. Son texte suit alors le prompt partout où vous le copiez.",
        ),
        action: say("Go to the link", "Aller au lien"),
        focus: "field-rag",
      }),
    );
  }

  /* ---------- Load: is the prompt the right size for the job? ---------- */
  const repeated = REPEATED_WORK.filter((id) => spec.techniques.includes(id));
  const spare = TECHNIQUES.map(({ id }) => id).filter(
    (id) => spec.techniques.includes(id) && !needed.includes(id) && !repeated.includes(id),
  );
  inspect(
    {
      id: "size",
      gauge: "load",
      label: say("The length is right", "La longueur est bonne"),
      passed:
        (tokens >= LIGHT_TOKENS || (bare && !unanswered)) &&
        written <= HEAVY_TOKENS &&
        assembled.length <= PROMPT_LIMIT,
      weight: 60,
      repair: unanswered ? "detail" : "size",
    },
    () =>
      tokens < LIGHT_TOKENS
        ? {
            title: say("The prompt is too thin", "Le prompt est trop léger"),
            hint: say(
              "The model has to guess what you mean. Add details or a part.",
              "Le modèle doit deviner. Ajoutez des détails ou une pièce.",
            ),
            action: say("Edit the task", "Modifier la tâche"),
            focus: "task",
          }
        : {
            title: say("The prompt is heavy", "Le prompt est lourd"),
            hint:
              assembled.length > PROMPT_LIMIT
                ? say(
                    "It is over the run limit of 340,000 characters. Shorten the sources.",
                    "Il dépasse la limite d'exécution de 340 000 caractères. Raccourcissez les sources.",
                  )
                : say(
                    "Long prompts dilute the task. Keep only the passages it needs.",
                    "Un prompt long dilue la tâche. Gardez seulement les passages utiles.",
                  ),
            action: say("Shorten it", "Le raccourcir"),
            focus: spec.techniques.includes("rag") ? "field-rag" : "task",
          },
  );
  inspect(
    {
      id: "spare",
      gauge: "load",
      label: say("No surplus parts", "Aucune pièce en trop"),
      passed: spare.length <= SPARE_PARTS,
      weight: 40,
      repair: "spare",
    },
    () => ({
      title: say(
        `${spare.length} parts are not needed`,
        `${spare.length} pièces ne sont pas nécessaires`,
      ),
      hint: say(
        "They lengthen the prompt and split the model's attention for this type of task.",
        "Elles allongent le prompt et dispersent l'attention du modèle pour ce type de tâche.",
      ),
      action: say("Take them off", "Les retirer"),
      patch: { techniques: spec.techniques.filter((id) => !spare.includes(id)) },
    }),
  );
  inspect(
    {
      id: "effort",
      gauge: "load",
      label: say("The work is asked for once", "Le travail est demandé une seule fois"),
      passed: repeated.length === 0,
      weight: repeated.length * 100,
      repair: "effort",
    },
    () => ({
      title: say("The prompt asks for too much work", "Le prompt demande trop de travail"),
      hint: say(
        "Several paths or repeated attempts make the answer much longer, rarely better. Keep them for a hard decision.",
        "Plusieurs pistes ou essais répétés allongent beaucoup la réponse, rarement en mieux. Gardez-les pour une décision difficile.",
      ),
      action: say("Take them off", "Les retirer"),
      patch: { techniques: spec.techniques.filter((id) => !repeated.includes(id)) },
    }),
  );

  const share = (gauge: GaugeId, fixed?: string) => {
    const own = checks.filter((check) => check.gauge === gauge);
    const all = own.reduce((sum, check) => sum + check.weight, 0);
    const earned = own.reduce(
      (sum, check) => sum + (check.passed || check.repair === fixed ? check.weight : 0),
      0,
    );
    return all ? (earned / all) * 100 : 100;
  };
  const ids = Object.keys(GAUGE_WEIGHT) as GaugeId[];
  const quality = (fixed?: string) =>
    ids.reduce((sum, id) => sum + share(id, fixed) * GAUGE_WEIGHT[id], 0);
  const cap = (value: number, hasTask: boolean) =>
    Math.round(hasTask ? value : Math.min(value, NO_TASK_CAP));
  const total = cap(quality(), stated);

  return {
    total,
    gauges: Object.fromEntries(ids.map((id) => [id, Math.round(share(id))])) as Record<
      GaugeId,
      number
    >,
    tokens,
    checks,
    repairs: Array.from(repairs.values())
      .map((repair) => ({
        ...repair,
        gain: Math.max(0, cap(quality(repair.id), stated || repair.id === "task") - total),
      }))
      .sort((a, b) => Number(b.id === "task") - Number(a.id === "task") || b.gain - a.gain),
    kind,
  };
}
