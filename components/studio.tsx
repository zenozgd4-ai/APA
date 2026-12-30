"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EngineView } from "@/components/engine-view";
import { Instruments } from "@/components/instruments";
import { PartsTray } from "@/components/parts-tray";
import { useLocale } from "@/components/providers";
import { Repairs } from "@/components/repairs";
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
import type { PartId } from "@/lib/engine/accents";
import { assemblePrompt, assembleSections } from "@/lib/engine/assemble";
import { kindLabel, recommendTechniques } from "@/lib/engine/analyze";
import { partStates, scorePrompt } from "@/lib/engine/diagnose";
import { optimizeSpec, rewriteTask } from "@/lib/engine/optimize";
import { SAMPLE_TASKS } from "@/lib/engine/samples";
import { createId, toggleTechnique } from "@/lib/engine/spec";
import { defaultConstraints } from "@/lib/engine/techniques";
import type { PromptSpec, Repair, RunResult } from "@/lib/engine/types";
import {
  getDraftSnapshot,
  getServerDraft,
  subscribeClientStore,
  writeDraft,
  writeLibrary,
} from "@/lib/client-store";
import { loadLibrary, upsertPrompt } from "@/lib/library";
import { partPaint } from "@/lib/machine/parts";

export function Studio() {
  const { locale, t } = useLocale();
  const spec = useSyncExternalStore(
    subscribeClientStore,
    () => getDraftSnapshot(locale),
    getServerDraft,
  );
  const taskRef = useRef<HTMLTextAreaElement>(null);
  const [hovered, setHovered] = useState<PartId | null>(null);
  const [pinned, setPinned] = useState<PartId | null>(null);
  const active = hovered ?? pinned;
  const [copied, setCopied] = useState(false);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [live, setLive] = useState(false);

  useEffect(() => {
    fetch("/api/status")
      .then((response) => response.json())
      .then((data: { live?: boolean }) => setLive(Boolean(data.live)))
      .catch(() => setLive(false));
  }, []);

  const sections = useMemo(() => assembleSections(spec), [spec]);
  const assembled = useMemo(() => assemblePrompt(spec), [spec]);
  const score = useMemo(() => scorePrompt(spec, assembled), [spec, assembled]);
  const recommended = useMemo(() => recommendTechniques(spec), [spec]);
  const states = useMemo(() => partStates(spec), [spec]);

  function update<K extends keyof PromptSpec>(key: K, value: PromptSpec[K]) {
    writeDraft({ ...spec, [key]: value });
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

  async function copyPrompt() {
    await navigator.clipboard.writeText(assembled);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  async function run() {
    if (!spec.task.trim()) {
      setRunError(t.noTask);
      taskRef.current?.focus();
      return;
    }
    setRunning(true);
    setRunError("");
    try {
      const response = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spec, prompt: assembled }),
      });
      if (!response.ok) throw new Error("run failed");
      const data = (await response.json()) as RunResult;
      setResult(data);
    } catch {
      setRunError(t.runError);
    } finally {
      setRunning(false);
    }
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
    writeLibrary(next);
    setSaveOpen(false);
    setSaveName("");
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="max-w-3xl pt-4">
        <h1 className="display-title">{t.headline}</h1>
        <p className="mt-3 text-base text-muted-foreground">{t.subline}</p>
      </div>

      <div className="engine-room">
        <EngineView
          spec={spec}
          states={states}
          score={score.total}
          busy={running}
          active={active}
          pinned={pinned}
          onHover={setHovered}
          onPin={setPinned}
        />
        <Instruments score={score} />
      </div>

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
          <div className="grid gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="panel-title">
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
              onChange={(event) => update("task", event.target.value)}
              placeholder={t.taskPlaceholder}
              className="min-h-32"
            />
            <div className="flex flex-wrap gap-2">
              <Button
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
                        : defaultConstraints(locale),
                  })
                }
              >
                {t.applyRecommended}
              </Button>
            </div>
          </div>

          <div>
            <h2 className="panel-title">{t.startSample}</h2>
            <ul className="mt-2 divide-y divide-input/50">
              {SAMPLE_TASKS.map((sample) => (
                <li key={sample.id}>
                  <button
                    type="button"
                    onClick={() => writeDraft(sample.spec(locale))}
                    className="w-full py-2.5 text-start text-sm hover:bg-muted focus-visible:outline-3 focus-visible:outline-ring"
                  >
                    <span className="font-semibold">{sample.title[locale]}</span>
                    <span className="block text-muted-foreground">{sample.blurb[locale]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <TechniqueSettings spec={spec} update={update} />
        </div>

        <div className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="panel-title">{t.assembled}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t.promptNote} {assembled.length.toLocaleString(locale)} {t.characters}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={copyPrompt}>
                {copied ? t.copied : t.copy}
              </Button>
              <Button variant="outline" onClick={() => setSaveOpen(true)}>
                {t.save}
              </Button>
              <Button variant="start" onClick={run} disabled={running}>
                {running ? t.running : t.run}
              </Button>
            </div>
          </div>
          {runError ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {runError}
            </p>
          ) : null}

          {result ? (
            <div className="grid gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-semibold">{t.result}</h3>
                <span className="text-sm text-muted-foreground">
                  {result.mode === "live" ? t.liveMode : t.sampleMode}
                  {result.provider ? ` (${result.provider})` : ""}
                </span>
              </div>
              <div className="output max-h-96 overflow-auto" tabIndex={0}>
                {result.text}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{live ? t.liveMode : t.sampleMode}</p>
          )}

          <div className="prompt-sheet" tabIndex={0} role="region" aria-label={t.assembled}>
            {sections.map((section) => (
              <div
                key={section.id}
                className="prompt-section"
                data-active={active !== null && section.parts.includes(active)}
                style={
                  section.parts[0]
                    ? { ["--paint" as string]: partPaint(section.parts[0]) }
                    : undefined
                }
              >
                {section.text}
              </div>
            ))}
          </div>
        </div>
      </div>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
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
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveOpen(false)}>
              {t.cancel}
            </Button>
            <Button onClick={saveVersion}>{t.saveConfirm}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
