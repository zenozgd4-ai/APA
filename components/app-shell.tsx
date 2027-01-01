"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu } from "lucide-react";
import { useState } from "react";
import { OwnKeyButton } from "@/components/own-key";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { Locale } from "@/lib/engine/types";

const links = [
  { href: "/", key: "studio" },
  { href: "/chains", key: "chains" },
  { href: "/lab", key: "lab" },
  { href: "/library", key: "library" },
  { href: "/guide", key: "guide" },
] as const;

/** The prompt ring in miniature: six pieces around the task. */
function Mark() {
  const arcs = ["#3d7fb0", "#e6ab2e", "#e6ab2e", "#7b5ea7", "#2c9a83", "#2c9a83"];
  return (
    <svg viewBox="0 0 36 36" className="h-9 w-9 shrink-0" aria-hidden="true">
      {arcs.map((paint, index) => {
        const from = ((index * 60 - 116) * Math.PI) / 180;
        const to = ((index * 60 - 64) * Math.PI) / 180;
        const r = 13.5;
        return (
          <path
            key={index}
            d={`M ${18 + r * Math.cos(from)} ${18 + r * Math.sin(from)} A ${r} ${r} 0 0 1 ${18 + r * Math.cos(to)} ${18 + r * Math.sin(to)}`}
            fill="none"
            stroke={paint}
            strokeWidth="5"
          />
        );
      })}
      <circle cx="18" cy="18" r="5" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.5" />
    </svg>
  );
}

function IntegrationMenu({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        className="nav-link"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-current={pathname === "/mcp" || pathname === "/api-docs" || pathname === "/skill" ? "page" : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {t.integration}
        <ChevronDown className="ml-1 h-4 w-4" aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute top-full left-0 z-50 mt-1 flex min-w-52 flex-col rounded-lg border border-[var(--border)] bg-[var(--sheet)] p-1 shadow-lg"
        >
          <Link
            href="/mcp"
            role="menuitem"
            className="nav-link justify-start"
            aria-current={pathname === "/mcp" ? "page" : undefined}
            onClick={() => { setOpen(false); onNavigate?.(); }}
          >
            MCP
          </Link>
          <Link
            href="/api-docs"
            role="menuitem"
            className="nav-link justify-start"
            aria-current={pathname === "/api-docs" ? "page" : undefined}
            onClick={() => { setOpen(false); onNavigate?.(); }}
          >
            API
          </Link>
          <Link
            href="/skill"
            role="menuitem"
            className="nav-link justify-start"
            aria-current={pathname === "/skill" ? "page" : undefined}
            onClick={() => { setOpen(false); onNavigate?.(); }}
          >
            Skill
          </Link>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, locale, setLocale } = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = links.map((link) => (
    <Link
      key={link.href}
      href={link.href}
      onClick={() => setOpen(false)}
      aria-current={pathname === link.href ? "page" : undefined}
      className="nav-link"
    >
      {t[link.key]}
    </Link>
  ));

  const languages: { id: Locale; label: string }[] = [
    { id: "en", label: t.languageEn },
    { id: "fr", label: t.languageFr },
  ];

  return (
    <div className="flex min-h-full flex-col">
      <header className="mx-auto flex h-18 w-full max-w-[1440px] items-center justify-between gap-3 px-4 md:px-8">
        <Link href="/" className="flex min-h-11 min-w-0 items-center gap-3">
          <Mark />
          <span className="text-[0.9375rem] leading-tight font-semibold [font-stretch:112%] sm:text-lg">{t.product}</span>
        </Link>
        <nav className="hidden items-center lg:flex">{nav}<IntegrationMenu /></nav>
        <div className="flex items-center gap-2">
          <div className="language" role="group" aria-label={t.languageLabel}>
            {languages.map((language) => (
              <button
                key={language.id}
                type="button"
                aria-pressed={locale === language.id}
                onClick={() => setLocale(language.id)}
              >
                {language.label}
              </button>
            ))}
          </div>
          <OwnKeyButton />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={<Button variant="outline" size="icon" className="lg:hidden" />}
            >
              <Menu />
              <span className="sr-only">{t.menu}</span>
            </SheetTrigger>
            <SheetContent side="left" closeLabel={t.close}>
              <SheetHeader>
                <SheetTitle>{t.product}</SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col items-start gap-1 px-2 text-base">{nav}<IntegrationMenu onNavigate={() => setOpen(false)} /></nav>
              <SheetFooter className="border-t border-[var(--border)]">
                <a
                  href="https://github.com/zenozgd4-ai/APA"
                  target="_blank"
                  rel="noreferrer"
                  className="nav-link justify-start"
                >
                  GitHub
                </a>
                <a
                  href="https://registry.modelcontextprotocol.io/?q=io.github.zenozgd4-ai%2Fadvanced-prompt-engine"
                  target="_blank"
                  rel="noreferrer"
                  className="nav-link justify-start"
                >
                  MCP Registry
                </a>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 pb-16 md:px-8">
        {children}
      </main>
    </div>
  );
}
