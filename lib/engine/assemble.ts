import { TECHNIQUE_MAP } from "./techniques";
import type { Locale, PromptSpec } from "./types";

function line(locale: Locale, ar: string, en: string): string {
  return locale === "ar" ? ar : en;
}

function section(title: string, body: string): string {
  return `## ${title}\n${body.trim()}`;
}

export function assemblePrompt(spec: PromptSpec): string {
  const locale = spec.locale;
  const blocks: string[] = [];
  const enabled = new Set(spec.techniques);

  blocks.push(
    line(
      locale,
      "# أمر هندسي متقدم\nنفّذ هذا الأمر كمهمة موجّهة. التزم بالأقسام أدناه ولا تتجاوز القيود.",
      "# Advanced engineered prompt\nTreat this as a directed task. Follow the sections below and do not cross the constraints.",
    ),
  );

  if (enabled.has("role") && spec.role.trim()) {
    blocks.push(
      section(
        line(locale, "الدور", "Role"),
        spec.role.trim(),
      ),
    );
  }

  if (enabled.has("meta")) {
    blocks.push(
      section(
        line(locale, "الأمر الوصفي", "Meta-prompt"),
        line(
          locale,
          "قبل الإجابة النهائية: أعد صياغة المهمة بأوضح شكل ممكن، واذكر الافتراضات الناقصة، ثم أجب وفق الصياغة المحسّنة.",
          "Before the final answer: restate the task in the clearest form, list missing assumptions, then answer using the improved wording.",
        ),
      ),
    );
  }

  blocks.push(
    section(
      line(locale, "المهمة", "Task"),
      spec.task.trim() ||
        line(locale, "[اكتب المهمة هنا]", "[Write the task here]"),
    ),
  );

  if (enabled.has("rag")) {
    const docs = spec.documents.filter((doc) => doc.body.trim());
    const body =
      docs.length === 0
        ? line(
            locale,
            "لا توجد وثائق مرفقة بعد. لا تعتمد على معرفة عامة غير مؤكدة.",
            "No source documents are attached yet. Do not rely on unverified general knowledge.",
          )
        : docs
            .map(
              (doc, index) =>
                `### ${line(locale, "مصدر", "Source")} ${index + 1}: ${doc.title.trim() || line(locale, "بدون عنوان", "Untitled")}\n${doc.body.trim()}`,
            )
            .join("\n\n");
    blocks.push(
      section(
        line(locale, "المصادر المسترجعة", "Retrieved sources"),
        `${body}\n\n${line(
          locale,
          "اعتمد على هذه المصادر أولاً. عند كل ادعاء جوهري اذكر رقم المصدر. إذا لم تجد المعلومة في المصادر فصرّح بذلك.",
          "Rely on these sources first. Cite the source number for every material claim. If a fact is not in the sources, say so.",
        )}`,
      ),
    );
  }

  if (enabled.has("fewShot")) {
    const examples = spec.examples.filter(
      (example) => example.input.trim() && example.output.trim(),
    );
    const body =
      examples.length === 0
        ? line(
            locale,
            "لم تُضف أمثلة بعد. التزم بشكل الإجابة المطلوب في قسم الإخراج.",
            "No examples were added yet. Follow the output shape in the output section.",
          )
        : examples
            .map(
              (example, index) =>
                `${line(locale, "مثال", "Example")} ${index + 1}\n${line(locale, "المدخل", "Input")}: ${example.input.trim()}\n${line(locale, "المخرج", "Output")}: ${example.output.trim()}`,
            )
            .join("\n\n");
    blocks.push(section(line(locale, "أمثلة النمط", "Pattern examples"), body));
  }

  const reasoning: string[] = [];
  if (enabled.has("cot")) {
    reasoning.push(
      line(
        locale,
        "فكّر خطوة بخطوة. اعرض الخطوات مرقمة، واشرح سبب كل خطوة قبل الانتقال للتالية، ثم أعط النتيجة النهائية في قسم مستقل.",
        "Think step by step. Number the steps, explain why each step follows, then give the final result in its own section.",
      ),
    );
  }
  if (enabled.has("tot")) {
    reasoning.push(
      line(
        locale,
        `استكشف ${spec.totBranches} مسارات تفكير مختلفة. لكل مسار: الفكرة، نقاط القوة، نقاط الضعف، ودرجة من 10. بعد المقارنة اختر مساراً واحداً وبرّر الاختيار.`,
        `Explore ${spec.totBranches} distinct reasoning paths. For each path: the idea, strengths, weaknesses, and a score out of 10. After comparing them, pick one path and justify the choice.`,
      ),
    );
  }
  if (enabled.has("selfConsistency")) {
    reasoning.push(
      line(
        locale,
        `ولّد ${spec.consistencyRuns} محاولات مستقلة للإجابة. قارنها، واستبعد المتناقض، ثم اعتمد الإجابة الأكثر اتساقاً واذكر درجة الاتفاق.`,
        `Produce ${spec.consistencyRuns} independent attempts. Compare them, drop contradictions, keep the most consistent answer, and report the agreement level.`,
      ),
    );
  }
  if (reasoning.length > 0) {
    blocks.push(
      section(line(locale, "بروتوكول التفكير", "Reasoning protocol"), reasoning.join("\n")),
    );
  }

  if (enabled.has("chaining")) {
    blocks.push(
      section(
        line(locale, "ملاحظة السلسلة", "Chaining note"),
        line(
          locale,
          "هذه المهمة جزء من سلسلة. أنجز هذه الخطوة فقط، وأعد مخرجاً يمكن أن يصبح مدخل الخطوة التالية دون شرح زائد.",
          "This task is one step in a chain. Complete only this step, and return an output that can feed the next step without extra commentary.",
        ),
      ),
    );
  }

  if (enabled.has("constraints")) {
    const rules = spec.constraints.map((rule) => rule.trim()).filter(Boolean);
    if (rules.length > 0) {
      blocks.push(
        section(
          line(locale, "القيود والقواعد", "Constraints and guardrails"),
          rules.map((rule, index) => `${index + 1}. ${rule}`).join("\n"),
        ),
      );
    }
  }

  if (enabled.has("structured")) {
    blocks.push(section(line(locale, "شكل الإخراج", "Output format"), formatInstructions(spec)));
  }

  const used = spec.techniques
    .map((id) => TECHNIQUE_MAP[id]?.code)
    .filter(Boolean)
    .join(" · ");
  blocks.push(
    section(
      line(locale, "التقنيات المفعّلة", "Enabled techniques"),
      used || line(locale, "لا توجد تقنيات متقدمة مفعّلة.", "No advanced techniques enabled."),
    ),
  );

  return blocks.join("\n\n");
}

