"use client";

import { PageHeading } from "@/components/page-heading";
import { PartFigure } from "@/components/part-figure";
import { useLocale } from "@/components/providers";
import { RING_PAINT } from "@/lib/engine/accents";
import { RING_PARTS } from "@/lib/engine/ring";
import { TECHNIQUE_MAP } from "@/lib/engine/techniques";

/**
 * The guide follows the Studio ring exactly: the same seven pieces, in the
 * same order, with the same names and the same colours. The techniques sit
 * under the piece they belong to.
 */
export function GuideWorkbench() {
  const { locale, t } = useLocale();

  return (
    <div className="flex flex-col gap-12">
      <PageHeading title={t.guide}>{t.guideIntro}</PageHeading>
      {RING_PARTS.map((part) => (
        <section key={part.id} aria-labelledby={`piece-${part.id}`}>
          <h2
            id={`piece-${part.id}`}
            className="flex items-center gap-3 text-2xl font-semibold [font-stretch:114%]"
          >
            <span
              className="swatch size-4"
              style={{ ["--paint" as string]: RING_PAINT[part.id] }}
            />
            {part.name[locale]}
          </h2>
          <div className="mt-4 grid gap-x-12 gap-y-8 lg:grid-cols-2">
            {part.id === "task" ? (
              <article className="flex flex-col gap-3 sm:flex-row sm:gap-5">
                <PartFigure part="task" />
                <div className="flex min-w-0 flex-col gap-2 text-[0.9375rem] leading-relaxed">
                  <h3 className="panel-title flex items-center gap-2">
                    <span
                      className="swatch"
                      style={{ ["--paint" as string]: RING_PAINT.task }}
                    />
                    {part.name[locale]}
                  </h3>
                  <p>{t.taskNote}</p>
                  <p className="text-muted-foreground">{t.guideTaskWhen}</p>
                  <p className="output">{t.guideTaskExample}</p>
                </div>
              </article>
            ) : (
              part.techniques.map((id) => {
                const technique = TECHNIQUE_MAP[id];
                return (
                  <article key={id} className="flex flex-col gap-3 sm:flex-row sm:gap-5">
                    <PartFigure part={part.id} />
                    <div className="flex min-w-0 flex-col gap-2 text-[0.9375rem] leading-relaxed">
                      <h3 className="panel-title flex items-center gap-2">
                        <span
                          className="swatch"
                          style={{ ["--paint" as string]: RING_PAINT[part.id] }}
                        />
                        {technique.name[locale]}
                      </h3>
                      <p>{technique.summary[locale]}</p>
                      <p className="text-muted-foreground">{technique.when[locale]}</p>
                      <p className="output">{technique.example[locale]}</p>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
