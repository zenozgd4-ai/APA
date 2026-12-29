import type { Locale, TechniqueId } from "./types";

export type Technique = {
  id: TechniqueId;
  code: string;
  name: Record<Locale, string>;
  summary: Record<Locale, string>;
  when: Record<Locale, string>;
  example: Record<Locale, string>;
};

export const TECHNIQUES: Technique[] = [
  {
    id: "cot",
    code: "CoT",
    name: { ar: "التفكير خطوة بخطوة", en: "Chain-of-Thought" },
    summary: {
      ar: "يطلب من النموذج شرح مسار التفكير قبل النتيجة النهائية.",
      en: "Asks the model to show its reasoning before the final answer.",
    },
    when: {
      ar: "المسائل الحسابية، المنطق، والتحليل متعدد الخطوات.",
      en: "Math, logic, and multi-step analysis.",
    },
    example: {
      ar: "حل هذه المسألة خطوة بخطوة، واشرح كل خطوة.",
      en: "Solve this problem step by step and explain each step.",
    },
  },
  {
    id: "fewShot",
    code: "Few-shot",
    name: { ar: "الأوامر قليلة الأمثلة", en: "Few-Shot Prompting" },
    summary: {
      ar: "يعرض أمثلة محددة على شكل الإجابة قبل طرح السؤال.",
      en: "Shows concrete input/output examples before the real question.",
    },
    when: {
      ar: "عندما يهم الأسلوب أو التصنيف أو شكل المخرجات.",
      en: "When style, labels, or output shape must stay consistent.",
    },
    example: {
      ar: "مثال 1: المدخل … المخرج … ثم السؤال الحقيقي.",
      en: "Example 1: input … output … then the real question.",
    },
  },
  {
    id: "role",
    code: "Role",
    name: { ar: "تحديد الدور", en: "Role Prompting" },
    summary: {
      ar: "يبدأ الأمر بتعيين خبرة واضحة للنموذج.",
      en: "Opens the prompt by assigning a clear expert role.",
    },
    when: {
      ar: "المهام المتخصصة التي تحتاج منظوراً مهنياً.",
      en: "Specialized work that needs a professional lens.",
    },
    example: {
      ar: "أنت خبير في الاقتصاد الكلي. حلّل الوضع الحالي…",
      en: "You are a macroeconomist. Analyze the current situation…",
    },
  },
  {
    id: "chaining",
    code: "Chain",
    name: { ar: "سلسلة الأوامر", en: "Prompt Chaining" },
    summary: {
      ar: "يقسّم المهمة إلى أوامر متتالية، وناتج كل أمر يدخل التالي.",
      en: "Splits a hard task into sequential prompts, each feeding the next.",
    },
    when: {
      ar: "المهام الطويلة أو التحليلية التي يصعب إنجازها دفعة واحدة.",
      en: "Long or analytical jobs that fail as a single shot.",
    },
    example: {
      ar: "أولاً استخرج الوقائع، ثم حلّل، ثم اكتب التوصية.",
      en: "First extract facts, then analyze, then write the recommendation.",
    },
  },
  {
    id: "tot",
    code: "ToT",
    name: { ar: "التفكير الشجري", en: "Tree of Thoughts" },
    summary: {
      ar: "يستكشف عدة مسارات، يقيّمها، ثم يختار الأقوى.",
      en: "Explores several reasoning paths, scores them, then picks the best.",
    },
    when: {
      ar: "القرارات المعقدة التي لها أكثر من حل معقول.",
      en: "Complex decisions with more than one plausible path.",
    },
    example: {
      ar: "اقترح 3 مسارات، قيّم كل مسار، ثم اعتمد الأفضل.",
      en: "Propose 3 paths, score each, then commit to the strongest.",
    },
  },
  {
    id: "selfConsistency",
    code: "SC",
    name: { ar: "الاتساق الذاتي", en: "Self-Consistency" },
    summary: {
      ar: "يولّد عدة إجابات ثم يعتمد الأكثر تكراراً أو تماسكاً.",
      en: "Generates several answers and keeps the most consistent one.",
    },
    when: {
      ar: "عندما تكون الدقة أهم من سرعة الرد.",
      en: "When reliability matters more than a single fast reply.",
    },
    example: {
      ar: "أجب 5 مرات بشكل مستقل ثم اختر الإجابة الأكثر اتساقاً.",
      en: "Answer independently 5 times, then keep the most consistent result.",
    },
  },
  {
    id: "constraints",
    code: "Guard",
    name: { ar: "القيود والقواعد", en: "Constraints & Guardrails" },
    summary: {
      ar: "يضع حدوداً صريحة لما يجوز وما لا يجوز في الإجابة.",
      en: "Sets explicit rules for what the answer may and may not do.",
    },
    when: {
      ar: "أي مهمة تتطلب دقة أو منعاً للاختلاق.",
      en: "Any task that needs accuracy or a ban on invention.",
    },
    example: {
      ar: "أجب فقط من المعلومات التالية. إذا لم تكن متأكداً قل: لا أعلم.",
      en: "Answer only from the given information. If unsure, say you do not know.",
    },
  },
  {
    id: "structured",
    code: "Schema",
    name: { ar: "الإخراج المنظم", en: "Structured Output" },
    summary: {
      ar: "يفرض صيغة ثابتة مثل JSON أو جدول أو قائمة.",
      en: "Forces a fixed shape such as JSON, a table, or a list.",
    },
    when: {
      ar: "عندما ستُستخدم النتيجة برمجياً أو للمقارنة.",
      en: "When the result will be parsed, compared, or stored.",
    },
    example: {
      ar: "أعد النتيجة ككائن JSON بالحقول المحددة فقط.",
      en: "Return a JSON object with only the specified fields.",
    },
  },
  {
    id: "meta",
    code: "Meta",
    name: { ar: "الأوامر الوصفية", en: "Meta-Prompting" },
    summary: {
      ar: "يطلب من النموذج تحسين صياغة الأمر قبل الإجابة.",
      en: "Asks the model to refine the prompt before answering.",
    },
    when: {
      ar: "عندما تكون المهمة غامضة أو تحتاج إعادة صياغة.",
      en: "When the task is vague and needs a sharper formulation.",
    },
    example: {
      ar: "قبل الإجابة، اقترح أفضل صياغة لهذا السؤال ثم أجب عليه.",
      en: "Before answering, propose a better wording of this question, then answer it.",
    },
  },
  {
    id: "rag",
    code: "RAG",
    name: { ar: "الربط بين الاسترجاع والتوليد", en: "RAG-style Prompting" },
    summary: {
      ar: "يضع وثائق أو بيانات داخل الأمر ليعتمد عليها النموذج.",
      en: "Places source documents inside the prompt so the model grounds on them.",
    },
    when: {
      ar: "عندما يجب الاعتماد على مادة خارجية لا على المعرفة العامة.",
      en: "When the answer must follow supplied material, not general knowledge.",
    },
    example: {
      ar: "اعتمد فقط على الوثائق التالية، واذكر عنوان المصدر عند كل ادعاء.",
      en: "Use only the documents below, and cite the source title for each claim.",
    },
  },
];

export const TECHNIQUE_MAP = Object.fromEntries(
  TECHNIQUES.map((technique) => [technique.id, technique]),
) as Record<TechniqueId, Technique>;

export function defaultConstraints(locale: Locale): string[] {
  if (locale === "en") {
    return [
      "Answer only from the information provided in this prompt.",
      "Do not invent facts, numbers, names, or citations.",
      "If you are not sure, say: I do not know.",
      "Separate facts from inferences.",
    ];
  }
  return [
    "أجب فقط بناءً على المعلومات الواردة في هذا الأمر.",
    "لا تختلق معلومات أو أرقاماً أو أسماء أو مصادر.",
    "إذا لم تكن متأكداً قل: لا أعلم.",
    "افصل بين الوقائع والاستنتاجات.",
  ];
}
