"use client";

import { useState } from "react";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";

export function CopyButton({
  text,
  label,
  size,
}: {
  text: string;
  /** Says which text is copied, where a page has several of these buttons. */
  label?: string;
  size?: "sm";
}) {
  const { t } = useLocale();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 1500);
  }

  return (
    <Button
      variant="outline"
      size={size}
      onClick={copy}
      aria-label={state === "idle" ? label : undefined}
    >
      <span aria-live="polite">
        {state === "copied" ? t.copied : state === "failed" ? t.copyFailed : t.copy}
      </span>
    </Button>
  );
}
