"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { PageHeading } from "@/components/page-heading";
import { useLocale } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getLibrarySnapshot,
  getServerLibrary,
  subscribeClientStore,
  writeDraft,
  writeLibrary,
} from "@/lib/client-store";
import { parseLibrary, type SavedPrompt } from "@/lib/library";

export function LibraryWorkbench() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const items = useSyncExternalStore(
    subscribeClientStore,
    getLibrarySnapshot,
    getServerLibrary,
  );
  const [error, setError] = useState("");

  function persist(next: SavedPrompt[]) {
    setError(writeLibrary(next) ? "" : t.storageFull);
  }

  function restore(item: SavedPrompt, versionId: string) {
    const version = item.versions.find((entry) => entry.id === versionId);
    if (!version) return;
    writeDraft(version.spec);
    router.push("/");
  }

  function exportLibrary() {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "advanced-prompt-engine-library.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importLibrary(file: File) {
    try {
      const parsed = parseLibrary(JSON.parse(await file.text()) as unknown);
      if (!parsed) throw new Error("invalid");
      persist(parsed);
    } catch {
      setError(t.importError);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeading title={t.library}>{t.toolsNote}</PageHeading>
        <div className="flex gap-2 pb-3">
          <Button variant="outline" onClick={exportLibrary}>
            {t.exportJson}
          </Button>
          <label className="inline-flex">
            <input
              type="file"
              accept="application/json"
              className="peer sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importLibrary(file);
              }}
            />
            <span className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-input px-4 text-sm font-medium hover:bg-muted peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50">
              {t.importJson}
            </span>
          </label>
        </div>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {items.length === 0 ? (
        <Card>
          <CardContent className="pt-4 text-sm text-muted-foreground">
            {t.libraryEmpty}
          </CardContent>
        </Card>
      ) : (
        items.map((item) => (
          <Card key={item.id}>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>{item.name}</CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => persist(items.filter((entry) => entry.id !== item.id))}
              >
                {t.delete}
              </Button>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="text-xs text-muted-foreground">{t.versions}</div>
              {item.versions.map((version) => (
                <div
                  key={version.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-input/50 pt-3"
                >
                  <div>
                    <div className="text-sm">
                      {new Date(version.createdAt).toLocaleString(
                        locale === "fr" ? "fr-FR" : "en-US",
                      )}
                    </div>
                    <Badge variant="secondary">
                      {t.score}: {version.score}
                    </Badge>
                  </div>
                  <Button size="sm" onClick={() => restore(item, version.id)}>
                    {t.restore}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
