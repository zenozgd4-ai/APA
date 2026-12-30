"use client";

import { PageHeading } from "@/components/page-heading";
import { PartFigure } from "@/components/part-figure";
import { useLocale } from "@/components/providers";
import { FAMILIES } from "@/lib/engine/accents";
import { TECHNIQUE_MAP } from "@/lib/engine/techniques";

export function GuideWorkbench() {
  const { locale, t } = useLocale();

  return (
    <div className="flex flex-col gap-12">
      <PageHeading title={t.guide}>{t.guideIntro}</PageHeading>
      {FAMILIES.map((family) => (
        <section key={family.id} aria-labelledby={`family-${family.id}`}>
          <h2
            id={`family-${family.id}`}
            className="flex items-center gap-3 text-2xl font-semibold [font-stretch:114%]"
          >
            <span className="swatch size-4" style={{ ["--paint" as string]: family.paint }} />
            {family.name[locale]}
          </h2>
          <div className="mt-4 grid gap-x-12 gap-y-8 lg:grid-cols-2">
            {family.techniques.map((id) => {
              const technique = TECHNIQUE_MAP[id];
              return (
                <article key={id} className="flex flex-col gap-3 sm:flex-row sm:gap-5">
                  <PartFigure id={id} />
                  <div className="flex min-w-0 flex-col gap-2 text-[0.9375rem] leading-relaxed">
                    <h3 className="panel-title">{technique.name[locale]}</h3>
                    <p>{technique.summary[locale]}</p>
                    <p className="text-muted-foreground">{technique.when[locale]}</p>
                    <p className="output">{technique.example[locale]}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
