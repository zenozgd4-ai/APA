import type { TaskKind } from "./types";

/**
 * Guesses what kind of work a task asks for, in English or French, from its
 * wording alone. The first command counts most ("Extract the dates from this
 * email" is an extraction, not writing), then what it is about.
 *
 * Patterns are written without accents, because many people type without them.
 */

type Signal = [kind: TaskKind, weight: number, pattern: RegExp];

/** "Write a letter…" is writing, whatever the letter is about. */
const OPENING_COMMAND = 6;
const OPENING_LENGTH = 25;
const FIRST_COMMAND = 4;
const OTHER_COMMAND = 1;
/** Weaker evidence than this is a coincidence. */
const THRESHOLD = 2;

/** On a tie, the kind that asks for the most specific prompt wins. */
const PRIORITY: TaskKind[] = [
  "classification",
  "extraction",
  "reasoning",
  "analysis",
  "writing",
  "factual",
  "general",
];

const CES = "(?:ces?|cet(?:te)?|les?|la|l'|[mst]es|chaque|chacune?)";
const THESE = "(?:the|this|these|those|each|every|all|my|our|them)";
const GIVEN = "(?:ce|cet|cette|ces|le|la|les|l'|du|des|au|mon|ma|mes|notre|the|this|these|that|my|our|given|provided|above|attached)";
const SOURCE =
  "(?:textes?|documents?|passages?|paragraphes?|articles?|extraits?|courriers?|lettres?|e-?mails?|messages?|factures?|contrats?|rapports?|comptes?[- ]rendus?|notes?|fichiers?|pages?|cv|devis|tickets?|conversations?|politique|reglement|texts?|paragraphs?|letters?|invoices?|contracts?|reports?|files?|transcripts?|excerpts?|policy)";
const GIVEN_SOURCE = `\\b${GIVEN}\\s*(?:[\\w'-]+\\s+){0,2}${SOURCE}\\b`;
const TEXT_KIND =
  "(?:e-?mails?|mails?|courriels?|lettres?|letters?|posts?|articles?|annonces?|discours|speech|poemes?|poems?|chansons?|songs?|histoires?|stor(?:y|ies)|contes?|slogans?|titres?|descriptions?|biograph(?:ie|y)|scenarios?|communiques?|newsletters?|essais?|essays?|dissertations?|tweets?|messages?|invitations?|legendes?|captions?|syntheses?|summar(?:y|ies)|resumes?|cv|journal|dialogues?)";
/** A figure that measures something: "18,50 €", "60 %", "240 lampes". Not a year or a model name. */
const QUANTITY =
  "(?:[€$£]\\s?\\d|\\d+[.,]\\d{1,2}\\b|\\d+,\\s\\d+,\\s\\d+|\\d\\s*(?:%|[€$£]|(?:euros?|dollars?|litres?|liters?|k?m|cm|km\\/h|k?g|h|min|mois|feet|foot|ft|square|(?!mars\\b)[a-z]{3,}s)\\b))";
const AMOUNT =
  "(?:benefices?|profits?|totaux|total|couts?|costs?|prix|prices?|montants?|amounts?|marges?|margins?|moyennes?|average|mean|sommes?|sum|soldes?|balance|restes?|remainder|durees?|duration|distances?|vitesses?|speeds?|surfaces?|superficies?|area|perimet(?:re|er)|volumes?|pourcentages?|percentages?|taux|rate|remises?|discounts?|economies?|savings|gains?|pertes?|loss|salaires?|salary|revenus?|income|revenue|recettes?|chiffre d'affaires|turnover|mensualites?|rendement|yield|differences?|quantites?|quantity)";
/** Two measured figures at least: with one or none there is nothing to work out. */
const WITH_FIGURES = `^(?=[\\s\\S]*?${QUANTITY}[\\s\\S]*?${QUANTITY})[\\s\\S]*`;

