"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { useState } from "react";
import { OwnKeyButton } from "@/components/own-key";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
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

/** Three parts on a shaft: the engine in miniature. */
function Mark() {
  return (
    <svg viewBox="0 0 36 32" className="h-8 w-9 shrink-0" aria-hidden="true">
      <g stroke="var(--ink)" strokeWidth="1.5">
        <rect x="1" y="13" width="34" height="6" fill="var(--steel)" />
        <rect x="5" y="7" width="6" height="18" rx="1.5" fill="#3d7fb0" />
        <rect x="14" y="2" width="8" height="28" rx="1.5" fill="var(--oxide)" />
        <rect x="25" y="8" width="6" height="16" rx="1.5" fill="var(--brass)" />
      </g>
    </svg>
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
        <nav className="hidden lg:flex">{nav}</nav>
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
              <nav className="flex flex-col items-start gap-1 px-2 text-base">{nav}</nav>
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
