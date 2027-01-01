"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AttachDocument, useReading } from "@/components/attach-document";
import { CopyButton } from "@/components/copy-button";
import { RingView } from "@/components/ring-view";
import { FillFields } from "@/components/fill-fields";
import { Instruments } from "@/components/instruments";
import { useOwnKey } from "@/components/own-key";
import { PartsTray } from "@/components/parts-tray";
import { useLocale } from "@/components/providers";
import { QuickQuestions } from "@/components/quick-questions";
import { Repairs } from "@/components/repairs";
import { RunOutput } from "@/components/run-output";
import { TechniqueSettings } from "@/components/technique-settings";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { partPaint } from "@/lib/engine/accents";
import { ringPartOf, type RingPartId } from "@/lib/engine/ring";
import type { WrongSum } from "@/lib/engine/amounts";
import { assemblePrompt, assembleSections } from "@/lib/engine/assemble";
import { kindLabel, recommendTechniques } from "@/lib/engine/analyze";
import { partStates, scorePrompt } from "@/lib/engine/diagnose";
import {
  emptyField,
  fieldId,
  fieldNames,
  fillFields,
  filledSpec,
  firstValues,
  MAX_FIELDS,
} from "@/lib/engine/fields";
import { optimizeSpec, rewriteTask } from "@/lib/engine/optimize";
import { withTask } from "@/lib/engine/questions";
import { rulesFor } from "@/lib/engine/rules";
import { SAMPLE_TASKS } from "@/lib/engine/samples";
import { createId, toggleTechnique } from "@/lib/engine/spec";
import { correctionPrompt } from "@/lib/engine/sums";
import type { PromptSpec, Repair, RunResult } from "@/lib/engine/types";
import {
  getDraftSnapshot,
  getServerDraft,
  subscribeClientStore,
  writeDraft,
  writeLibrary,
} from "@/lib/client-store";
import { loadLibrary, upsertPrompt } from "@/lib/library";
import { requestRun, runErrorText } from "@/lib/run";