function formatInstructions(spec: PromptSpec): string {
  const locale = spec.locale;
  switch (spec.outputFormat) {
    case "json":
      return line(
        locale,
        `أعد كائن JSON صالحاً فقط، بلا مقدمة وبلا Markdown. التزم بهذا المخطط:\n${spec.jsonSchema.trim()}`,
        `Return only valid JSON, with no preface and no Markdown. Follow this schema:\n${spec.jsonSchema.trim()}`,
      );
    case "table":
      return line(
        locale,
        "أعد جدولاً بعناوين أعمدة واضحة. صف واحد لكل عنصر. لا تضف فقرات خارج الجدول إلا لملاحظة قصيرة عند الحاجة.",
        "Return a table with clear column headers. One row per item. Add prose outside the table only for a short note if needed.",
      );
    case "list":
      return line(
        locale,
        "أعد قائمة مرقمة. كل بند جملة واحدة مكتملة. ضع الخلاصة في البند الأخير.",
        "Return a numbered list. Each item is one complete sentence. Put the conclusion in the last item.",
      );
    case "markdown":
      return line(
        locale,
        "أعد الإجابة بصيغة Markdown: عنوان للنتيجة، ثم الأقسام، ثم الخلاصة. استخدم عناوين قصيرة.",
        "Return Markdown: a result heading, then sections, then a conclusion. Keep headings short.",
      );
    default:
      return line(
        locale,
        "أجب بنثر واضح ومباشر.",
        "Answer in clear, direct prose.",
      );
  }
}

export function assembleNaive(task: string, locale: Locale): string {
  return task.trim() || (locale === "ar" ? "[المهمة]" : "[Task]");
}
