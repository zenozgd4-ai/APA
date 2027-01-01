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
      <header className="mx-auto flex h-18 w-full max-w-[1440px] items-center justify-between gap-4 px-[var(--screen-margin)]">
        <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2">
          <Mark />
          <span className="type-body font-semibold sm:text-xl">{t.product}</span>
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
              <Menu className="icon" strokeWidth={1.5} aria-hidden="true" />
              <span className="sr-only">{t.menu}</span>
            </SheetTrigger>
            <SheetContent side="left" closeLabel={t.close}>
              <SheetHeader>
                <SheetTitle>{t.product}</SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col items-start gap-2 px-4 text-base">{nav}</nav>
            </SheetContent>
          </Sheet>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-[var(--screen-margin)] pb-16">
        {children}
      </main>
    </div>
  );
}
