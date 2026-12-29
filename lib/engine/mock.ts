import { detectTaskKind } from "./analyze";
import type { PromptSpec } from "./types";

export function mockRun(spec: PromptSpec, assembled: string): string {
  const locale = spec.locale;
  const kind = detectTaskKind(spec.task);
  const sample = locale === "ar" ? "عينة محلية" : "Local sample";

  if (spec.techniques.includes("structured") && spec.outputFormat === "json") {
    if (locale === "ar") {
      return JSON.stringify(
        {
          الوضع: sample,
          المهمة: spec.task.slice(0, 180),
          النوع: kind,
          الإجابة:
            "هذه نتيجة تجريبية توضح شكل الإخراج المنظم. اربط مفتاح نموذج حقيقي للحصول على إجابة فعلية.",
          الثقة: "منخفضة",
          الأدلة: spec.documents.map((doc) => doc.title).filter(Boolean),
          ما_لم_يُعرف: ["لا يوجد استدعاء لنموذج خارجي في هذا التشغيل"],
        },
        null,
        2,
      );
    }
    return JSON.stringify(
      {
        mode: sample,
        task: spec.task.slice(0, 180),
        kind,
        answer:
          "This is a sample result that shows the structured output shape. Connect a real model key for a live answer.",
        confidence: "low",
        evidence: spec.documents.map((doc) => doc.title).filter(Boolean),
        unknowns: ["No external model was called in this run"],
      },
      null,
      2,
    );
  }

  const lines: string[] = [];
  lines.push(locale === "ar" ? `## ${sample}` : `## ${sample}`);
  lines.push(
    locale === "ar"
      ? "لم يُستدعَ نموذج خارجي. هذه محاكاة توضّح كيف يوجّه الأمر المتقدم الإجابة."
      : "No external model was called. This simulation shows how the engineered prompt steers the answer.",
  );

  if (spec.techniques.includes("meta")) {
    lines.push(locale === "ar" ? "### صياغة محسّنة" : "### Improved wording");
    lines.push(spec.task.trim() || (locale === "ar" ? "المهمة غير مكتوبة." : "The task is empty."));
  }

  if (spec.techniques.includes("cot")) {
    lines.push(locale === "ar" ? "### الخطوات" : "### Steps");
    lines.push(
      locale === "ar"
        ? "1. تحديد المطلوب ونطاقه.\n2. جمع المعطيات من المهمة والمصادر.\n3. تنفيذ الحل أو التحليل.\n4. مراجعة القيود قبل الخلاصة."
        : "1. Name the ask and its scope.\n2. Collect givens from the task and sources.\n3. Carry out the solution or analysis.\n4. Recheck the constraints before the conclusion.",
    );
  }

  if (spec.techniques.includes("tot")) {
    lines.push(locale === "ar" ? "### المسارات" : "### Paths");
    for (let i = 1; i <= spec.totBranches; i += 1) {
      lines.push(
        locale === "ar"
          ? `- المسار ${i}: قراءة بديلة للمهمة، مع درجة تجريبية ${6 + (i % 3)}/10.`
          : `- Path ${i}: an alternative reading of the task, sample score ${6 + (i % 3)}/10.`,
      );
    }
  }

  if (spec.techniques.includes("selfConsistency")) {
    lines.push(locale === "ar" ? "### الاتساق" : "### Consistency");
    lines.push(
      locale === "ar"
        ? `شُغّلت ${spec.consistencyRuns} محاولات تجريبية. الاتفاق العينة: ${spec.consistencyRuns - 1}/${spec.consistencyRuns}.`
        : `${spec.consistencyRuns} sample attempts were compared. Sample agreement: ${spec.consistencyRuns - 1}/${spec.consistencyRuns}.`,
    );
  }

  if (spec.techniques.includes("rag") && spec.documents.length > 0) {
    lines.push(locale === "ar" ? "### من المصادر" : "### From sources");
    lines.push(
      spec.documents
        .map((doc) => `- ${doc.title || (locale === "ar" ? "مصدر" : "Source")}: ${doc.body.slice(0, 140)}`)
        .join("\n"),
    );
  }

  lines.push(locale === "ar" ? "### الخلاصة" : "### Conclusion");
  lines.push(
    locale === "ar"
      ? "الأمر جاهز للتشغيل الحقيقي. راجع درجة الجودة، ثم انسخ الأمر أو شغّله بعد إضافة مفتاح النموذج."
      : "The prompt is ready for a live run. Check the quality score, then copy it or run it after adding a model key.",
  );
  lines.push("");
  lines.push(locale === "ar" ? "طول الأمر المجمّع: " : "Assembled prompt length: ");
  lines[lines.length - 1] += String(assembled.length);

  return lines.join("\n");
}
