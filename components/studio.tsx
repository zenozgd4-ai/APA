"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLocale } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { assemblePrompt } from "@/lib/engine/assemble";
import { accentForTechniques, TECHNIQUE_ACCENTS } from "@/lib/engine/accents";
import { kindLabel, recommendTechniques, scorePrompt } from "@/lib/engine/analyze";
import { optimizeSpec, rewriteTask } from "@/lib/engine/optimize";
import { SAMPLE_TASKS } from "@/lib/engine/samples";
import { createId, toggleTechnique } from "@/lib/engine/spec";
import { TECHNIQUES, defaultConstraints } from "@/lib/engine/techniques";
import type { OutputFormat, PromptSpec, RunResult } from "@/lib/engine/types";
import {
  getDraftSnapshot,
  getServerDraft,
  subscribeClientStore,
  writeDraft,
  writeLibrary,
} from "@/lib/client-store";
import { loadLibrary, upsertPrompt } from "@/lib/library";

export function Studio() {
  const { locale, t } = useLocale();
  const spec = useSyncExternalStore(
    subscribeClientStore,
    () => getDraftSnapshot(locale),
    getServerDraft,
  );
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

  const assembled = useMemo(() => assemblePrompt(spec), [spec]);
  const score = useMemo(() => scorePrompt(spec, assembled), [spec, assembled]);
  const recommended = useMemo(() => recommendTechniques(spec), [spec]);

  function commit(next: PromptSpec) {
    writeDraft(next);
  }

  function update<K extends keyof PromptSpec>(key: K, value: PromptSpec[K]) {
    commit({ ...spec, [key]: value });
  }

  async function copyPrompt() {
    await navigator.clipboard.writeText(assembled);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  async function run() {
    if (!spec.task.trim()) {
      setRunError(t.noTask);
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
    <div
      className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)_minmax(0,0.95fr)]"
      style={{ ["--signal" as string]: accentForTechniques(spec.techniques) }}
    >
      <div className="order-3 flex min-w-0 flex-col gap-4 xl:order-1">
        <Card className="relative pt-8">
          <span className="signal-dock absolute left-1/2 top-0 -translate-x-1/2">
            <span className="dot" />
            {t.score}
          </span>
          <CardContent className="flex flex-col gap-3 pt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-6xl font-normal tracking-tight tabular-nums">
                {score.total}
              </span>
              <span className="text-base font-medium" style={{ color: "var(--signal)" }}>
                / 100
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              {t.kind}: {kindLabel(score.kind, locale)}
            </p>
            <div className="text-xs text-muted-foreground">{t.checks}</div>
            {score.checks.map((check) => (
              <div
                key={check.id}
                className="rounded-2xl border border-border bg-[#1b1b21] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span>{check.label}</span>
                  <span className={check.passed ? "signal-chip" : "text-muted-foreground"}>
                    {check.passed ? t.passed : t.missing}
                  </span>
                </div>
                {!check.passed ? (
                  <p className="mt-1 text-muted-foreground">{check.hint}</p>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="order-2 flex min-w-0 flex-col gap-4">
        <Card className="relative min-h-[420px] pt-8">
          <span className="signal-dock absolute left-1/2 top-0 -translate-x-1/2">
            <span className="dot" />
            {t.assembled}
          </span>
          <CardContent className="flex flex-col gap-3 pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="signal-chip">{live ? t.liveMode : t.sampleMode}</span>
              <span className="font-mono text-xs text-muted-foreground">
                {assembled.length}
              </span>
            </div>
            <pre className="max-h-[420px] overflow-auto rounded-2xl bg-[#0b0b0e] p-4 font-mono text-xs leading-6 whitespace-pre-wrap">
              {assembled}
            </pre>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={copyPrompt}>
                {copied ? t.copied : t.copy}
              </Button>
              <Button variant="outline" onClick={() => setSaveOpen(true)}>
                {t.save}
              </Button>
              <Button onClick={run} disabled={running}>
                {running ? t.running : t.run}
              </Button>
            </div>
            {runError ? <p className="text-sm text-destructive">{runError}</p> : null}
            {result ? (
              <div className="rounded-2xl border border-border bg-[#1b1b21] p-3">
                <div className="mb-2 text-xs text-muted-foreground">
                  {result.mode === "live" ? t.liveMode : t.sampleMode}
                  {result.provider ? ` · ${result.provider}` : ""}
                </div>
                <pre className="font-mono text-xs leading-6 whitespace-pre-wrap">
                  {result.text}
                </pre>
              </div>
            ) : null}
          </CardContent>
        </Card>
        <div className="picker-dock w-full min-w-0 justify-start">
          {TECHNIQUES.map((technique) => {
            const enabled = spec.techniques.includes(technique.id);
            return (
              <button
                key={technique.id}
                type="button"
                className="picker-btn"
                aria-pressed={enabled}
                style={{ ["--c" as string]: TECHNIQUE_ACCENTS[technique.id] }}
                onClick={() =>
                  commit(toggleTechnique(spec, technique.id, !enabled))
                }
              >
                <span className="dot" />
                <span className="text-sm font-medium">{technique.code}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="order-1 flex min-w-0 flex-col gap-4 xl:order-3">
        {!spec.task.trim() ? (
          <Card>
            <CardContent className="pt-4 text-sm text-muted-foreground">
              {t.emptyStudio}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>{t.samples}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {SAMPLE_TASKS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => commit(sample.spec(locale))}
                className="rounded-lg border border-border p-3 text-start hover:bg-muted"
              >
                <div className="font-medium">{sample.title[locale]}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {sample.blurb[locale]}
                </div>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>{t.task}</CardTitle>
            <Badge variant="outline">
              {t.kind}: {kindLabel(score.kind, locale)}
            </Badge>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Textarea
              value={spec.task}
              onChange={(event) => update("task", event.target.value)}
              placeholder={t.taskPlaceholder}
              className="min-h-32"
            />
            {spec.techniques.includes("role") ? (
              <div className="grid gap-2">
                <Label htmlFor="role">{t.role}</Label>
                <Textarea
                  id="role"
                  value={spec.role}
                  onChange={(event) => update("role", event.target.value)}
                  placeholder={t.rolePlaceholder}
                />
              </div>
            ) : null}

            {spec.techniques.includes("fewShot") ? (
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label>{t.examples}</Label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      update("examples", [
                        ...spec.examples,
                        { id: createId(), input: "", output: "" },
                      ])
                    }
                  >
                    {t.addExample}
                  </Button>
                </div>
                {spec.examples.map((example) => (
                  <div key={example.id} className="grid gap-2 rounded-lg border p-3">
                    <Input
                      value={example.input}
                      placeholder={t.exampleInput}
                      onChange={(event) =>
                        update(
                          "examples",
                          spec.examples.map((item) =>
                            item.id === example.id
                              ? { ...item, input: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    <Textarea
                      value={example.output}
                      placeholder={t.exampleOutput}
                      onChange={(event) =>
                        update(
                          "examples",
                          spec.examples.map((item) =>
                            item.id === example.id
                              ? { ...item, output: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        update(
                          "examples",
                          spec.examples.filter((item) => item.id !== example.id),
                        )
                      }
                    >
                      {t.remove}
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}

            {spec.techniques.includes("rag") ? (
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label>{t.sources}</Label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      update("documents", [
                        ...spec.documents,
                        { id: createId(), title: "", body: "" },
                      ])
                    }
                  >
                    {t.addSource}
                  </Button>
                </div>
                {spec.documents.map((doc) => (
                  <div key={doc.id} className="grid gap-2 rounded-lg border p-3">
                    <Input
                      value={doc.title}
                      placeholder={t.sourceTitle}
                      onChange={(event) =>
                        update(
                          "documents",
                          spec.documents.map((item) =>
                            item.id === doc.id
                              ? { ...item, title: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    <Textarea
                      value={doc.body}
                      placeholder={t.sourceBody}
                      onChange={(event) =>
                        update(
                          "documents",
                          spec.documents.map((item) =>
                            item.id === doc.id
                              ? { ...item, body: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        update(
                          "documents",
                          spec.documents.filter((item) => item.id !== doc.id),
                        )
                      }
                    >
                      {t.remove}
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}

            {spec.techniques.includes("constraints") ? (
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label>{t.constraints}</Label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => update("constraints", [...spec.constraints, ""])}
                  >
                    {t.addConstraint}
                  </Button>
                </div>
                {spec.constraints.map((rule, index) => (
                  <div key={`${rule}-${index}`} className="flex gap-2">
                    <Input
                      value={rule}
                      onChange={(event) =>
                        update(
                          "constraints",
                          spec.constraints.map((item, itemIndex) =>
                            itemIndex === index ? event.target.value : item,
                          ),
                        )
                      }
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        update(
                          "constraints",
                          spec.constraints.filter((_, itemIndex) => itemIndex !== index),
                        )
                      }
                    >
                      {t.remove}
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}

            {spec.techniques.includes("structured") ? (
              <div className="grid gap-2">
                <Label>{t.output}</Label>
                <Select
                  value={spec.outputFormat}
                  onValueChange={(value) => {
                    if (typeof value === "string") {
                      update("outputFormat", value as OutputFormat);
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="markdown">{t.markdown}</SelectItem>
                    <SelectItem value="list">{t.list}</SelectItem>
                    <SelectItem value="table">{t.table}</SelectItem>
                    <SelectItem value="json">{t.json}</SelectItem>
                    <SelectItem value="free">{t.free}</SelectItem>
                  </SelectContent>
                </Select>
                {spec.outputFormat === "json" ? (
                  <Textarea
                    value={spec.jsonSchema}
                    onChange={(event) => update("jsonSchema", event.target.value)}
                    className="min-h-28 font-mono text-xs"
                  />
                ) : null}
              </div>
            ) : null}

            {spec.techniques.includes("tot") ? (
              <div className="grid gap-2">
                <Label htmlFor="tot">{t.totBranches}</Label>
                <Input
                  id="tot"
                  type="number"
                  min={2}
                  max={5}
                  value={spec.totBranches}
                  onChange={(event) =>
                    update("totBranches", Number(event.target.value) || 3)
                  }
                />
              </div>
            ) : null}

            {spec.techniques.includes("selfConsistency") ? (
              <div className="grid gap-2">
                <Label htmlFor="sc">{t.consistencyRuns}</Label>
                <Input
                  id="sc"
                  type="number"
                  min={3}
                  max={9}
                  value={spec.consistencyRuns}
                  onChange={(event) =>
                    update("consistencyRuns", Number(event.target.value) || 5)
                  }
                />
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  const optimized = optimizeSpec(spec);
                  commit({ ...optimized, task: rewriteTask(optimized) });
                }}
              >
                {t.optimize}
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  commit({
                    ...spec,
                    techniques: Array.from(
                      new Set([...spec.techniques, ...recommended]),
                    ),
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
          </CardContent>
        </Card>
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
