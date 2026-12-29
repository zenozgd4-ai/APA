import { createId, emptySpec } from "./spec";
import type { Locale, PromptSpec } from "./types";

export type SampleTask = {
  id: string;
  title: Record<Locale, string>;
  blurb: Record<Locale, string>;
  spec: (locale: Locale) => PromptSpec;
};

export const SAMPLE_TASKS: SampleTask[] = [
  {
    id: "math",
    title: { ar: "مسألة خطوة بخطوة", en: "Step-by-step problem" },
    blurb: {
      ar: "حساب فائدة مركبة مع شرح كل خطوة.",
      en: "Compound interest with every step shown.",
    },
    spec: (locale) => ({
      ...emptySpec(locale),
      task:
        locale === "ar"
          ? "أودع شخص 12,000 بفائدة سنوية 6% تُركَّب سنوياً لمدة 4 سنوات. احسب القيمة النهائية والفائدة المكتسبة."
          : "A person deposits 12,000 at 6% annual interest, compounded yearly, for 4 years. Compute the final value and the interest earned.",
      role:
        locale === "ar"
          ? "أنت معلّم رياضيات. تعرض القانون ثم التعويض ثم النتيجة."
          : "You are a math tutor. Show the formula, the substitution, then the result.",
      techniques: ["role", "cot", "selfConsistency", "constraints", "structured"],
      outputFormat: "markdown",
    }),
  },
  {
    id: "econ",
    title: { ar: "تحليل اقتصادي", en: "Economic analysis" },
    blurb: {
      ar: "قراءة أثر رفع الفائدة على الاستهلاك والاستثمار.",
      en: "Read the effect of a rate hike on spending and investment.",
    },
    spec: (locale) => ({
      ...emptySpec(locale),
      task:
        locale === "ar"
          ? "حلّل أثر رفع سعر الفائدة بمقدار 100 نقطة أساس على الاستهلاك الخاص والاستثمار في اقتصاد يعتمد على الائتمان."
          : "Analyze the effect of a 100 basis-point rate hike on private consumption and investment in a credit-dependent economy.",
      role:
        locale === "ar"
          ? "أنت خبير في الاقتصاد الكلي. حلّل الوضع مع التمييز بين الأثر قصير الأجل ومتوسط الأجل."
          : "You are a macroeconomist. Analyze the short-run and medium-run effects separately.",
      techniques: ["role", "cot", "tot", "constraints", "structured"],
      outputFormat: "markdown",
    }),
  },
  {
    id: "extract",
    title: { ar: "استخراج منظم", en: "Structured extraction" },
    blurb: {
      ar: "تحويل ملاحظة دعم إلى حقول JSON.",
      en: "Turn a support note into JSON fields.",
    },
    spec: (locale) => ({
      ...emptySpec(locale),
      task:
        locale === "ar"
          ? "استخرج من الملاحظة: اسم العميل، المنتج، درجة الاستعجال، والمشكلة الأساسية."
          : "Extract from the note: customer name, product, urgency, and the core issue.",
      role:
        locale === "ar"
          ? "أنت مهندس بيانات في فريق الدعم."
          : "You are a data engineer on the support team.",
      techniques: ["role", "fewShot", "constraints", "structured", "rag"],
      outputFormat: "json",
      examples: [
        {
          id: createId(),
          input:
            locale === "ar"
              ? "سارة من متجر النور: تطبيق الدفع يتوقف عند تأكيد الطلب منذ الصباح."
              : "Sara from Al-Noor Store: the payment app has frozen on order confirm since morning.",
          output:
            locale === "ar"
              ? '{"العميل":"سارة","المنتج":"تطبيق الدفع","الاستعجال":"عالٍ","المشكلة":"يتوقف عند تأكيد الطلب"}'
              : '{"customer":"Sara","product":"payment app","urgency":"high","issue":"freezes on order confirm"}',
        },
      ],
      documents: [
        {
          id: createId(),
          title: locale === "ar" ? "ملاحظة الدعم 1842" : "Support note 1842",
          body:
            locale === "ar"
              ? "العميل: ليلى حسن. المنتج: بوابة الفواتير. منذ أمس لا تظهر الفواتير المدفوعة في لوحة الحساب. الفريق المالي ينتظر الإغلاق اليوم."
              : "Customer: Layla Hassan. Product: invoice portal. Paid invoices have not appeared on the account dashboard since yesterday. Finance needs close today.",
        },
      ],
    }),
  },
  {
    id: "rag",
    title: { ar: "إجابة من وثيقة", en: "Answer from a document" },
    blurb: {
      ar: "سياسة إجازات داخلية مع منع الاختلاق.",
      en: "An internal leave policy, with invention banned.",
    },
    spec: (locale) => ({
      ...emptySpec(locale),
      task:
        locale === "ar"
          ? "هل يحق لموظف أنهى 8 أشهر طلب إجازة سنوية مدفوعة؟ أجب من السياسة فقط."
          : "Can an employee who completed 8 months request paid annual leave? Answer from the policy only.",
      role:
        locale === "ar"
          ? "أنت مسؤول موارد بشرية يفسّر السياسة كما كُتبت."
          : "You are an HR officer who interprets the policy as written.",
      techniques: ["role", "rag", "constraints", "structured", "cot"],
      outputFormat: "markdown",
      documents: [
        {
          id: createId(),
          title: locale === "ar" ? "سياسة الإجازات 2026" : "Leave policy 2026",
          body:
            locale === "ar"
              ? "يستحق الموظف إجازة سنوية مدفوعة بعد إكمال 12 شهراً متصلة. قبل ذلك يجوز طلب إجازة غير مدفوعة بموافقة المدير المباشر. لا تُرحَّل الإجازة غير المستخدمة لأكثر من 5 أيام."
              : "Paid annual leave starts after 12 continuous months. Before that, unpaid leave may be requested with the line manager's approval. Unused leave may carry over by at most 5 days.",
        },
      ],
    }),
  },
];
