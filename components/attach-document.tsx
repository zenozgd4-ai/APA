"use client";

import { FileUp, Link2 } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import {
  addSource,
  fillSource,
  getDraftSnapshot,
  getReadingSnapshot,
  getServerReading,
  subscribeClientStore,
  whileReading,
} from "@/lib/client-store";
import { readFile, readLink } from "@/lib/documents/client";
import { DocumentError } from "@/lib/documents/error";
import { linkedPages, sourceRoom } from "@/lib/engine/sources";
import type { SourceDoc } from "@/lib/engine/types";
import type { Copy } from "@/lib/i18n";

/** True while an attached document is being read, on whichever page it was attached. */
export function useReading(): boolean {
  return useSyncExternalStore(subscribeClientStore, getReadingSnapshot, getServerReading);
}

/** Where a source is shown on the page. */
export function sourceAnchor(id: string): string {
  return `source-${id}`;
}

function problemText(cause: unknown, t: Copy): string {
  if (cause instanceof DocumentError) return t.documentProblem[cause.reason];
  return cause instanceof Error && cause.message === "rate limited"
    ? t.runLimit
    : t.documentProblem.damaged;
}

type Line = { name: string; text: string; failed?: boolean; source?: string };

/** Lets the visitor pick files on their phone or computer, and adds their text to the sources. */
export function AttachDocument() {
  const { locale, t } = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);

  async function attach(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    const done: Line[] = [];
    for (const file of files) {
      const { name } = file;
      const show = (line: Omit<Line, "name">) => setLines([...done, { name, ...line }]);
      show({ text: t.attachReading });
      try {
        const { text, cut } = await readFile(file, {
          locale,
          room: sourceRoom(getDraftSnapshot(locale).documents),
          onScan: (page, pages) =>
            show({
              text: t.attachScan.replace("{page}", `${page}`).replace("{pages}", `${pages}`),
            }),
        });
        const { id, kept } = addSource({ title: name, body: text });
        const count = text.length.toLocaleString(locale);
        const added = (cut ? t.attachCut : t.attachDone).replace("{count}", count);
        done.push({ name, text: kept ? added : `${added} ${t.attachNotKept}`, source: id });
      } catch (cause) {
        done.push({ name, text: problemText(cause, t), failed: true });
      }
      setLines([...done]);
    }
    setBusy(false);
  }

  return (
    <div className="grid min-w-0 gap-2">
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // The same file can then be chosen again.
          event.target.value = "";
          void whileReading(() => attach(files));
        }}
      />
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        <FileUp className="icon" strokeWidth={1.5} aria-hidden="true" />
        {t.attach}
      </Button>
      <p className="text-sm text-muted-foreground">{t.attachNote}</p>
      <ul role="status" className="grid min-w-0 gap-1 text-sm empty:hidden">
        {lines.map((line, index) => (
          <li key={index} className="min-w-0 break-words">
            <span className="font-semibold">{line.name}</span>
            {" — "}
            <span className={line.failed ? "font-medium text-destructive" : undefined}>
              {line.text}
            </span>{" "}
            {line.source ? (
              <a className="whitespace-nowrap underline underline-offset-2" href={`#${sourceAnchor(line.source)}`}>
                {t.attachSee}
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Shown under a source that is only a link: puts the text of the page in its place. */
export function ReadLink({ doc }: { doc: SourceDoc }) {
  const { locale, t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const pages = linkedPages(doc.body);
  if (pages.length === 0) return null;

  async function read() {
    setBusy(true);
    setProblem("");
    const room = Math.floor(
      sourceRoom(getDraftSnapshot(locale).documents) / pages.length,
    );
    const read = await Promise.all(
      pages.map((url) =>
        readLink(url, { locale, room }).then(
          (page) => ({ url, page, cause: undefined }),
          (cause: unknown) => ({ url, page: undefined, cause }),
        ),
      ),
    );
    setBusy(false);
    const failed = read.filter(({ page }) => !page);
    setProblem(failed.map(({ url, cause }) => `${url} — ${problemText(cause, t)}`).join("\n"));
    if (failed.length === read.length) return;
    fillSource(doc, {
      title: read.find(({ page }) => page?.title)?.page?.title || pages[0],
      // The address stays on top, so that the model can cite the page.
      body: read.map(({ url, page }) => (page ? `${url}\n\n${page.text}` : url)).join("\n\n"),
    });
  }

  return (
    <div className="grid min-w-0 gap-2">
      <Button
        variant="outline"
        size="sm"
        className="justify-self-start"
        disabled={busy}
        onClick={read}
      >
        <Link2 className="icon" strokeWidth={1.5} aria-hidden="true" />
        {busy ? t.attachReading : t.readLink}
      </Button>
      {problem ? (
        <p role="alert" className="min-w-0 text-sm font-medium break-words whitespace-pre-line text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