export function Studio() {
  const { locale, t } = useLocale();
  const spec = useSyncExternalStore(
    subscribeClientStore,
    () => getDraftSnapshot(locale),
    getServerDraft,
  );
  const taskRef = useRef<HTMLTextAreaElement>(null);
  const [hovered, setHovered] = useState<RingPartId | null>(null);
  const [pinned, setPinned] = useState<RingPartId | null>(null);
  const active = hovered ?? pinned;
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveError, setSaveError] = useState("");
  const [live, setLive] = useState(false);
  const own = useOwnKey();
  const reading = useReading();

  useEffect(() => {
    fetch("/api/status")
      .then((response) => response.json())
      .then((data: { live?: boolean }) => setLive(Boolean(data.live)))
      .catch(() => setLive(false));
  }, []);

  const sections = useMemo(() => assembleSections(spec), [spec]);
  const assembled = useMemo(() => assemblePrompt(spec), [spec]);
  const values = firstValues(spec);
  const filled = useMemo(() => fillFields(assembled, values), [assembled, values]);
  const score = useMemo(() => scorePrompt(spec, assembled), [spec, assembled]);
  const recommended = useMemo(() => recommendTechniques(spec), [spec]);
  const states = useMemo(() => partStates(spec), [spec]);

  function update<K extends keyof PromptSpec>(key: K, value: PromptSpec[K]) {
    writeDraft({ ...spec, [key]: value });
  }

  /** Puts a {{place}} at the cursor, for a prompt that is used again with another text. */
  function addField() {
    const names = fieldNames(spec);
    let name: string = t.fieldName;
    for (let n = 2; names.includes(name); n += 1) name = `${t.fieldName} ${n}`;
    const at = taskRef.current?.selectionEnd ?? spec.task.length;
    const [before, after] = [spec.task.slice(0, at), spec.task.slice(at)];
    const gap = before && !/\s$/.test(before) ? " " : "";
    const end = after && !/^[\s.,;:!?)]/.test(after) ? " " : "";
    writeDraft({ ...spec, task: `${before}${gap}{{${name}}}${end}${after}` });
    window.setTimeout(() => document.getElementById(fieldId("studio", name))?.focus(), 50);
  }

  function applyRepair(repair: Repair) {
    if (repair.patch) writeDraft({ ...spec, ...repair.patch });
    const { focus } = repair;
    if (!focus) return;
    // The field may only appear once the patch has been drawn.
    window.setTimeout(() => {
      const field = document.getElementById(focus);
      field?.scrollIntoView({ block: "center" });
      field?.focus({ preventScroll: true });
    }, 50);
  }

  async function run() {
    if (!spec.task.trim()) {
      setRunError(t.noTask);
      taskRef.current?.focus();
      return;
    }
    const missing = emptyField(spec, values);
    if (missing) {
      setRunError(t.fieldEmpty.replace("{name}", missing));
      document.getElementById(fieldId("studio", missing))?.focus();
      return;
    }
    setRunning(true);
    setRunError("");
    try {
      setResult(await requestRun(filledSpec(spec, values), filled));
    } catch (cause) {
      setRunError(runErrorText(cause, t));
    } finally {
      setRunning(false);
    }
  }

  /** The same request with the answer to correct: the right totals are given, not asked for. */
  async function correct(sums: WrongSum[]) {
    if (!result) return;
    setRunning(true);
    setRunError("");
    try {
      const prompt = correctionPrompt(filled, result.text, sums, locale);
      setResult(await requestRun(filledSpec(spec, values), prompt));
    } catch (cause) {
      setRunError(runErrorText(cause, t));
    } finally {
      setRunning(false);
    }
  }

  function changeSaveOpen(open: boolean) {
    setSaveOpen(open);
    setSaveError("");
  }

  function saveVersion() {
    const version = {
      id: createId(),
      createdAt: new Date().toISOString(),
      spec,
      assembled,
      score: score.total,
    };
    const next = upsertPrompt(loadLibrary(), saveName || spec.task.slice(0, 42), version);
    if (!writeLibrary(next)) {
      setSaveError(t.storageFull);
      return;
    }
    changeSaveOpen(false);
    setSaveName("");
  }

  return (
    <div className="flex min-w-0 flex-col gap-8">
      <div className="max-w-3xl pt-8">
        <h1 className="display-title">{t.headline}</h1>
        <p className="type-body mt-2 text-muted-foreground">{t.subline}</p>
      </div>

      <div className="ring-room">
        <RingView
          spec={spec}
          score={score}
          running={running}
          active={active}
          pinned={pinned}
          onHover={setHovered}
          onPin={setPinned}
          onRepair={applyRepair}
        />
      </div>

          <section aria-labelledby="task-title" className="grid gap-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="task-title" className="panel-title">
                <label htmlFor="task">{t.task}</label>
              </h2>
              <span className="text-sm text-muted-foreground">
                {t.kind}: {kindLabel(score.kind, locale)}
              </span>
            </div>
            <Textarea
              id="task"
              ref={taskRef}
              value={spec.task}
              onChange={(event) => writeDraft(withTask(spec, event.target.value))}
              placeholder={t.taskPlaceholder}
              className="min-h-32"
            />
            <QuickQuestions spec={spec} onAnswer={(details) => update("details", details)} />
            <FillFields page="studio" spec={spec} onChange={writeDraft} />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="start" size="lg" onClick={run} disabled={running || reading}>
                {running ? t.running : reading ? t.runWaits : t.run}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  const optimized = optimizeSpec(spec);
                  writeDraft({ ...optimized, task: rewriteTask(optimized) });
                }}
              >
                {t.optimize}
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  writeDraft({
                    ...spec,
                    techniques: Array.from(new Set([...spec.techniques, ...recommended])),
                    constraints:
                      spec.constraints.length > 0
                        ? spec.constraints
                        : rulesFor(spec),
                  })
                }
              >
                {t.applyRecommended}
              </Button>
              {fieldNames(spec).length < MAX_FIELDS ? (
                <Button variant="outline" onClick={addField}>
                  {t.fieldAdd}
                </Button>
              ) : null}
            </div>
            <AttachDocument />
          </section>

          {runError ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {runError}
            </p>
          ) : null}

          {result ? (
            <RunOutput result={result} busy={running} onCorrect={correct} />
          ) : (
            <p className="text-sm text-muted-foreground">
              {own
                ? t.ownMode.replace("{service}", own.service)
                : live
                  ? t.liveMode
                  : t.sampleMode}
            </p>
          )}


      <Instruments score={score} />

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Repairs score={score} onRepair={applyRepair} />
        <PartsTray
          spec={spec}
          states={states}
          active={active}
          onActive={setHovered}
          onToggle={(id) => writeDraft(toggleTechnique(spec, id, !spec.techniques.includes(id)))}
          onTask={() => taskRef.current?.focus()}
        />
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="grid min-w-0 gap-8">
          <TechniqueSettings spec={spec} update={update} />
          <details>
            <summary className="panel-title flex min-h-11 cursor-pointer items-center">{t.startSample}</summary>
            <ul className="mt-2 divide-y divide-input/50">
              {SAMPLE_TASKS.map((sample) => (
                <li key={sample.id}>
                  <button
                    type="button"
                    onClick={() => writeDraft(sample.spec(locale))}
                    className="min-h-11 w-full py-2 text-start text-sm hover:bg-muted focus-visible:outline-3 focus-visible:outline-ring"
                  >
                    <span className="font-semibold">{sample.title[locale]}</span>
                    <span className="block text-muted-foreground">{sample.blurb[locale]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>

        </div>

        <div className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="panel-title">{t.assembled}</h2>
              <p className="type-caption mt-2 text-muted-foreground">
                {t.promptNote} {filled.length.toLocaleString(locale)} {t.characters}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={filled} />
              <Button variant="outline" onClick={() => setSaveOpen(true)}>
                {t.save}
              </Button>
            </div>
          </div>
          <div className="prompt-sheet" tabIndex={0} role="region" aria-label={t.assembled}>
            {sections.map((section) => (
              <div
                key={section.id}
                className="prompt-section"
                data-active={
                  active !== null &&
                  (section.id === "details"
                    ? active === "context"
                    : section.parts.some(
                        (part) => (part === "task" ? "task" : ringPartOf(part)) === active,
                      ))
                }
                style={
                  section.parts[0]
                    ? { ["--paint" as string]: partPaint(section.parts[0]) }
                    : undefined
                }
              >
                {fillFields(section.text, values)}
              </div>
            ))}
          </div>
        </div>
      </div>

      <Dialog open={saveOpen} onOpenChange={changeSaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.save}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="save-name">{t.namePrompt}</Label>
            <Input
              id="save-name"
              value={saveName}
              onChange={(event) => setSaveName(event.target.value)}
            />
            {saveError ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {saveError}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => changeSaveOpen(false)}>
              {t.cancel}
            </Button>
            <Button onClick={saveVersion}>{t.saveConfirm}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