/** "According to the contract", "this report", "attached": the answer is in a given text. */
const NAMED_SOURCE = new RegExp(
  `\\b(?:selon|d'apres|according to|based on|que dit|que disent|what does|a partir d\\w*|only from)\\s*(?:[\\w'-]+\\s+){0,3}${SOURCE}\\b|\\b(?:ce|cet|cette|ces|this|these|mon|ma|mes|notre|nos|my|our)\\s+(?:[\\w'-]+\\s+)?${SOURCE}\\b|\\b(?:ci-joint\\w*|attached|fourni(?:e|s|es)?|provided)\\b`,
);

const COMMANDS: [TaskKind, RegExp][] = [
  [
    "writing",
    /\b(?:ecri(?:s|re|vez|vons)|redig(?:e|er|ez|eons)|reformul(?:e|er|ez)|reecri(?:s|re|vez)|corrig(?:e|er|ez)|resume[rz]?|synthetis(?:e|er|ez)|tradui(?:s|re|sez)|racont(?:e|er|ez)|invent(?:e|er|ez)?|compos(?:e|er|ez)|paraphras(?:e|er|ez)|raccourci(?:s|r|ssez)|write|rewrite|draft|summari[sz]e|translate|rephrase|proofread|shorten)\b/g,
  ],
  [
    "analysis",
    /\b(?:analys(?:e|er|ez|ons)|analy[sz]e|compar(?:e|er|ez)|evalu(?:e|er|ez|ate)|recommand(?:e|er|ez)|recommend|assess|critiqu(?:e|er|ez)|audit(?:e|er|ez)?|diagnosti(?:que|quer|quez)|conseill(?:e|er|ez)|advise|review)\b/g,
  ],
  [
    "reasoning",
    /\b(?:calcul(?:e|er|ez|ons|ate)|compute|resou(?:s|dre)|resolvez|solve|demontr(?:e|er|ez)|prouv(?:e|er|ez)|prove|dedui(?:s|re|sez)|deduce)\b/g,
  ],
  [
    "extraction",
    /\b(?:extrai(?:s|re|t)|extray(?:ez|ons)|extract|relev(?:e|er|ez)|recuper(?:e|er|ez)|recens(?:e|er|ez)|parse)\b/g,
  ],
  [
    "classification",
    new RegExp(
      `\\b(?:class(?:er|ez|ify)|classifi(?:e|er|ez)|categori[sz](?:e|er|ez)|tri(?:e|er|ez)|prioris(?:e|er|ez)|prioriti[sz]e|etiquet(?:er|ez)|(?:classe|range[rz]?|regroupe[rz]?)(?=\\s+${CES}\\b)|(?:sort|label|group|tag)(?=\\s+${THESE}\\b))\\b`,
      "g",
    ),
  ],
];

const NOT_A_COMMAND =
  /(?:\b(?:une?|la|le|les|ces?|cette|mon|ma|mes|notre|votre|des|du|a|an|the|this|my|your|our)\s+|\b[jln]'|\b(?:je|il|elle|on|qui|i|who|ne)\s+|\bnot\s+|n't\s+|\bnever\s+|\bsans\s+|\bwithout\s+)$/;

const CODE =
  /\b(?:fonctions?|functions?|scripts?|requetes?|query|queries|program(?:me)?|snippet|code|bug|class)\b.{0,40}\b(?:python|javascript|typescript|java|sql|php|react|html|css|bash|c\+\+|rust)\b|\b(?:python|javascript|typescript|java|sql|php|react|bash|c\+\+|rust)\s+(?:functions?|scripts?|query|queries|program|code|class)\b|\bregex\b/;

/** "Just after", "to the left of", "older than": what ties the items of a logic puzzle together. */
const RELATION =
  /\b(?:juste (?:apres|avant)|(?:avant|apres) (?!\d)[a-z]+|a (?:gauche|droite)|a cote d\w*|(?:plus|moins) \w+ que|(?:right|just|immediately) (?:after|before)|(?:before|after) (?!\d)[a-z]+|(?:left|right) of|next to|(?:older|younger|taller|shorter|faster|slower|heavier|earlier|later) than)\b/g;
