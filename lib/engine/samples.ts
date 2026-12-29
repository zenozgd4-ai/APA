import { createId, emptySpec } from "./spec";
import type { Locale, PromptSpec } from "./types";

export type SampleTask = {
  id: string;
  title: Record<Locale, string>;
  blurb: Record<Locale, string>;
  spec: (locale: Locale) => PromptSpec;
};

export function localizeSampleSpec(
  spec: PromptSpec,
  locale: Locale,
): PromptSpec | null {
  if (spec.locale !== "en" && spec.locale !== "fr") return null;
  const match = SAMPLE_TASKS.find((sample) => {
    const previous = sample.spec(spec.locale);
    return previous.task === spec.task && previous.role === spec.role;
  });
  if (!match) return null;
  const localized = match.spec(locale);
  return {
    ...localized,
    techniques: spec.techniques,
    outputFormat: spec.outputFormat,
    totBranches: spec.totBranches,
    consistencyRuns: spec.consistencyRuns,
  };
}

export const SAMPLE_TASKS: SampleTask[] = [
  {
    id: "math",
    title: { en: "Step-by-step problem", fr: "Problème étape par étape" },
    blurb: {
      en: "Compound interest with every step shown.",
      fr: "Intérêt composé avec chaque étape affichée.",
    },
    spec: (locale) => ({
      ...emptySpec(locale),
      task:
        locale === "fr"
          ? "Une personne dépose 12 000 à 6 % d'intérêt annuel, composé chaque année, pendant 4 ans. Calculez la valeur finale et les intérêts gagnés."
          : "A person deposits 12,000 at 6% annual interest, compounded yearly, for 4 years. Compute the final value and the interest earned.",
      role:
        locale === "fr"
          ? "Vous êtes un tuteur de mathématiques. Montrez la formule, la substitution, puis le résultat."
          : "You are a math tutor. Show the formula, the substitution, then the result.",
      techniques: ["role", "cot", "selfConsistency", "constraints", "structured"],
      outputFormat: "markdown",
    }),
  },
  {
    id: "econ",
    title: { en: "Economic analysis", fr: "Analyse économique" },
    blurb: {
      en: "Read the effect of a rate hike on spending and investment.",
      fr: "Lire l'effet d'une hausse des taux sur la consommation et l'investissement.",
    },
    spec: (locale) => ({
      ...emptySpec(locale),
      task:
        locale === "fr"
          ? "Analysez l'effet d'une hausse de 100 points de base des taux sur la consommation privée et l'investissement dans une économie dépendante du crédit."
          : "Analyze the effect of a 100 basis-point rate hike on private consumption and investment in a credit-dependent economy.",
      role:
        locale === "fr"
          ? "Vous êtes macroéconomiste. Analysez séparément les effets à court et à moyen terme."
          : "You are a macroeconomist. Analyze the short-run and medium-run effects separately.",
      techniques: ["role", "cot", "tot", "constraints", "structured"],
      outputFormat: "markdown",
    }),
  },
  {
    id: "extract",
    title: { en: "Structured extraction", fr: "Extraction structurée" },
    blurb: {
      en: "Turn a support note into JSON fields.",
      fr: "Transformer une note de support en champs JSON.",
    },
    spec: (locale) => ({
      ...emptySpec(locale),
      task:
        locale === "fr"
          ? "Extrayez de la note : le nom du client, le produit, l'urgence et le problème principal."
          : "Extract from the note: customer name, product, urgency, and the core issue.",
      role:
        locale === "fr"
          ? "Vous êtes un ingénieur de données dans l'équipe support."
          : "You are a data engineer on the support team.",
      techniques: ["role", "fewShot", "constraints", "structured", "rag"],
      outputFormat: "json",
      examples: [
        {
          id: createId(),
          input:
            locale === "fr"
              ? "Sara du magasin Al-Noor : l'application de paiement se bloque à la confirmation de commande depuis ce matin."
              : "Sara from Al-Noor Store: the payment app has frozen on order confirm since morning.",
          output:
            locale === "fr"
              ? '{"client":"Sara","produit":"application de paiement","urgence":"élevée","probleme":"se bloque à la confirmation"}'
              : '{"customer":"Sara","product":"payment app","urgency":"high","issue":"freezes on order confirm"}',
        },
      ],
      documents: [
        {
          id: createId(),
          title: locale === "fr" ? "Note de support 1842" : "Support note 1842",
          body:
            locale === "fr"
              ? "Cliente : Layla Hassan. Produit : portail de factures. Les factures payées n'apparaissent plus sur le tableau de bord du compte depuis hier. La finance doit clôturer aujourd'hui."
              : "Customer: Layla Hassan. Product: invoice portal. Paid invoices have not appeared on the account dashboard since yesterday. Finance needs close today.",
        },
      ],
    }),
  },
  {
    id: "rag",
    title: { en: "Answer from a document", fr: "Répondre à partir d'un document" },
    blurb: {
      en: "An internal leave policy, with invention banned.",
      fr: "Une politique interne de congés, avec interdiction d'inventer.",
    },
    spec: (locale) => ({
      ...emptySpec(locale),
      task:
        locale === "fr"
          ? "Un employé qui a terminé 8 mois peut-il demander un congé annuel payé ? Répondez uniquement à partir de la politique."
          : "Can an employee who completed 8 months request paid annual leave? Answer from the policy only.",
      role:
        locale === "fr"
          ? "Vous êtes un responsable RH qui interprète la politique telle qu'elle est écrite."
          : "You are an HR officer who interprets the policy as written.",
      techniques: ["role", "rag", "constraints", "structured", "cot"],
      outputFormat: "markdown",
      documents: [
        {
          id: createId(),
          title: locale === "fr" ? "Politique de congés 2026" : "Leave policy 2026",
          body:
            locale === "fr"
              ? "Le congé annuel payé commence après 12 mois continus. Avant cela, un congé non payé peut être demandé avec l'accord du responsable direct. Le congé non utilisé peut être reporté d'au plus 5 jours."
              : "Paid annual leave starts after 12 continuous months. Before that, unpaid leave may be requested with the line manager's approval. Unused leave may carry over by at most 5 days.",
        },
      ],
    }),
  },
];
