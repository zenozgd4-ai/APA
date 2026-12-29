"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { useState } from "react";
import { useLocale } from "@/components/providers";
import { Starfield } from "@/components/starfield";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", key: "studio" },
  { href: "/chains", key: "chains" },
  { href: "/lab", key: "lab" },
  { href: "/library", key: "library" },
  { href: "/guide", key: "guide" },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, locale, setLocale } = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const items = (stacked: boolean) =>
    links.map((link) => {
      const active = pathname === link.href;
      return (
        <Link
          key={link.href}
          href={link.href}
          onClick={() => setOpen(false)}
          aria-current={active ? "page" : undefined}
          className={cn(
            stacked ? "rounded-2xl px-3 py-3 text-sm" : "picker-btn",
            active && "bg-[#1b1b21]",
          )}
          style={{ ["--c" as string]: active ? "var(--signal)" : "#8a8799" }}
        >
          {stacked ? null : <span className="dot" />}
          <span className="text-sm font-medium">{t[link.key]}</span>
        </Link>
      );
    });

  return (
    <div className="relative flex min-h-full flex-col">
      <Starfield />
      <header className="sticky top-0 z-40 bg-transparent">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between gap-3 px-4 md:px-8">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
              <circle cx="16" cy="16" r="14" fill="none" stroke="rgb(255 255 255 / 16%)" />
              <path
                d="M8 16h4l2-5 3 10 2-5h5"
                fill="none"
                stroke="var(--signal)"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="truncate text-lg font-semibold tracking-tight">{t.product}</span>
          </Link>
          <nav className="picker-dock hidden lg:flex">{items(false)}</nav>
          <div className="flex items-center gap-2">
            <div className="picker-dock shrink-0" role="group" aria-label={t.languageLabel}>
              <button
                type="button"
                className="picker-btn px-3"
                aria-pressed={locale === "en"}
                onClick={() => setLocale("en")}
              >
                {t.languageEn}
              </button>
              <button
                type="button"
                className="picker-btn px-3"
                aria-pressed={locale === "fr"}
                onClick={() => setLocale("fr")}
              >
                {t.languageFr}
              </button>
            </div>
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
                <nav className="flex flex-col gap-1 px-4">{items(true)}</nav>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 py-4 md:px-8">
        {children}
      </main>
    </div>
  );
}