const EXCLUSION =
  /\bn(?:e |')\w+(?: \w+){0,3} (?:pas|ni|jamais)\b|\bmais pas\b|\b(?:is|does|are|do) not\b|n't\b|\bneither\b|\bbut not\b/g;
const ASKS_WHO_OR_ORDER = /\b(?:qui|quel(?:le)?s?|ordre|who|which|order)\b[^.?!]*[.?!]?\s*$/;

/** Commands that rework a text already written. */
const REWORK =
  /^(?:reformul|reecri|corrig|resume|synthetis|tradui|paraphras|raccourci|rewrite|summari|translate|rephrase|proofread|shorten)/;

const SIGNALS: Signal[] = [
  // Classification: a choice between given labels.
  ["classification", 3, /\b(?:spam|sentiments?)\b/],
  ["classification", 5, /\banaly\w+\s+(?:(?:du|de|le|les|the)\s+)?sentiments?\b/],
  ["classification", 3, /\b(?:positi(?:f|ve)s?|negati(?:f|ve)s?)\b.*\b(?:negati(?:f|ve)s?|neutr(?:e|al)s?|positi(?:f|ve)s?)\b/],
  ["classification", 3, /\b(?:par|into|by|in|en)\s+(?:\w+\s+)?(?:categor(?:ie|y|ies)|types?|themes?|urgence|urgency|priorit(?:e|y)|groupes?|groups?)\b/],
  ["classification", 3, /\b(?:attribu|assign|donne|give|met)\w*\b.{0,30}\b(?:etiquettes?|labels?|categor(?:ie|y))\b/],
  ["classification", 4, new RegExp(`\\b(?:est-ce que\\s+${CES}|(?:is|are)\\s+${THESE})\\b.*\\b(?:ou non|ou pas|or not)\\b`)],
  ["classification", 3, /\b(?:dis|dites|dire|indiqu\w+|determin\w+|identifi\w+|tell|say|identify)\b.{0,20}\b(?:si|whether|if)\s+(?!je|j'|nous|on|i\b|we\b)/],
  ["classification", 4, /\b(?:which|lesquel(?:le)?s|laquelle|lequel)\s+(?:of|d'entre|de|des)\s*(?:the following|these|those|ces|elements? suivants?|\w+ suivante?s)\b/],
  ["classification", 3, /\bcategories? (?:suivantes?|below)\b|\bfollowing categor/],
  ["classification", 2, /^\s*(?:is|are|was|were)\b[^?]*\bor\b[^?]*\??\s*$|-(?:ils?|elles?)\b[^?]*\bou\b/],
  // "Which are fruits? Apple, chair, pear" / "Fish or bird: trout, heron"
  ["classification", 4, /^[^:?]*\b(?:qui|who|quel\w*|what)\b[^:?]*[:?]\s*[^:?.,]+,[^:?.,]+,[^:?.]*\.?\s*$/],
  ["classification", 4, /\b(?:lesquel(?:le)?s|lequel|laquelle|parmi|which|identifi\w+|identify|dis|dites|tell|classe\w*|decid\w+|determin\w+)\b[^:?]*[:?]\s*[^:?.]+(?:,|\bou\b|\bor\b)[^:?.]*[?.]?\s*$/],
  ["classification", 4, /\b(?:ou|or)\b[^:?]{1,60}[:?-]\s*[^:?.,]+,[^:?]+$/],

  // Extraction: taking what is already there out of a given text.
  ["extraction", 3, new RegExp(`\\b(?:list(?:e|er|ez)?|trouv(?:e|er|ez)|find|identifi(?:e|er|ez)|identify|donne[rz]?|give|not(?:e|er|ez)|name|pull|get|reper(?:e|er|ez)|citez?|dress(?:e|er|ez))\\b[^?]*${GIVEN_SOURCE}`)],
  ["extraction", 5, new RegExp(`\\b(?:from|using|based on|d'apres|dans|a partir d\\w*)\\s[^?]{0,25}${SOURCE}\\b[^?]*\\b(?:list(?:e|er|ez)?|not(?:e|er|ez)|identifi(?:e|er|ez)|identify|mention(?:ne|ner|nez)?|name|citez?|dress(?:e|er|ez))\\b`)],
  ["extraction", 5, /\b(?:met(?:s|tre|tez)?|transform\w*|converti\w*|convert|turn|put|organis\w+|organi[sz]e)\b[^?]*\b(?:en|dans une?|into|in|as|to)\s+(?:an?\s+|une?\s+)?(?:tableaux?|tables?|json|csv|xml|spreadsheet|excel)\b/],
  ["extraction", 2, /\b(?:json|csv|xml|champs|fields|schemas?)\b/],

  // Reasoning: the answer has to be worked out.
  ["reasoning", 5, /\d.*\b(?:combien|how (?:many|much|long)|quelle heure|what time)\b|\b(?:combien|how (?:many|much|long)|quelle heure|what time)\b.*\d.*\d/],
  // "What is the total profit?" is a sum when the figures come with it.
  ["reasoning", 4, new RegExp(`${WITH_FIGURES}\\b(?:quel(?:le)?s?|what)\\b[^?.!\\n]{0,40}\\b${AMOUNT}\\b`)],
  ["reasoning", 3, new RegExp(`${WITH_FIGURES}\\b(?:donne|trouve|determine|give|find)[rz]?\\b[^?.!\\n]{0,40}\\b${AMOUNT}\\b`)],
  ["reasoning", 5, /\d*\s*[a-z]\s*(?:²|\^2)?\s*[-+−*/]\s*\d+[^=]*=/],
  ["reasoning", 4, /\bprobabilit|\b(?:racine carree|square root|equations?|integrales?|derivees?)\b/],
  ["reasoning", 3, /\b(?:enigmes?|puzzles?|riddles?|interets? composes?|compound interest)\b/],
  ["reasoning", 2, /\d\s*%\s*(?:par an|a year|per year|d'interet|annual|interest)|\binterets?\b.*\d|\blogi(?:que|c)\b/],

  // Analysis: weighing things up, or deciding.
  ["analysis", 5, /\bavantages?\b.*\binconvenients?\b|\b(?:pour|pours) et (?:le |les )?contre\b|\bpros and cons\b|\badvantages\b.*\bdisadvantages\b|\bswot\b|\b(?:etudes?|analyses?) de (?:marche|la concurrence)\b|\bmarket (?:research|study|analysis)\b/],
  // "Write a market study" asks for the study, not for a text about one.
  ["analysis", 3, /^\W*\w+(?:[- ](?:moi|me|nous|us))?\s+(?:une?\s+|l'|la\s+|an?\s+|the\s+)(?:\w+\s+){0,2}(?:(?:etudes?|analyses?) de (?:marche|la concurrence)|market (?:research|study|analysis)|swot)\b/],
  ["analysis", 4, /\b(?:dois-je|devrais-je|devrions-nous|vaut-il mieux|vaut mieux|je devrais|should (?:i|we)|is it worth|vaut(?:-il)? le coup|is .{2,40} better than)\b|(?:^|[.?!:,]\s*)faut-il\b/],
  // "I can't decide between buying and leasing", "help me find out why customers leave".
  // "Que faire ?" ends a situation to weigh. "Que faire à Lyon ?" asks for ideas.
  ["analysis", 4, /\b(?:que|quoi|lequel|laquelle|lesquel(?:le)?s) (?:faire|choisir|prendre)\s*\?|\bwhat (?:can|should|do) (?:i|we) do\s*\?|\bwhich (?:one )?(?:to|do i) (?:choose|pick)\s*\?/],
  // "Je la répare ou je la change ?", "Acheter ou louer ?": two things to do, one to pick.
  ["analysis", 4, /(?:^|[.!?,:]\s*|\best-ce qu(?:e\s+|'))(?:je |j'|on |nous )[^.?!:«"]{2,60}\bou (?:bien |plutot |alors )?(?:je |j'|on |nous )[^.?!]{2,60}\?/],
  ["analysis", 4, /\best-ce que je (?:prends|choisis|garde|achete|loue|vends|accepte)\b[^.?!]{2,60}\bou\b[^.?!]{2,80}\?/],
  ["analysis", 4, /(?:^|[.!?]\s*)(?!(?:ou|comment|pourquoi)\b)[a-z]{3,}(?:er|ir|re) ou (?:(?:la |le |les |l')?[a-z]{3,}(?:er|ir|re))\b[^.?!]{0,60}\?/],
  ["analysis", 4, /\b(?:do|shall) (?:i|we) (?!know\b)\w+[^.?!"]{0,40}\bor (?:do (?:i|we) )?\w+[^.?!"]{0,60}\?|(?:^|[.!?]\s*)(?:rent|buy|lease|repair|fix|keep|stay|sell|build)\b[^.?!]{0,30}\bor (?:rent|buy|lease|repair|fix|keep|leave|go|move|sell|replace)\b[^.?!]{0,60}\?/],
  ["analysis", 4, /\b(?:hesit\w+ entre|torn between|(?:can't|cannot) decide between|deciding between)\b|\b(?:ou|or)\b[^?]*\?[^?]{0,20}\b(?:que (?:me|nous) (?:conseill|recommand)\w+|what (?:do|would) you (?:recommend|suggest|advise))\b/],
  ["analysis", 4, /\b(?:trouver|chercher|comprendre|identifier|find|find out|identify|understand)\s+(?:la |les |the )?(?:root |vraies? |real )?(?:causes?|raisons?|reasons?)\b|\bfind out why\b/],
  ["analysis", 3, /\b(?:une?|an?|l'|the)\s*(?:analy[sz]e|analysis|audit|comparaison|comparison|evaluation|diagnostic|benchmark|comparatif)\b/],
  ["analysis", 3, /\bstrateg(?:ie|y|ique|ic|ies)\b|\btrade-?offs?\b|\b(?:business (?:plan|model)|plan (?:d'action|marketing))\b|\b(?:points? (?:forts?|faibles?)|strengths|weaknesses)\b/],
  ["analysis", 3, /\b(?:risques?|risks?|impacts?|consequences?|rentab\w+|faisabilit\w+|feasibility)\b/],
  ["analysis", 3, /\b(?:meilleure?s?|best|better|mieux)\b.*\b(?:pour|for|ou|or|choi\w+|choose)\b/],

  // Writing: producing or reworking a text.
  ["writing", 4, new RegExp(`\\b(?:prepar|cre|fai|imagin|propos|trouv|gener|donne|besoin|veux|voudrais|cherche|make|give|need|want|craft|provid|fourn|come up)\\w*\\b[^.?!\\n]{0,30}\\b(?:une?|des|d'|de|an?|some|\\d+)\\s*(?:[\\w-]+,?\\s+){0,2}${TEXT_KIND}\\b`)],
  ["writing", 3, new RegExp(`^\\s*(?:une?\\s+|an?\\s+)?${TEXT_KIND}\\b`)],
  ["writing", 3, /\b(?:traduction|translation|reformulation|orthographe|spelling|grammaire|grammar|fautes)\b|\b(?:points? (?:cles?|essentiels|importants|principaux)|key points|main points)\b/],

  // Factual: a question with one checkable answer.
  // "Answer only from this text": a lookup in given material, even when the
  // material holds hours or figures. Those numbers are read, not worked out.
  ["factual", 8, /\b(?:uniquement|seulement|exclusivement|only|solely|exclusively)\b[^.?!]{0,50}\b(?:a partir|selon|d'apres|from|based on|using)\b/],
  ["factual", 3, new RegExp(`\\b(?:selon|d'apres|according to|based on|given|using|compte tenu d\\w*|que dit|que disent|a partir d\\w*|only from|from)\\s*(?:[\\w'-]+\\s+){0,3}${GIVEN}?\\s*${SOURCE}\\b`)],
  ["factual", 2, /(?:^|[.,!:\n]\s*)(?:qui|quand|quel(?:le)?s? (?:est|sont|etai(?:t|ent)|fut|a|ont)|(?:en |a |dans )?quel(?:le)?s? (?:annee|date|pays|ville|siecle)|combien|qu'est-ce qu\w*|c'est quoi|que signifie|who|when|where|what (?:is|are|was|were|does|did)|(?:in )?(?:which|what) (?:year|country|city)|how (?:many|old|tall|far|much|long)|(?:what|which) (?:type|kind|colou?r) of|which \w+ (?:is|are|was|were|has|have|does|do|did)|(?:\w+ )?quel(?:le)?s? [^?]*-(?:t-)?(?:ils?|elles?))\b/],

  // Neither of these: code, how-to, explanations, ideas.
  ["general", 7, CODE],
  ["general", 3, /\bwhat (?:does|do)\b[^?]*\bmean\b|\b(?:que|qu'est-ce que) (?:signifi|veu(?:t|lent) dire)/],
  ["general", 3, /\b(?:comment|how (?:do|can|to|should)|expliqu\w+|explain|idees?|ideas?)\b/],
];

/** Same length as the input, so positions match between the two. */
function withoutAccents(text: string): string {
  return text.replace(/[\u00c0-\u024f]/g, (letter) => letter.normalize("NFD")[0] ?? letter);
}

/** In a long task the request is at the start or the end; the rest is material. */
function requestOf(task: string): string {
  const text = task.normalize("NFC").toLowerCase().replaceAll("’", "'");
  return text.length > 900 ? `${text.slice(0, 500)}\n${text.slice(-300)}` : text;
}

/** The request without accents or capitals, for patterns written without them. */
export function plainText(task: string): string {
  return withoutAccents(requestOf(task));
}

/** Does the task point to a document the model has to read? */
export function namesSource(task: string): boolean {
  return NAMED_SOURCE.test(withoutAccents(requestOf(task)));
}

/** Does the task ask for a program rather than an explanation? */
export function asksForCode(task: string): boolean {
  return CODE.test(withoutAccents(requestOf(task)));
}

/** "Translate this", "correct my letter": the text exists, it must not be rewritten at will. */
export function reworksText(task: string): boolean {
  const text = withoutAccents(requestOf(task));
  const [, writing] = COMMANDS[0];
  const first = [...text.matchAll(writing)].find(
    (match) => !NOT_A_COMMAND.test(text.slice(0, match.index)),
  );
  return first !== undefined && REWORK.test(first[0]);
}

export function asksToTranslate(task: string): boolean {
  return /\b(?:tradui(?:s|re|sez)|translate)\b/.test(withoutAccents(requestOf(task)));
}

export function detectTaskKind(task: string): TaskKind {
  const accented = requestOf(task);
  const text = withoutAccents(accented);
  const score = new Map<TaskKind, number>();
  const add = (kind: TaskKind, weight: number) =>
    score.set(kind, (score.get(kind) ?? 0) + weight);

  const commands: { kind: TaskKind; at: number }[] = [];
  for (const [kind, pattern] of COMMANDS) {
    for (const match of text.matchAll(pattern)) {
      const end = match.index + match[0].length;
      // "composé" and "résumé" are not the commands "compose" and "résume".
      if (accented[end - 1] === "é") continue;
      if (NOT_A_COMMAND.test(text.slice(0, match.index))) continue;
      commands.push({ kind, at: match.index });
      break;
    }
  }
  commands
    .sort((a, b) => a.at - b.at)
    .forEach(({ kind, at }, index) => {
      if (index > 0) add(kind, OTHER_COMMAND);
      else add(kind, at <= OPENING_LENGTH ? OPENING_COMMAND : FIRST_COMMAND);
    });

  for (const [kind, weight, pattern] of SIGNALS) if (pattern.test(text)) add(kind, weight);
  // Several conditions, then "who" or "in what order": a puzzle, not a question of knowledge.
  const relations = text.match(RELATION)?.length ?? 0;
  const conditions = relations + (text.match(EXCLUSION)?.length ?? 0);
  const sentences = text.match(/[.;!?](?=\s|$)/g)?.length ?? 0;
  const puzzle = relations >= 2 && conditions >= 3 && sentences >= 3;
  if (puzzle && ASKS_WHO_OR_ORDER.test(text) && !namesSource(task)) add("reasoning", 5);
  // "où" asks for a place; without its accent it means "or".
  if (/(?:^|[.,!:\n]\s*|\bd')où(?!\p{L})/u.test(accented)) add("factual", 2);

  let best: TaskKind = "general";
  let bestScore = THRESHOLD - 1;
  for (const kind of PRIORITY) {
    const total = score.get(kind) ?? 0;
    if (total > bestScore) {
      best = kind;
      bestScore = total;
    }
  }
  return best;
}
