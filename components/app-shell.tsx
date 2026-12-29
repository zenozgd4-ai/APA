"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { useState } from "react";
import { useLocale } from "@/components/providers";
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

  const nav = (
    <nav className="flex flex-col gap-1 md:flex-row md:items-center">
      {links.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={() => setOpen(false)}
            className={cn(
              "rounded-lg px-3 py-2 text-sm transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {t[link.key]}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="min-w-0">
            <div className="font-heading text-base tracking-tight text-foreground">
              {t.product}
            </div>
            <div className="truncate text-xs text-muted-foreground">{t.tagline}</div>
          </Link>
          <div className="hidden md:block">{nav}</div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
            >
              {t.language}
            </Button>
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger
                render={<Button variant="outline" size="icon" className="md:hidden" />}
              >
                <Menu />
                <span className="sr-only">Menu</span>
              </SheetTrigger>
              <SheetContent side={locale === "ar" ? "right" : "left"}>
                <SheetHeader>
                  <SheetTitle>{t.product}</SheetTitle>
                </SheetHeader>
                <div className="px-4">{nav}</div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6">
        {children}
      </main>
    </div>
  );
}
