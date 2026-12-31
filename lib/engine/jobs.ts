import { asksForCode, detectTaskKind, plainText, reworksText } from "./detect";
import { hasField, placeNames } from "./fields";
import type { Locale, PromptSpec } from "./types";

type Wording = Record<Locale, string>;

/**
 * Work done for a business or a program. Asked in one line, a model fills it with what suits
 * anyone. Each job has its own questions, and says what a good result holds.
 */
export type JobId = "assistant" | "strategy" | "document" | "content" | "code";

const MAKES =
  /\b(?:ecri(?:s|re|vez)|redig\w+|cree[rz]?|fai(?:s|re|tes)|gener\w+|prepar\w+|propos(?:e|er|ez)|concev\w+|constru\w+|developp\w+|elabor\w+|donne[rz]?|besoin|veux|voudrais|write|create|make|draft|build|design|prepare|generate|craft|give|need|want|develop)\b/;
/** "What is a system prompt?", "how do I write a report?": nobody asks for the thing itself. */
const ASKS_ABOUT =
  /^\W*(?:qu|comment|pourquoi|combien|est-ce|c'est quoi|dois-je|expliqu|what|how|why|which|who|when|is |are |do |does |should|explain)/;

const BUSINESS =
  /\b(?:entreprises?|societes?|boutiques?|magasins?|marques?|clients?|clienteles?|produits?|services?|applications?|applis?|start-?ups?|restaurants?|cabinets?|ventes?|equipes?|formations?|business|compan(?:y|ies)|firms?|shops?|stores?|brands?|customers?|products?|apps?|software|courses?|sales|teams?|agency|agences?|associations?|clubs?|lance\w*|launch\w*)\b/;

const ASSISTANT =
  /\b(?:prompts? systemes?|system prompts?|chat-?bots?|(?:support|chat|service|help) ?bots?|(?:assistant|agent)e?s? (?:ia|ai|virtuel\w*|conversationnel\w*|intelligent\w*)|(?:ai|virtual) (?:assistant|agent)s?|gpts? personnalises?|custom gpts?)\b/;
const STRATEGY =
  /\b(?:business plans?|plans? (?:marketing|de communication|de lancement|commercial|d'affaires|media|de vente)|(?:marketing|launch|communications?|sales|go-to-market|media|business) (?:plan|strateg(?:y|ie))s?|strategies? (?:marketing|commerciales?|de communication|de lancement|de vente|digitales?)|go-to-market|calendriers? editorial|editorial calendars?)\b/;
const PLAN = /\b(?:strateg(?:ie|y|ies)|plans? d'action|action plans?|feuilles? de route|roadmaps?)\b/;
const DOCUMENT =
  /\b(?:propositions? commerciales?|(?:business |project |sales )?proposals?|cahiers? des charges|specifications?|appels? d'offres?|procedures?|modes? operatoires?|sops?|fiches? de poste|offres? d'emploi|job (?:descriptions?|postings?|ads?|offers?)|rapports?|reports?|comptes?[- ]rendus?|notes? de (?:service|synthese|cadrage)|memos?|pitch(?: decks?)?|reglements? interieurs?|manuels?|handbooks?|(?:project |creative )briefs?|briefs? (?:creatif|projet)|etudes? de cas|case studies)\b/;
const CONTENT =
  /\b(?:articles? (?:de|pour (?:le|mon|notre)) blog|blog (?:posts?|articles?)|newsletters?|infolettres?|pages? (?:de vente|d'accueil|d'atterrissage)|(?:landing|sales|home) ?pages?|fiches? produits?|product (?:pages?|descriptions?|sheets?)|(?:posts?|publications?) linkedin|linkedin (?:posts?|articles?)|communiques? de presse|press releases?|scripts? (?:video|publicitaires?|youtube)|video scripts?|e-?mails? (?:marketing|promotionnels?)|marketing e-?mails?|livres? blancs?|white ?papers?)\b/;
const SOCIAL =
  /\b(?:(?:posts?|publications?|annonces?) (?:instagram|facebook|tiktok)|(?:instagram|facebook|tiktok) (?:posts?|ads?)|publicites?|advert(?:isement)?s?)\b/;

/** The kind of professional work the task asks for, or null for everything else. */
export function jobOf(task: string): JobId | null {
  const text = plainText(task.trim());
  if (!MAKES.test(text) || ASKS_ABOUT.test(text) || reworksText(task)) return null;
  if (ASSISTANT.test(text)) return "assistant";
  if (asksForCode(task)) return "code";
  const business = BUSINESS.test(text);
  if (STRATEGY.test(text) || (business && PLAN.test(text))) return "strategy";
  if (DOCUMENT.test(text)) return "document";
  if (CONTENT.test(text) || (business && SOCIAL.test(text))) return "content";
  return null;
}

const SHORT_ORDER = 40;
const SORTS =
  /\b(?:class(?:e|er|ez|ify|ifie\w*)|trie[rz]?|categori[sz]\w*|etiquet\w+|label|tag|sort|extra(?:is|ire|yez|ct)|rele(?:ve|ver|vez)|recuper\w+|pull|repere[rz]?|(?:dis|indique|tell me) (?:si|if|whether))\b/;
/** What is sorted or read, to name the place where it goes. */
const MATERIAL: [RegExp, Wording][] = [
  [/\b(?:avis|reviews?)\b/, { en: "review", fr: "avis" }],
  [/\b(?:commentaires?|comments?)\b/, { en: "comment", fr: "commentaire" }],
  [/\b(?:factures?|invoices?)\b/, { en: "invoice", fr: "facture" }],
  [/\b(?:e-?mails?|mails?|courriels?)\b/, { en: "email", fr: "email" }],
  [/\b(?:tickets?)\b/, { en: "ticket", fr: "ticket" }],
  [/\b(?:cv|resumes?)\b/, { en: "resume", fr: "cv" }],
  [/\b(?:annonces?|listings?|ads?)\b/, { en: "listing", fr: "annonce" }],
  [/\b(?:contrats?|contracts?)\b/, { en: "contract", fr: "contrat" }],
  [/\b(?:messages?)\b/, { en: "message", fr: "message" }],
];

/**
 * "Sort my customers' messages by subject": an order to sort or to extract, with nothing to work
 * on yet. It is most often a prompt to use again and again.
 */
export function sortsNoText(task: string): boolean {
  const text = task.trim();
  const kind = detectTaskKind(text);
  if (kind !== "classification" && kind !== "extraction") return false;
  const words = plainText(text);
  if (!SORTS.test(words) || ASKS_ABOUT.test(words) || asksForCode(text)) return false;
  if (text.endsWith("?")) return false;
  if (text.split(/\s+/).length > SHORT_ORDER) return false;
  if (hasField(text)) return true;
  // After a colon, between quotes, or on the next line comes the text itself.
  return !/[:\n]|https?:|\d{2,}/.test(text);
}

/** One text at a time goes in the place: the answer is about that one, not a list. */
export function readsOneText(task: string): boolean {
  const names = placeNames(task);
  return (
    names.length > 0 &&
    sortsNoText(task) &&
    names.every((name) => !/s$/i.test(name) || /^avis$/i.test(name))
  );
}

/** The place where the text to sort or to read goes, when the task has none. */
export function placeFor(task: string, locale: Locale): string {
  const text = plainText(task);
  const found = MATERIAL.find(([pattern]) => pattern.test(text));
  return `{{${found ? found[1][locale] : locale === "fr" ? "texte" : "text"}}}`;
}

const BRIEF: Record<JobId, Wording> = {
  assistant: {
    en: `The result is a complete system prompt, ready to paste. It speaks to the assistant ("You are…") and holds, in this order:
1. its role, who writes to it, and its goal;
2. the facts it may give, copied exactly, with nothing added;
3. what it does for each usual request;
4. what it never does, and what it says instead;
5. when to hand over to a person, with the contact and the words to use;
6. what to do when it does not know: say so, never guess;
7. the tone and the length of its answers;
8. two short examples of a message and a good answer, one of them a hard case.
Put any missing information in square brackets, such as [contact address], and list it after the prompt.`,
    fr: `Le résultat est un prompt système complet, prêt à coller. Il parle à l'assistant (« Vous êtes… ») et contient, dans cet ordre :
1. son rôle, qui lui écrit, et son but ;
2. les faits qu'il peut donner, recopiés exactement, sans rien ajouter ;
3. ce qu'il fait pour chaque demande courante ;
4. ce qu'il ne fait jamais, et ce qu'il répond à la place ;
5. quand passer la main à une personne, avec le contact et les mots à employer ;
6. que faire quand il ne sait pas : le dire, ne jamais deviner ;
7. le ton et la longueur de ses réponses ;
8. deux courts exemples de message et de bonne réponse, dont un cas difficile.
Mettez entre crochets toute information qui manque, comme [adresse de contact], et listez-les après le prompt.`,
  },
  strategy: {
    en: `A good plan makes choices. Give:
1. the first audience to win, why that one, and the message in one sentence;
2. the two or three actions that bring the most with these means, and what you leave out;
3. a dated calendar: who does what, and how many hours it takes;
4. the budget line by line, with the sum written out;
5. the arithmetic that leads to the goal (people reached × rate = result), with cautious rates marked as assumptions;
6. one figure to follow for each action, and the level at which to stop or change.
If the goal looks out of reach, say so and give a realistic one.`,
    fr: `Un bon plan fait des choix. Donnez :
1. le premier public à gagner, pourquoi celui-là, et le message en une phrase ;
2. les deux ou trois actions qui rapportent le plus avec ces moyens, et ce que vous écartez ;
3. un calendrier daté : qui fait quoi, et en combien d'heures ;
4. le budget ligne par ligne, avec l'addition écrite ;
5. le calcul qui mène au but (personnes touchées × taux = résultat), avec des taux prudents signalés comme des hypothèses ;
6. un chiffre à suivre pour chaque action, et le niveau qui fait arrêter ou changer.
Si le but paraît hors de portée, dites-le et donnez-en un réaliste.`,
  },
  document: {
    en: `The document is ready to send:
1. it opens with what the reader wants to know or has to decide;
2. every fact, price, date, and condition this reader needs is in it, with its exact meaning; if something is left out of the offer or the rules, it says so;
3. what was only told to give you the background (internal figures, reasons, worries) guides you and is not copied: a worry gets an answer, not a heading;
4. each point is explained enough for the reader to act without asking again;
5. it ends with the next step, if there is one.
Put any missing information in square brackets. Invent no promise, no deadline, and no figure.`,
    fr: `Le document est prêt à envoyer :
1. il s'ouvre sur ce que le lecteur veut savoir ou doit décider ;
2. chaque fait, prix, date et condition dont ce lecteur a besoin s'y trouve, avec son sens exact ; si quelque chose est exclu de l'offre ou des règles, il le dit ;
3. ce qui a seulement été dit pour vous éclairer (chiffres internes, raisons, inquiétudes) vous guide et n'est pas recopié : une inquiétude reçoit une réponse, pas un titre ;
4. chaque point est assez expliqué pour que le lecteur agisse sans rien redemander ;
5. il finit par la prochaine étape, s'il y en a une.
Mettez entre crochets toute information qui manque. N'inventez ni promesse, ni délai, ni chiffre.`,
  },
  content: {
    en: `The text is ready to publish:
1. one idea, opened from the first sentence by a concrete fact;
2. the facts given, each with its exact meaning (what was before, what changed), and no others: no invented statistic, story, or quote;
3. what this reader can draw from it for their own case, explained enough to convince;
4. the limits said frankly;
5. their own words, with no cliché and no superlative;
6. one clear thing to do, at the end.
Use the length asked for fully, without going past it.`,
    fr: `Le texte est prêt à publier :
1. une seule idée, ouverte dès la première phrase par un fait concret ;
2. les faits donnés, chacun avec son sens exact (ce qui était avant, ce qui a changé), et aucun autre : ni statistique, ni histoire, ni témoignage inventés ;
3. ce que ce lecteur peut en tirer pour son propre cas, assez expliqué pour convaincre ;
4. les limites dites franchement ;
5. ses mots à lui, sans cliché ni superlatif ;
6. une seule chose à faire, claire, à la fin.
Utilisez toute la longueur demandée, sans la dépasser.`,
  },
  code: {
    en: `The code is complete and runs as it is:
1. it follows the language, version, formats, and names given exactly;
2. it handles every rule given, one by one, and the edge cases: empty, missing, or repeated values, capitals, spaces;
3. a few short tests come with it: a normal case, one for each rule, and the edge cases. Go through them before you answer, and correct the code if one fails;
4. where the request says nothing, your choice is stated in one line.
Then say in two lines how to run it.`,
    fr: `Le code est complet et marche tel quel :
1. il suit exactement le langage, la version, les formats et les noms donnés ;
2. il traite chaque règle donnée, une par une, et les cas limites : valeur vide, absente ou en double, majuscules, espaces ;
3. quelques tests courts l'accompagnent : un cas normal, un par règle, et les cas limites. Déroulez-les avant de répondre, et corrigez le code si l'un échoue ;
4. là où la demande ne dit rien, votre choix est indiqué en une ligne.
Dites ensuite en deux lignes comment le lancer.`,
  },
};

export function briefFor(job: JobId, locale: Locale): string {
  return BRIEF[job][locale];
}

/** What a good result of this work holds, or "" when the task is not that kind of work. */
export function jobBrief(spec: PromptSpec): string {
  const job = jobOf(spec.task);
  // A table or JSON has a shape of its own, that a list of parts would break.
  const free = spec.outputFormat === "markdown" || spec.outputFormat === "free";
  return job && free && spec.techniques.includes("structured") ? briefFor(job, spec.locale) : "";
}
