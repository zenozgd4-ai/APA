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

/**
 * For a document or a text to publish, the answers alone did as well or better: measured, a list
 * of qualities only made the text shorter and flatter.
 */
const BRIEF: Partial<Record<JobId, Wording>> = {
  assistant: {
    en: `Complete system prompt, ready to paste, speaking to the assistant ("You are…"), in order:
1. role, who writes to it, goal;
2. facts it may give, copied exactly, nothing added;
3. what it does for each usual request;
4. what it never does, what it says instead;
5. when to hand over to a person: contact and words;
6. what to do when it does not know: say so, never guess;
7. the tone and the length of its answers;
8. two short examples of a message and a good answer, one of them a hard case.
Missing information in [brackets], listed after the prompt.`,
    fr: `Prompt système complet, prêt à coller, parlant à l'assistant (« Vous êtes… »), dans l'ordre :
1. rôle, qui lui écrit, but ;
2. faits qu'il peut donner, recopiés exactement, rien d'ajouté ;
3. ce qu'il fait pour chaque demande courante ;
4. ce qu'il ne fait jamais, ce qu'il répond à la place ;
5. quand passer la main : contact et mots à employer ;
6. que faire quand il ne sait pas : le dire, ne jamais deviner ;
7. le ton et la longueur de ses réponses ;
8. deux courts exemples de message et de bonne réponse, dont un cas difficile.
Information manquante entre [crochets], listée après le prompt.`,
  },
  strategy: {
    en: `A plan that makes choices:
1. first audience to win, why, message in one sentence;
2. 2-3 highest-return actions with these means, what you leave out;
3. dated calendar: who, what, hours;
4. the budget line by line, with the sum written out;
5. arithmetic to the goal (reached × rate = result), cautious rates as assumptions;
6. one figure per action, level to stop/change.
Goal out of reach: say so, give a realistic one.`,
    fr: `Un plan qui fait des choix :
1. premier public à gagner, pourquoi, message en une phrase ;
2. 2-3 actions au meilleur retour avec ces moyens, ce que vous écartez ;
3. calendrier daté : qui, quoi, heures ;
4. le budget ligne par ligne, avec l'addition écrite ;
5. calcul vers le but (touchées × taux = résultat), taux prudents en hypothèses ;
6. un chiffre par action, niveau pour arrêter/changer.
But hors de portée : dites-le, donnez-en un réaliste.`,
  },
  code: {
    en: `Complete code, runs as it is:
1. language, version, formats, names exactly as given;
2. every rule, one by one, plus edge cases: empty/missing/repeated, capitals, spaces;
3. short tests: normal case, one per rule, edge cases; run through them first, fix failures;
4. unstated points: your choice in one line.
Then two lines: how to run it.`,
    fr: `Code complet, marche tel quel :
1. langage, version, formats, noms exactement comme donnés ;
2. chaque règle, une par une, plus cas limites : vide/absent/en double, majuscules, espaces ;
3. tests courts : cas normal, un par règle, cas limites ; déroulez-les d'abord, corrigez les échecs ;
4. points non dits : votre choix en une ligne.
Puis deux lignes : comment le lancer.`,
  },
};

export function briefFor(job: JobId, locale: Locale): string {
  return BRIEF[job]?.[locale] ?? "";
}

/** What a good result of this work holds, or "" when the task is not that kind of work. */
export function jobBrief(spec: PromptSpec): string {
  const job = jobOf(spec.task);
  // A table or JSON has a shape of its own, that a list of parts would break.
  const free = spec.outputFormat === "markdown" || spec.outputFormat === "free";
  return job && free && spec.techniques.includes("structured") ? briefFor(job, spec.locale) : "";
}
