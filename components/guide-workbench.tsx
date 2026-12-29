"use client";

import { useLocale } from "@/components/providers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TECHNIQUES } from "@/lib/engine/techniques";

export function GuideWorkbench() {
  const { locale, t } = useLocale();

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-heading text-3xl font-medium tracking-tight">{t.guide}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-muted-foreground">
          {t.guideIntro}
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {TECHNIQUES.map((technique, index) => (
          <Card key={technique.id}>
            <CardHeader>
              <CardTitle>
                {index + 1}. {technique.name[locale]}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm leading-7">
              <p>{technique.summary[locale]}</p>
              <p className="text-muted-foreground">{technique.when[locale]}</p>
              <p className="rounded-lg bg-muted/60 p-3 font-mono text-xs">
                {technique.example[locale]}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
