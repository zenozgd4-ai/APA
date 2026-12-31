"use client";

import { lazy, Suspense, useMemo } from "react";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import type { WrongSum } from "@/lib/engine/amounts";
import { wrongSums } from "@/lib/engine/sums";
import type { RunResult } from "@/lib/engine/types";

function PlainAnswer({ text }: { text: string }) {
  return (
    <div className="output" dir="auto">
      {text}
    </div>
  );
}

/** Loaded with the first answer. If it cannot load, the answer is shown as written. */
const Answer = lazy(() => import("./answer").catch(() => ({ default: PlainAnswer })));

/** JSON and XML are shown as written: their signs are not formatting. */
const DATA = /^\s*(\{\s*["}]|\[\s*[{"[\]]|<[a-z!?])/i;

/** The pages behind an answer: without this list, a page that failed would go unnoticed. */
function Pages({ label, note, pages }: { label: string; note?: string; pages: string[] }) {
  if (pages.length === 0) return null;
  return (
    <div className="grid min-w-0 gap-1 text-sm">
      <h4 className="font-semibold">{label}</h4>
      <ul className="grid min-w-0 gap-1">
        {pages.map((page) => (
          <li key={page} className="min-w-0 break-words">
            <a
              className="underline underline-offset-2"
              href={page}
              target="_blank"
              rel="noopener noreferrer"
            >
              {page.replace(/^https?:\/\//, "").replace(/\/$/, "")}
            </a>
          </li>
        ))}
      </ul>
      {note ? <p className="text-muted-foreground">{note}</p> : null}
    </div>
  );
}

type RunOutputProps = {
  result: RunResult;
  id?: string;
  /** Asks the model again, with the right totals. Without it, they are only shown. */
  onCorrect?: (sums: WrongSum[]) => void;
  busy?: boolean;
};

/** A run's answer, always marked as a sample or as a real answer. */
export function RunOutput({ result, id, onCorrect, busy }: RunOutputProps) {
  const { locale, t } = useLocale();
  const live = result.mode === "live";
  const sums = useMemo(
    () => (live ? wrongSums(result.text, locale) : []),
    [live, result.text, locale],
  );

  return (
    <div id={id} className="grid min-w-0 scroll-mt-24 grid-cols-[minmax(0,1fr)] gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t.result}</h3>
        <span className="result-tag" data-live={live}>
          {live ? t.liveResult : t.sampleResult}
          {live && result.provider ? ` (${result.provider})` : ""}
        </span>
      </div>
      {DATA.test(result.text) ? (
        <PlainAnswer text={result.text} />
      ) : (
        <Suspense fallback={<PlainAnswer text={result.text} />}>
          <Answer text={result.text} />
        </Suspense>
      )}
      {sums.length > 0 ? (
        <div className="grid min-w-0 justify-items-start gap-2 text-sm">
          <h4 className="font-semibold text-destructive">{t.wrongSums}</h4>
          <ul className="grid min-w-0 gap-1">
            {sums.map(({ sum, right, written }) => (
              <li key={`${sum}=${written}`} className="min-w-0 break-words">
                {t.wrongSum
                  .replace("{sum}", () => sum)
                  .replace("{right}", right)
                  .replace("{written}", written)}
              </li>
            ))}
          </ul>
          {onCorrect ? (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => onCorrect(sums)}
            >
              {t.correctSums}
            </Button>
          ) : null}
        </div>
      ) : null}
      <Pages label={t.pagesRead} pages={result.pages?.read ?? []} />
      <Pages
        label={t.pagesUnread}
        note={t.pagesUnreadNote}
        pages={result.pages?.unread ?? []}
      />
    </div>
  );
}
